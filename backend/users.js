import { logoUrl } from './logo.js';
import crypto from 'crypto';
import express from 'express';
import { pool } from './db.js';
import { hashPin, verifyPin, issueToken, issueUserToken, hashSecret, userIdFromRequest } from './auth.js';
import { effectivePlan, usageFor, sanitizeOverrides, mountAdminPlans, monthStartMs } from './plans.js';
import { activityByGroup, mountAdminActivity } from './activity.js';
import { emailEnabled, sendMail } from './mailer.js';
import { oauthStatus } from './oauth.js';
import { sanitize as sanitizeListing } from './listings.js';

// ───────────────────────── ตั้งค่า (.env) ─────────────────────────
// ADMIN_EMAIL : อีเมลที่สมัครแล้วจะได้เป็นแอดมินระบบ — ไม่มีการยืนยันอีเมลแล้ว จึงควรสมัครบัญชีนี้เป็นคนแรกทันทีหลังติดตั้ง
// APP_URL     : URL ของเว็บ (ใช้เป็นค่าอ้างอิง)
const APP_URL = (process.env.APP_URL || '').replace(/\/$/, '');
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();

// อีเมลรูปแบบทั่วไป (ไม่ต้องเป็น Gmail) — ใช้เป็นตัวระบุบัญชีสำหรับล็อกอิน ไม่มีการส่งอีเมลยืนยัน
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,20}$/;
const GROUP_ID_RE = /^[a-z0-9][a-z0-9-]{2,29}$/;
const PIN_RE = /^\d{4,8}$/;

const newId = () => crypto.randomBytes(10).toString('hex');

export const publicConfig = () => ({ emailEnabled: emailEnabled(), ...oauthStatus() });

const userDto = (u) => ({ id: u.id, email: u.email, username: u.username, displayName: u.display_name, role: u.role, status: u.status,
  contact: { name: u.contact_name || '', phone: u.phone || '', line: u.contact_line || '', showPhone: u.show_phone !== 0, showLine: u.show_line !== 0 }, contactDone: !!u.contact_done,
  linked: { line: !!u.line_id, facebook: !!u.facebook_id } });

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch((err) => {
  console.error(err);
  res.status(500).json({ error: 'server_error' });
});

// ───────────────────────── OTP ยืนยันอีเมล ─────────────────────────
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const otpHash = (userId, code) => hashSecret(`${userId}:${code}`);

// สร้างรหัส 6 หลักแล้วส่งอีเมล — คืน 'cooldown' ถ้าเพิ่งส่งไปไม่ถึง 60 วินาที, โยน error ถ้าส่งไม่สำเร็จ
async function sendOtp(user, purpose = 'verify') {
  const [rows] = await pool.query('SELECT sent_at FROM email_otp WHERE user_id = ?', [user.id]);
  if (rows[0] && Date.now() - Number(rows[0].sent_at) < OTP_COOLDOWN_MS) return 'cooldown';
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  const now = Date.now();
  await pool.query(
    'INSERT INTO email_otp (user_id, otp_hash, attempts, expires_at, sent_at) VALUES (?, ?, 0, ?, ?) ON DUPLICATE KEY UPDATE otp_hash = VALUES(otp_hash), attempts = 0, expires_at = VALUES(expires_at), sent_at = VALUES(sent_at)',
    [user.id, otpHash(user.id, code), now + OTP_TTL_MS, now]
  );
  const reset = purpose === 'reset';
  await sendMail({
    to: user.email,
    subject: reset ? `รหัสตั้งรหัสผ่านใหม่ SmashPang: ${code}` : `รหัสยืนยัน SmashPang: ${code}`,
    html: reset
      ? `<p>สวัสดี ${user.display_name}</p><p>รหัสสำหรับตั้งรหัสผ่านใหม่ของบัญชี SmashPang คือ</p><p style="font-size:30px;font-weight:bold;letter-spacing:6px">${code}</p><p>รหัสนี้หมดอายุใน 10 นาที หากคุณไม่ได้ขอตั้งรหัสผ่านใหม่ กรุณาเพิกเฉยต่ออีเมลนี้ รหัสผ่านเดิมของคุณจะไม่เปลี่ยน</p>`
      : `<p>สวัสดี ${user.display_name}</p><p>รหัสยืนยันอีเมลของคุณคือ</p><p style="font-size:30px;font-weight:bold;letter-spacing:6px">${code}</p><p>รหัสนี้หมดอายุใน 10 นาที หากคุณไม่ได้สมัคร SmashPang กรุณาเพิกเฉยต่ออีเมลนี้</p>`,
  });
  return 'sent';
}

