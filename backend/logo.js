import crypto from 'crypto';
import { pool } from './db.js';
import { requireOwnerRole } from './auth.js';

// โลโก้ก๊วน — เก็บเป็น data URL ในตาราง groups และเสิร์ฟผ่าน key ที่เป็นแฮชของรหัสก๊วน (ไม่เผยรหัสจริง)
const LOGO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;
const MAX_LEN = 400000;   // ~300 KB

/** ลิงก์รูปโลโก้ ('' = ไม่มี) — logoAt เปลี่ยนทุกครั้งที่เปลี่ยนรูป จึงแคชได้นาน */
export const logoUrl = (gid, logoAt) =>
  logoAt ? `/api/listings/logo/${crypto.createHash('sha256').update(String(gid)).digest('hex').slice(0, 16)}?v=${Number(logoAt)}` : '';

export function mountPublicLogo(listings) {
  listings.get('/logo/:key', async (req, res) => {
    try {
      const key = String(req.params.key || '');
      if (!/^[0-9a-f]{16}$/.test(key)) return res.status(404).end();
      const [rows] = await pool.query(
        "SELECT logo FROM `groups` WHERE status = 'active' AND logo_at IS NOT NULL AND LEFT(SHA2(id, 256), 16) = ? LIMIT 1", [key]);
      const m = rows[0]?.logo && /^data:(image\/[a-z]+);base64,(.+)$/.exec(rows[0].logo);
      if (!m) return res.status(404).end();
      res.set({ 'Content-Type': m[1], 'Cache-Control': 'public, max-age=604800', 'X-Content-Type-Options': 'nosniff' });
      res.send(Buffer.from(m[2], 'base64'));
    } catch (err) {
      console.error(err);
      res.status(500).end();
    }
  });
}

// เจ้าของก๊วน: PUT /api/g/:gid/logo { logo: dataUrl | '' } — '' = ลบโลโก้
export function mountGroupLogo(r) {
  r.put('/logo', requireOwnerRole, async (req, res) => {
    const logo = req.body?.logo;
    if (typeof logo !== 'string' || logo.length > MAX_LEN || (logo && !LOGO_RE.test(logo))) return res.status(400).json({ error: 'invalid_logo' });
    try {
      const at = logo ? Date.now() : null;
      await pool.query('UPDATE `groups` SET logo = ?, logo_at = ? WHERE id = ?', [logo || null, at, req.params.gid]);
      res.json({ logoUrl: logoUrl(req.params.gid, at) });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'server_error' });
    }
  });
}
