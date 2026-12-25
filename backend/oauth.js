import crypto from 'crypto';
import express from 'express';
import { pool } from './db.js';
import { issueUserToken, userIdFromRequest } from './auth.js';

// ───────────────────────── เข้าสู่ระบบด้วย LINE / Facebook (OAuth 2.0) ─────────────────────────
// ตั้งค่าใน .env (ไม่ตั้ง = ปุ่มนั้นไม่แสดงในหน้าล็อกอิน):
//   LINE_LOGIN_CHANNEL_ID / LINE_LOGIN_CHANNEL_SECRET   ← ช่อง "LINE Login" (คนละช่องกับ Messaging API ที่ใช้โพสต์)
//   FB_LOGIN_APP_ID / FB_LOGIN_APP_SECRET                ← Facebook App ที่เปิดผลิตภัณฑ์ "Facebook Login"
//   APP_URL = https://เว็บของคุณ  (ใช้สร้าง Callback URL: {APP_URL}/api/auth/line/callback และ /facebook/callback)
// ผู้ใช้ที่เข้าด้วยช่องทางนี้ไม่มีรหัสผ่าน (password_hash = NULL) ล็อกอินผ่านปุ่มเดิมทุกครั้ง

const FB_VERSION = process.env.FB_GRAPH_VERSION || 'v19.0';
const val = (k) => (process.env[k] || '').trim();

const PROVIDERS = {
  line: {
    col: 'line_id',
    label: 'LINE',
    id: () => val('LINE_LOGIN_CHANNEL_ID'),
    secret: () => val('LINE_LOGIN_CHANNEL_SECRET'),
    authUrl: (id, redirect, state) =>
      `https://access.line.me/oauth2/v2.1/authorize?${new URLSearchParams({ response_type: 'code', client_id: id, redirect_uri: redirect, state, scope: 'profile' })}`,
    async profile(code, redirect) {
      const tok = await fetch('https://api.line.me/oauth2/v2.1/token', {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect, client_id: this.id(), client_secret: this.secret() }),
      }).then((r) => r.json());
      if (!tok.access_token) throw new Error(`LINE token: ${tok.error_description || tok.error || 'no token'}`);
      const p = await fetch('https://api.line.me/v2/profile', { headers: { authorization: `Bearer ${tok.access_token}` } }).then((r) => r.json());
      if (!p.userId) throw new Error('LINE profile: no userId');
      return { externalId: String(p.userId), name: String(p.displayName || '') };
    },
  },
  facebook: {
    col: 'facebook_id',
    label: 'Facebook',
    id: () => val('FB_LOGIN_APP_ID'),
    secret: () => val('FB_LOGIN_APP_SECRET'),
    authUrl: (id, redirect, state) =>
      `https://www.facebook.com/${FB_VERSION}/dialog/oauth?${new URLSearchParams({ client_id: id, redirect_uri: redirect, state, scope: 'public_profile', response_type: 'code' })}`,
    async profile(code, redirect) {
      const tok = await fetch(`https://graph.facebook.com/${FB_VERSION}/oauth/access_token?${new URLSearchParams({ client_id: this.id(), client_secret: this.secret(), redirect_uri: redirect, code })}`).then((r) => r.json());
      if (!tok.access_token) throw new Error(`Facebook token: ${tok.error?.message || 'no token'}`);
      const p = await fetch(`https://graph.facebook.com/${FB_VERSION}/me?${new URLSearchParams({ fields: 'id,name', access_token: tok.access_token })}`).then((r) => r.json());
      if (!p.id) throw new Error('Facebook profile: no id');
      return { externalId: String(p.id), name: String(p.name || '') };
    },
  },
};

const enabled = (key) => Boolean(PROVIDERS[key].id() && PROVIDERS[key].secret());
export const oauthStatus = () => ({ lineLogin: enabled('line'), facebookLogin: enabled('facebook') });

const newId = () => crypto.randomBytes(10).toString('hex');
const cookieName = (p) => `sp_oauth_${p}`;
const readCookie = (req, name) => {
  const m = (req.headers.cookie || '').split(';').map((s) => s.trim()).find((s) => s.startsWith(`${name}=`));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : '';
};
const origin = (req) => (process.env.APP_URL || '').trim().replace(/\/$/, '') || `${req.protocol}://${req.get('host')}`;
const redirectUri = (req, p) => `${origin(req)}/api/auth/${p}/callback`;
const back = (req, query) => `${origin(req)}/?account${query ? `&${query}` : ''}`;

async function uniqueUsername(prefix) {
  for (let i = 0; i < 8; i++) {
    const name = `${prefix}_${crypto.randomBytes(3).toString('hex')}`;
    const [rows] = await pool.query('SELECT 1 FROM users WHERE username = ?', [name]);
    if (rows.length === 0) return name;
  }
  return `${prefix}_${newId()}`.slice(0, 30);
}