// ───────────────────────── middleware ─────────────────────────
async function loadUser(req, res, next) {
  const uid = userIdFromRequest(req);
  if (!uid) return res.status(401).json({ error: 'unauthorized' });
  const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [uid]);
  const user = rows[0];
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  if (user.status !== 'active') return res.status(403).json({ error: user.status === 'pending' ? 'not_verified' : 'suspended' });
  req.user = user;
  next();
}

const requireAdmin = (req, res, next) =>
  req.user.role === 'admin' ? next() : res.status(403).json({ error: 'forbidden' });

// กัน brute force / สแปมสมัคร ต่อ IP
const hits = new Map();
const throttle = (max, windowMs) => (req, res, next) => {
  const key = `${req.path}|${req.ip}`;
  const now = Date.now();
  const rec = hits.get(key);
  if (!rec || rec.resetAt <= now) hits.set(key, { count: 1, resetAt: now + windowMs });
  else if (++rec.count > max) return res.status(429).json({ error: 'too_many_attempts' });
  next();
};

// ───────────────────────── /api/auth ─────────────────────────
export const auth = express.Router();

// สมัคร: Username + รหัสผ่าน (อีเมล/เบอร์โทรไม่บังคับ) — ใช้งานและล็อกอินให้ทันที ไม่มีการยืนยัน OTP
auth.post('/register', throttle(10, 60 * 60 * 1000), wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const username = String(req.body?.username || '').trim();
  const phone = String(req.body?.phone || '').replace(/[^\d+]/g, '').slice(0, 20);
  if (email && (!EMAIL_RE.test(email) || email.length > 190)) return res.status(400).json({ error: 'invalid_email' });
  if (password.length < 6 || password.length > 100) return res.status(400).json({ error: 'weak_password' });
  if (!USERNAME_RE.test(username)) return res.status(400).json({ error: 'invalid_username' });
  if (phone && !/^\+?\d{9,15}$/.test(phone)) return res.status(400).json({ error: 'invalid_phone' });

  const [nameTaken] = await pool.query('SELECT id FROM users WHERE username = ? AND (email IS NULL OR email <> ?)', [username, email || '']);
  if (nameTaken.length > 0) return res.status(409).json({ error: 'username_taken' });
  let user;
  const exist = email ? (await pool.query('SELECT * FROM users WHERE email = ?', [email]))[0] : [];
  if (exist.length > 0) {
    // บัญชีเก่าที่ค้างรอ OTP: ให้สมัครทับและเปิดใช้งานได้เลย · บัญชีที่ใช้งานแล้ว = อีเมลซ้ำ
    if (exist[0].status !== 'pending') return res.status(409).json({ error: 'email_taken' });
    await pool.query("UPDATE users SET username = ?, display_name = ?, password_hash = ?, phone = ?, status = 'active' WHERE id = ?",
      [username, username, hashPin(password), phone || null, exist[0].id]);
    user = { id: exist[0].id };
  } else {
    const id = newId();
    const role = email && email === ADMIN_EMAIL ? 'admin' : 'owner';
    await pool.query(
      "INSERT INTO users (id, email, username, password_hash, phone, display_name, role, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)",
      [id, email || null, username, hashPin(password), phone || null, username, role, Date.now()]
    );
    user = { id };
  }
  res.json({ ok: true, token: issueUserToken(user.id) });
}));

// ส่งรหัส OTP ใหม่ (รอ 60 วินาทีระหว่างครั้ง) — ตอบเหมือนกันเสมอ ไม่บอกว่าอีเมลนี้มีในระบบหรือไม่
auth.post('/resend', throttle(10, 60 * 60 * 1000), wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!emailEnabled()) return res.json({ ok: true });
  const [rows] = await pool.query("SELECT * FROM users WHERE email = ? AND status = 'pending'", [email]);
  if (rows[0]) {
    try { if ((await sendOtp(rows[0])) === 'cooldown') return res.status(429).json({ error: 'cooldown' }); }
    catch (e) { console.error('OTP email failed:', e.message); return res.status(502).json({ error: 'email_failed' }); }
  }
  res.json({ ok: true });
}));

