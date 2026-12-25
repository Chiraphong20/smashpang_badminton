import { pool } from './db.js';

// ───────────── การเคลื่อนไหวของแต่ละก๊วน (ให้แอดมินระบบดูว่าก๊วนไหนยังใช้งานอยู่) ─────────────
// last_seen_at   = มีคนของก๊วนเปิดหน้าแอปค้างไว้ (แอปส่ง /ping ทุก 1 นาทีเฉพาะตอนที่หน้าจอเปิดอยู่)
// last_change_at = มีการแก้ข้อมูลจริง (เช็คอิน จัดคอร์ท เก็บเงิน ฯลฯ) — การบันทึกอัตโนมัติที่ข้อมูลเหมือนเดิมไม่นับ
// แอดมินระบบกดเข้าไปดูก๊วนเองจะไม่ถูกนับ (req.byAdmin)
export async function touchGroup(req, changed = false) {
  if (req.byAdmin) return;
  const now = Date.now();
  try {
    await pool.query(
      `UPDATE \`groups\` SET last_seen_at = ?${changed ? ', last_change_at = ?' : ''} WHERE id = ?`,
      changed ? [now, now, req.params.gid] : [now, req.params.gid]
    );
  } catch (err) {
    console.warn('[activity]', err.message);
  }
}

export function mountGroupActivity(r) {
  r.post('/ping', async (req, res) => {
    await touchGroup(req);
    res.json({ ok: true });
  });
}

const DAY = 24 * 60 * 60 * 1000;
const num = (v) => (v == null ? null : Number(v));

// สรุปการใช้งานของทุกก๊วน → Map(groupId → ข้อมูล)
export async function activityByGroup() {
  const since = Date.now() - 30 * DAY;
  const [[seen], [members], [sessions], [games], [usage]] = await Promise.all([
    pool.query('SELECT id, last_seen_at, last_change_at FROM `groups`'),
    pool.query('SELECT group_id, COUNT(*) AS n FROM members GROUP BY group_id'),
    pool.query('SELECT group_id, COUNT(*) AS total, SUM(date >= ?) AS recent, MAX(date) AS last FROM sessions GROUP BY group_id', [since]),
    pool.query('SELECT group_id, COUNT(*) AS n FROM games WHERE played_at >= ? GROUP BY group_id', [since]),
    pool.query('SELECT group_id, MAX(started_at) AS last FROM session_usage GROUP BY group_id'),
  ]);
  const by = (rows) => new Map(rows.map(x => [x.group_id, x]));
  const m = by(members), s = by(sessions), g = by(games), u = by(usage);
  return new Map(seen.map(x => {
    const ses = s.get(x.id);
    // ก่อนมีระบบบันทึกนี้ ใช้วันที่จัดก๊วน/เปิดรอบล่าสุดแทน
    const lastUsed = Math.max(Number(x.last_seen_at || 0), Number(x.last_change_at || 0), Number(ses?.last || 0), Number(u.get(x.id)?.last || 0)) || null;
    return [x.id, {
      lastSeenAt: num(x.last_seen_at), lastChangeAt: num(x.last_change_at), lastUsedAt: lastUsed,
      lastSessionAt: num(ses?.last), sessions30d: Number(ses?.recent || 0), sessionsTotal: Number(ses?.total || 0),
      games30d: Number(g.get(x.id)?.n || 0), memberCount: Number(m.get(x.id)?.n || 0),
    }];
  }));
}

// รายละเอียดของก๊วนเดียว: สถานการณ์ตอนนี้ + การจัดก๊วน 10 ครั้งล่าสุด
export function mountAdminActivity(admin, wrap) {
  admin.get('/groups/:id/activity', wrap(async (req, res) => {
    const gid = req.params.id;
    const [[states], [sessions]] = await Promise.all([
      pool.query("SELECT state_key, state_value FROM system_states WHERE group_id = ? AND state_key IN ('members', 'gameHistory')", [gid]),
      pool.query(
        `SELECT s.id, s.date,
           (SELECT COUNT(*) FROM games g WHERE g.group_id = s.group_id AND g.session_id = s.id) AS games,
           (SELECT COUNT(DISTINCT p.member_id) FROM games g JOIN game_players p ON p.group_id = g.group_id AND p.game_id = g.id
             WHERE g.group_id = s.group_id AND g.session_id = s.id) AS players
         FROM sessions s WHERE s.group_id = ? ORDER BY s.date DESC LIMIT 10`, [gid]),
    ]);
    const st = {};
    for (const row of states) { try { st[row.state_key] = JSON.parse(row.state_value); } catch { /* ข้ามค่าที่เสีย */ } }
    const mem = Array.isArray(st.members) ? st.members : [];
    res.json({
      now: {
        waiting: mem.filter(m => m?.status === 'waiting').length,
        playing: mem.filter(m => m?.status === 'playing').length,
        games: Array.isArray(st.gameHistory) ? st.gameHistory.length : 0,
      },
      sessions: sessions.map(s => ({ id: s.id, date: Number(s.date), games: Number(s.games), players: Number(s.players) })),
    });
  }));
}