// หาผู้ใช้จาก LINE/Facebook ID — ไม่มีให้สร้างบัญชีใหม่ (ใช้งานได้ทันที ไม่มีรหัสผ่าน)
async function findOrCreate(p, ext) {
  const def = PROVIDERS[p];
  const [rows] = await pool.query(`SELECT * FROM users WHERE ${def.col} = ?`, [ext.externalId]);
  if (rows[0]) {
    if (rows[0].status === 'pending') {
      await pool.query("UPDATE users SET status = 'active' WHERE id = ?", [rows[0].id]);
      rows[0].status = 'active';
    }
    return rows[0];
  }
  const id = newId();
  const username = await uniqueUsername(p);
  const display = (ext.name || `ผู้ใช้ ${def.label}`).slice(0, 100);
  await pool.query(
    `INSERT INTO users (id, email, username, password_hash, ${def.col}, display_name, role, status, created_at) VALUES (?, NULL, ?, NULL, ?, ?, 'owner', 'active', ?)`,
    [id, username, ext.externalId, display, Date.now()]
  );
  const [created] = await pool.query('SELECT * FROM users WHERE id = ?', [id]);
  return created[0];
}

// state → ผู้ใช้ที่ล็อกอินอยู่และกด "เชื่อมต่อบัญชี" (หมดอายุ 10 นาที)
const linkStates = new Map();
const LINK_TTL = 10 * 60 * 1000;
const sweepLinks = () => { const now = Date.now(); for (const [k, v] of linkStates) if (v.exp < now) linkStates.delete(k); };

export const oauth = express.Router();

// เชื่อมบัญชี LINE/Facebook เข้ากับบัญชีที่สมัครด้วย Username (ต้องล็อกอินอยู่) → คืน URL ให้หน้าเว็บเด้งไป
oauth.post('/:provider(line|facebook)/link', async (req, res) => {
  const p = req.params.provider;
  const uid = userIdFromRequest(req);
  if (!uid) return res.status(401).json({ error: 'unauthorized' });
  if (!enabled(p)) return res.status(400).json({ error: 'oauth_disabled' });
  const state = crypto.randomBytes(16).toString('hex');
  sweepLinks();
  linkStates.set(state, { uid, exp: Date.now() + LINK_TTL });
  const secure = origin(req).startsWith('https') ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${cookieName(p)}=${state}; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=600${secure}`);
  res.json({ url: PROVIDERS[p].authUrl(PROVIDERS[p].id(), redirectUri(req, p), state) });
});

oauth.get('/:provider(line|facebook)', (req, res) => {
  const p = req.params.provider;
  if (!PROVIDERS[p]) return res.status(404).json({ error: 'unknown_provider' });
  if (!enabled(p)) return res.redirect(back(req, 'autherr=oauth_disabled'));
  const state = crypto.randomBytes(16).toString('hex');
  const secure = origin(req).startsWith('https') ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${cookieName(p)}=${state}; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=600${secure}`);
  res.redirect(PROVIDERS[p].authUrl(PROVIDERS[p].id(), redirectUri(req, p), state));
});

oauth.get('/:provider(line|facebook)/callback', async (req, res) => {
  const p = req.params.provider;
  if (!PROVIDERS[p] || !enabled(p)) return res.redirect(back(req, 'autherr=oauth_disabled'));
  res.setHeader('Set-Cookie', `${cookieName(p)}=; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=0`);
  try {
    if (req.query.error) return res.redirect(back(req, 'autherr=oauth_denied'));
    const state = String(req.query.state || '');
    const saved = readCookie(req, cookieName(p));
    const same = state.length > 0 && state.length === saved.length && crypto.timingSafeEqual(Buffer.from(state), Buffer.from(saved));
    if (!same || !req.query.code) return res.redirect(back(req, 'autherr=oauth_state'));
    const ext = await PROVIDERS[p].profile(String(req.query.code), redirectUri(req, p));
    const link = linkStates.get(state);
    if (link) {
      linkStates.delete(state);
      if (link.exp < Date.now()) return res.redirect(back(req, 'autherr=oauth_state'));
      const col = PROVIDERS[p].col;
      const [taken] = await pool.query(`SELECT id FROM users WHERE ${col} = ? AND id <> ?`, [ext.externalId, link.uid]);
      if (taken.length > 0) return res.redirect(back(req, 'autherr=already_linked'));
      await pool.query(`UPDATE users SET ${col} = ? WHERE id = ?`, [ext.externalId, link.uid]);
      return res.redirect(back(req, `linked=${p}`));
    }
    const user = await findOrCreate(p, ext);
    if (user.status === 'suspended') return res.redirect(back(req, 'autherr=suspended'));
    // token อยู่ใน fragment (#) เพื่อไม่ให้ถูกส่งเข้า log ของเซิร์ฟเวอร์/proxy
    res.redirect(`${origin(req)}/?account#login=${encodeURIComponent(issueUserToken(user.id))}`);
  } catch (err) {
    console.error(`[oauth:${p}]`, err.message);
    res.redirect(back(req, 'autherr=oauth_failed'));
  }
});