// ตรวจรหัส OTP → เปิดใช้งานบัญชี + ล็อกอินให้เลย
auth.post('/verify-otp', throttle(30, 60 * 60 * 1000), wrap(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.code || '').trim();
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'invalid_code' });
  const [users] = await pool.query("SELECT id FROM users WHERE email = ? AND status = 'pending'", [email]);
  if (users.length === 0) return res.status(400).json({ error: 'invalid_code' });
  const uid = users[0].id;
  const [rows] = await pool.query('SELECT otp_hash, attempts, expires_at FROM email_otp WHERE user_id = ?', [uid]);
  const row = rows[0];
  if (!row || Number(row.expires_at) < Date.now()) return res.status(400).json({ error: 'code_expired' });
  if (row.attempts >= OTP_MAX_ATTEMPTS) return res.status(429).json({ error: 'too_many_codes' });
  if (row.otp_hash !== otpHash(uid, code)) {
    await pool.query('UPDATE email_otp SET attempts = attempts + 1 WHERE user_id = ?', [uid]);
    return res.status(400).json({ error: 'invalid_code', left: Math.max(0, OTP_MAX_ATTEMPTS - row.attempts - 1) });
  }
  await pool.query("UPDATE users SET status = 'active' WHERE id = ?", [uid]);
  await pool.query('DELETE FROM email_otp WHERE user_id = ?', [uid]);
  res.json({ ok: true, token: issueUserToken(uid) });
}));

// ลืมรหัสผ่าน: ขอรหัส 6 หลักทางอีเมล — ตอบเหมือนกันเสมอ ไม่บอกว่าบัญชีนี้มีในระบบหรือไม่
auth.post('/forgot', throttle(10, 60 * 60 * 1000), wrap(async (req, res) => {
  if (!emailEnabled()) return res.status(503).json({ error: 'email_disabled' });
  const ident = String(req.body?.identifier || '').trim();
  if (!ident || ident.length > 190) return res.status(400).json({ error: 'missing_identifier' });
  const [rows] = await pool.query("SELECT * FROM users WHERE (username = ? OR email = ?) AND status = 'active'", [ident, ident.toLowerCase()]);
  if (rows[0]) {
    try { await sendOtp(rows[0], 'reset'); } catch (e) { console.error('reset OTP email failed:', e.message); }
  }
  res.json({ ok: true });
}));

// ตั้งรหัสผ่านใหม่ด้วยรหัส 6 หลัก → ล็อกอินให้เลย
auth.post('/reset', throttle(20, 60 * 60 * 1000), wrap(async (req, res) => {
  const ident = String(req.body?.identifier || '').trim();
  const code = String(req.body?.code || '').trim();
  const password = String(req.body?.password || '');
  if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'invalid_code' });
  if (password.length < 6 || password.length > 100) return res.status(400).json({ error: 'weak_password' });
  const [users] = await pool.query("SELECT id FROM users WHERE (username = ? OR email = ?) AND status = 'active'", [ident, ident.toLowerCase()]);
  if (users.length === 0) return res.status(400).json({ error: 'invalid_code' });
  const uid = users[0].id;
  const [rows] = await pool.query('SELECT otp_hash, attempts, expires_at FROM email_otp WHERE user_id = ?', [uid]);
  const row = rows[0];
  if (!row || Number(row.expires_at) < Date.now()) return res.status(400).json({ error: 'code_expired' });
  if (row.attempts >= OTP_MAX_ATTEMPTS) return res.status(429).json({ error: 'too_many_codes' });
  if (row.otp_hash !== otpHash(uid, code)) {
    await pool.query('UPDATE email_otp SET attempts = attempts + 1 WHERE user_id = ?', [uid]);
    return res.status(400).json({ error: 'invalid_code', left: Math.max(0, OTP_MAX_ATTEMPTS - row.attempts - 1) });
  }
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hashPin(password), uid]);
  await pool.query('DELETE FROM email_otp WHERE user_id = ?', [uid]);
  res.json({ ok: true, token: issueUserToken(uid) });
}));

auth.post('/verify', throttle(30, 60 * 60 * 1000), wrap(async (req, res) => {
  const hash = hashSecret(String(req.body?.token || ''));
  const [rows] = await pool.query('SELECT user_id, expires_at FROM verifications WHERE token_hash = ?', [hash]);
  if (rows.length === 0 || rows[0].expires_at < Date.now()) return res.status(400).json({ error: 'invalid_or_expired' });
  await pool.query("UPDATE users SET status = 'active' WHERE id = ? AND status = 'pending'", [rows[0].user_id]);
  await pool.query('DELETE FROM verifications WHERE token_hash = ?', [hash]);
  res.json({ ok: true, token: issueUserToken(rows[0].user_id) });
}));

auth.post('/login', throttle(15, 10 * 60 * 1000), wrap(async (req, res) => {
  const ident = String(req.body?.identifier || '').trim();
  const [rows] = await pool.query('SELECT * FROM users WHERE username = ? OR email = ?', [ident, ident.toLowerCase()]);
  const user = rows[0];
  if (!user || !user.password_hash || !verifyPin(String(req.body?.password || ''), user.password_hash)) {
    return res.status(401).json({ error: 'wrong_credentials' });
  }
  if (user.status === 'pending') {
    // ไม่มีการยืนยัน OTP แล้ว — บัญชีเก่าที่ค้างรอยืนยันเปิดใช้งานให้เลย
    await pool.query("UPDATE users SET status = 'active' WHERE id = ?", [user.id]);
    user.status = 'active';
  }
  if (user.status === 'suspended') return res.status(403).json({ error: 'suspended' });
  res.json({ token: issueUserToken(user.id), user: userDto(user) });
}));

// ───────────────────────── /api/me (เจ้าของก๊วน) ─────────────────────────
export const me = express.Router();
me.use(wrap(loadUser));

me.get('/', (req, res) => res.json(userDto(req.user)));

// ข้อมูลติดต่อของผู้จัด (กรอกหลังสมัคร/เข้าครั้งแรก — ข้ามได้)
me.put('/contact', wrap(async (req, res) => {
  const b = req.body || {};
  if (b.skip) {
    await pool.query('UPDATE users SET contact_done = 1 WHERE id = ?', [req.user.id]);
    return res.json({ ok: true });
  }
  const name = String(b.name || '').trim().slice(0, 60);
  const line = String(b.line || '').trim().slice(0, 60);
  const phone = String(b.phone || '').replace(/[^\d+]/g, '');
  if (phone && !/^\+?\d{9,15}$/.test(phone)) return res.status(400).json({ error: 'invalid_phone' });
  await pool.query(
    'UPDATE users SET contact_name = ?, phone = ?, contact_line = ?, show_phone = ?, show_line = ?, contact_done = 1 WHERE id = ?',
    [name || null, phone || null, line || null, b.showPhone === false ? 0 : 1, b.showLine === false ? 0 : 1, req.user.id]);
  res.json({ ok: true });
}));

me.get('/groups', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT id, name, status, created_at, logo_at FROM `groups` WHERE owner_id = ? ORDER BY created_at DESC', [req.user.id]);
  res.json(rows.map(g => ({ id: g.id, name: g.name, status: g.status, createdAt: Number(g.created_at), role: 'owner', logoUrl: logoUrl(g.id, g.logo_at) })));
}));

// ก๊วนที่ฉันเป็นผู้ช่วย
me.get('/helping', wrap(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT g.id, g.name, g.status, g.created_at, g.logo_at, u.display_name AS owner_name FROM group_helpers h JOIN `groups` g ON g.id = h.group_id LEFT JOIN users u ON u.id = g.owner_id WHERE h.user_id = ? ORDER BY h.added_at DESC',
    [req.user.id]
  );
  res.json(rows.map(g => ({ id: g.id, name: g.name, status: g.status, createdAt: Number(g.created_at), role: 'helper', ownerName: g.owner_name, logoUrl: logoUrl(g.id, g.logo_at) })));
}));

// จัดการผู้ช่วย — เจ้าของก๊วน (หรือแอดมินระบบ) เท่านั้น
const ownedGroup = async (req, res) => {
  const [rows] = await pool.query('SELECT owner_id FROM `groups` WHERE id = ?', [req.params.gid]);
  if (!rows[0]) { res.status(404).json({ error: 'group_not_found' }); return false; }
  if (rows[0].owner_id !== req.user.id && req.user.role !== 'admin') { res.status(403).json({ error: 'forbidden' }); return false; }
  return rows[0];
};

me.get('/groups/:gid/helpers', wrap(async (req, res) => {
  if (!(await ownedGroup(req, res))) return;
  const [rows] = await pool.query(
    'SELECT u.id, u.username, u.email, u.display_name, h.added_at FROM group_helpers h JOIN users u ON u.id = h.user_id WHERE h.group_id = ? ORDER BY h.added_at',
    [req.params.gid]
  );
  res.json(rows.map(u => ({ id: u.id, username: u.username, email: u.email, displayName: u.display_name, addedAt: Number(u.added_at) })));
}));

me.post('/groups/:gid/helpers', wrap(async (req, res) => {
  const g = await ownedGroup(req, res);
  if (!g) return;
  const ident = String(req.body?.identifier || '').trim();
  if (!ident) return res.status(400).json({ error: 'missing_identifier' });
  const [found] = await pool.query("SELECT id, username, email, display_name, status FROM users WHERE username = ? OR email = ?", [ident, ident.toLowerCase()]);
  const u = found[0];
  if (!u || u.status !== 'active') return res.status(404).json({ error: 'user_not_found' });
  if (u.id === g.owner_id) return res.status(400).json({ error: 'is_owner' });
  const [[cnt]] = await pool.query('SELECT COUNT(*) AS n FROM group_helpers WHERE group_id = ?', [req.params.gid]);
  if (Number(cnt.n) >= 10) return res.status(400).json({ error: 'too_many_helpers' });
  await pool.query('INSERT IGNORE INTO group_helpers (group_id, user_id, added_at) VALUES (?, ?, ?)', [req.params.gid, u.id, Date.now()]);
  res.json({ id: u.id, username: u.username, email: u.email, displayName: u.display_name, addedAt: Date.now() });
}));

me.delete('/groups/:gid/helpers/:uid', wrap(async (req, res) => {
  if (!(await ownedGroup(req, res))) return;
  await pool.query('DELETE FROM group_helpers WHERE group_id = ? AND user_id = ?', [req.params.gid, req.params.uid]);
  res.json({ ok: true });
}));

// สร้างก๊วน (ต้องเป็นสมาชิกที่ยืนยันแล้ว) — รูปแบบก๊วนเลือกในระบบตอนเริ่มแต่ละวัน
me.post('/groups', wrap(async (req, res) => {
  const body = req.body || {};
  // รหัสก๊วนไม่บังคับ — ไม่ส่งมาจะสุ่มให้เอง (ผู้ใช้ตั้งเองได้ถ้าต้องการ)
  let id = body.id;
  const autoId = id === undefined || id === null || id === '';
  if (autoId) id = 'g' + crypto.randomBytes(4).toString('hex');
  if (typeof id !== 'string' || !GROUP_ID_RE.test(id)) return res.status(400).json({ error: 'invalid_id' });
  // ก๊วนใหม่ต้องมี ชื่อก๊วน + วัน/เวลาที่ตี + สนาม/สถานที่ (ส่งมาแบบเก่าที่มีแต่ id ก็ยังรับ)
  const full = body.name !== undefined;
  let groupName = id, listing = null;
  if (full) {
    groupName = String(body.name || '').trim();
    if (!groupName || groupName.length > 100) return res.status(400).json({ error: 'invalid_name' });
    listing = sanitizeListing({ schedule: body.schedule, venue: body.venue, mapUrl: body.mapUrl, contact: body.contact, listed: false });
    if (!listing || listing.listed || JSON.parse(listing.schedule).length === 0) return res.status(400).json({ error: 'invalid_schedule' });
    if (!listing.venue) return res.status(400).json({ error: 'invalid_venue' });
  }

  const { plan } = await effectivePlan(req.user.id);
  if (plan.maxGroups != null && (await usageFor(req.user.id)).groups >= plan.maxGroups) {
    return res.status(403).json({ error: 'plan_limit', message: `แพ็กเกจ "${plan.name}" สร้างก๊วนได้สูงสุด ${plan.maxGroups} ก๊วน` });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    let [exists] = await conn.query('SELECT id FROM `groups` WHERE id = ?', [id]);
    if (exists.length > 0 && autoId) {
      id = 'g' + crypto.randomBytes(5).toString('hex');
      [exists] = await conn.query('SELECT id FROM `groups` WHERE id = ?', [id]);
    }
    if (exists.length > 0) { await conn.rollback(); return res.status(409).json({ error: 'id_taken' }); }
    await conn.query(
      'INSERT INTO `groups` (id, name, pin_hash, pin_length, created_at, owner_id) VALUES (?, ?, ?, ?, ?, ?)',
      // ชื่อก๊วนตั้งในระบบตอนเข้าครั้งแรก — ระหว่างนั้นใช้รหัสก๊วนเป็นชื่อชั่วคราว
      // ไม่ใช้ PIN แล้ว — คอลัมน์ pin_hash ยังเป็น NOT NULL จึงใส่ค่าสุ่มที่ไม่มีใครรู้
      [id, groupName, hashPin(crypto.randomBytes(16).toString('hex')), 4, Date.now(), req.user.id]
    );
    await conn.query('INSERT INTO settings (group_id) VALUES (?)', [id]);
    await conn.query('INSERT INTO state_meta (group_id, version) VALUES (?, 0)', [id]);
    if (listing) {
      await conn.query(
        'INSERT INTO group_listings (group_id, listed, description, venue, area, map_url, schedule, levels, price, contact, updated_at) VALUES (?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [id, listing.description, listing.venue, listing.area, listing.mapUrl, listing.schedule, listing.levels, listing.price, listing.contact, Date.now()]);
    }
    await conn.commit();
    res.json({ id });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}));

// เปลี่ยนชื่อก๊วน — เจ้าของก๊วนเท่านั้น (ผู้ช่วยทำไม่ได้)
me.patch('/groups/:gid', wrap(async (req, res) => {
  if (!(await ownedGroup(req, res))) return;
  const name = String(req.body?.name || '').trim();
  if (!name || name.length > 100) return res.status(400).json({ error: 'invalid_name' });
  await pool.query('UPDATE `groups` SET name = ? WHERE id = ?', [name, req.params.gid]);
  res.json({ ok: true, name });
}));

// ลบก๊วน (ลบข้อมูลทั้งหมดของก๊วน กู้คืนไม่ได้) — เจ้าของก๊วนเท่านั้น และต้องส่ง confirm = รหัสก๊วน
me.delete('/groups/:gid', wrap(async (req, res) => {
  if (!(await ownedGroup(req, res))) return;
  if (String(req.body?.confirm || '') !== req.params.gid) return res.status(400).json({ error: 'confirm_mismatch' });
  await pool.query('DELETE FROM `groups` WHERE id = ?', [req.params.gid]);
  res.json({ ok: true });
}));

// เจ้าของก๊วน (หรือแอดมินระบบ) เข้าก๊วนได้โดยไม่ต้องใส่ PIN
me.post('/groups/:gid/enter', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT owner_id, status FROM `groups` WHERE id = ?', [req.params.gid]);
  const g = rows[0];
  if (!g) return res.status(404).json({ error: 'group_not_found' });
  const isOwner = g.owner_id === req.user.id || req.user.role === 'admin';
  let role = 'owner';
  if (!isOwner) {
    const [h] = await pool.query('SELECT 1 FROM group_helpers WHERE group_id = ? AND user_id = ?', [req.params.gid, req.user.id]);
    if (h.length === 0) return res.status(403).json({ error: 'forbidden' });
    role = 'helper';
  }
  if (g.status === 'suspended' && req.user.role !== 'admin') return res.status(403).json({ error: 'group_suspended' });
  res.json({ token: issueToken(req.params.gid, role, req.user.role === 'admin' && g.owner_id !== req.user.id), role });
}));

// ───────────────────────── /api/admin (แอดมินระบบ) ─────────────────────────
export const admin = express.Router();
admin.use(wrap(loadUser), requireAdmin);

admin.get('/overview', wrap(async (req, res) => {
  const [[u]] = await pool.query("SELECT COUNT(*) AS n, SUM(status='pending') AS pending, SUM(status='suspended') AS suspended FROM users");
  const [[g]] = await pool.query("SELECT COUNT(*) AS n, SUM(status='suspended') AS suspended FROM `groups`");
  res.json({ users: Number(u.n), pendingUsers: Number(u.pending || 0), suspendedUsers: Number(u.suspended || 0), groups: Number(g.n), suspendedGroups: Number(g.suspended || 0) });
}));

admin.get('/users', wrap(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT u.*, (SELECT COUNT(*) FROM `groups` g WHERE g.owner_id = u.id) AS group_count, ' +
    '(SELECT COUNT(*) FROM session_usage s WHERE s.owner_id = u.id AND s.started_at >= ?) AS sessions_month FROM users u ORDER BY u.created_at DESC',
    [monthStartMs()]
  );
  res.json(rows.map(u => ({
    ...userDto(u), groupCount: Number(u.group_count), createdAt: Number(u.created_at),
    planId: u.plan_id || null, planExpiresAt: u.plan_expires_at == null ? null : Number(u.plan_expires_at), sessionsThisMonth: Number(u.sessions_month),
  })));
}));

// active = ยืนยันให้ด้วยมือ (กรณีอีเมลไม่ถึง) / ปลดระงับ · suspended = ระงับ
admin.patch('/users/:id', wrap(async (req, res) => {
  const { status } = req.body || {};
  if (!['active', 'suspended'].includes(status)) return res.status(400).json({ error: 'invalid_status' });
  if (req.params.id === req.user.id) return res.status(400).json({ error: 'cannot_modify_self' });
  await pool.query('UPDATE users SET status = ? WHERE id = ?', [status, req.params.id]);
  res.json({ ok: true });
}));

admin.delete('/users/:id', wrap(async (req, res) => {
  if (req.params.id === req.user.id) return res.status(400).json({ error: 'cannot_modify_self' });
  // ก๊วนของผู้ใช้ไม่ถูกลบ — แค่หลุดเจ้าของ (แอดมินจัดการต่อได้)
  await pool.query('UPDATE `groups` SET owner_id = NULL WHERE owner_id = ?', [req.params.id]);
  await pool.query('DELETE FROM users WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));

mountAdminPlans(admin, wrap);
mountAdminActivity(admin, wrap);

admin.get('/groups', wrap(async (req, res) => {
  const [rows] = await pool.query(
    'SELECT g.id, g.name, g.status, g.created_at, u.display_name AS owner_name, u.email AS owner_email, g.feature_overrides FROM `groups` g LEFT JOIN users u ON u.id = g.owner_id ORDER BY g.created_at DESC'
  );
  const act = await activityByGroup();
  res.json(rows.filter(g => act.has(g.id)).map(g => ({ id: g.id, activity: act.get(g.id), name: g.name, status: g.status, createdAt: Number(g.created_at), ownerName: g.owner_name, ownerEmail: g.owner_email, featureOverrides: sanitizeOverrides((() => { try { return JSON.parse(g.feature_overrides); } catch { return {}; } })()) })));
}));

admin.patch('/groups/:id', wrap(async (req, res) => {
  const { status, name, featureOverrides } = req.body || {};
  const sets = []; const vals = [];
  if (featureOverrides !== undefined) { if (!featureOverrides || typeof featureOverrides !== 'object') return res.status(400).json({ error: 'invalid_overrides' }); sets.push('feature_overrides = ?'); vals.push(JSON.stringify(sanitizeOverrides(featureOverrides))); }
  if (status !== undefined) { if (!['active', 'suspended'].includes(status)) return res.status(400).json({ error: 'invalid_status' }); sets.push('status = ?'); vals.push(status); }
  if (name !== undefined) { if (typeof name !== 'string' || !name.trim() || name.length > 100) return res.status(400).json({ error: 'invalid_name' }); sets.push('name = ?'); vals.push(name.trim()); }
  if (sets.length === 0) return res.status(400).json({ error: 'nothing_to_update' });
  const [r] = await pool.query(`UPDATE \`groups\` SET ${sets.join(', ')} WHERE id = ?`, [...vals, req.params.id]);
  if (r.affectedRows === 0) return res.status(404).json({ error: 'group_not_found' });
  res.json({ ok: true });
}));

admin.delete('/groups/:id', wrap(async (req, res) => {
  await pool.query('DELETE FROM `groups` WHERE id = ?', [req.params.id]);
  res.json({ ok: true });
}));
