import { pool } from './db.js';

// ตัดรอบ "จบวันและสรุปยอด" อัตโนมัติ — สำหรับก๊วนที่ผู้จัดลืมกดจบวัน
// ทำเหมือนปุ่ม "จบวันและสรุปยอด" ในแอป (resetDay): เก็บสรุปวันลงประวัติ + ตาราง sessions/games/payments
// แล้วรีเซ็ตสมาชิก/คอร์ท/ยอดของวันนั้น · ทำงานทุกวันช่วงตี 4 (เวลาไทย) ปรับได้ด้วย env AUTO_END_DAY_HOUR
// ปิดทั้งหมดด้วย AUTO_END_DAY=off · ทำซ้ำได้ปลอดภัย (ก๊วนที่จบแล้วไม่มีกิจกรรม จะถูกข้าม)

const BKK_OFFSET = 7 * 60 * 60 * 1000;
const HOUR = Number.isInteger(Number(process.env.AUTO_END_DAY_HOUR)) && process.env.AUTO_END_DAY_HOUR !== '' ? Number(process.env.AUTO_END_DAY_HOUR) : 4;

const parse = (t, fb) => { try { return JSON.parse(t) ?? fb; } catch { return fb; } };

const initialCourts = () => [1, 2, 3, 4, 5].map(n => ({ id: `c${n}`, name: `คอร์ด ${n}`, players: [null, null, null, null], status: 'empty', shuttlecocks: 1 }));

async function endDayForGroup(gid, dryRun) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // ล็อกเวอร์ชันของก๊วน: ถ้าผู้จัดกำลังบันทึกอยู่ จะรอคิว และแท็บที่เปิดค้างไว้จะโดน 409 แล้วโหลดข้อมูลใหม่ (ไม่ทับกัน)
    const [meta] = await conn.query('SELECT version FROM state_meta WHERE group_id = ? FOR UPDATE', [gid]);
    const [rows] = await conn.query('SELECT state_key, state_value FROM system_states WHERE group_id = ?', [gid]);
    const st = Object.fromEntries(rows.map(r => [r.state_key, parse(r.state_value, null)]));

    const members = Array.isArray(st.members) ? st.members : [];
    const gameHistory = Array.isArray(st.gameHistory) ? st.gameHistory : [];
    const paymentHistory = Array.isArray(st.paymentHistory) ? st.paymentHistory : [];
    const sessionHistory = Array.isArray(st.sessionHistory) ? st.sessionHistory : [];
    // มีคนค้างจ่าย (เช่น ซื้อน้ำแต่ยังไม่ได้ตี) ก็ต้องเก็บประวัติ ไม่งั้นยอดค้างหาย
    const hasDebt = members.some(m => (m?.balance || 0) > 0);
    const hasActivity = !!st.sessionStartDate || gameHistory.length > 0 || paymentHistory.length > 0 || hasDebt;
    if (!hasActivity) { await conn.rollback(); return false; }
    if (dryRun) { await conn.rollback(); return { gid, games: gameHistory.length, payments: paymentHistory.length, members: members.length }; }

    const now = Date.now();
    const archived = (gameHistory.length > 0 || paymentHistory.length > 0 || hasDebt) ? {
      id: Math.random().toString(36).slice(2, 11),
      date: Number(st.sessionStartDate) || now,
      gameHistory, paymentHistory,
      membersSnapshot: members,
      mode: st.sessionMode ?? 'perGame',
      modeConfig: st.modeConfig,
    } : null;

    // เก็บลงตารางถาวร (เหมือน POST /sync)
    if (archived) {
      const sessionId = `session-${now}`;
      await conn.query('INSERT INTO sessions (group_id, id, date, status, members_snapshot) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE members_snapshot = VALUES(members_snapshot)',
        [gid, sessionId, now, 'completed', JSON.stringify(members)]);
      for (const g of gameHistory) {
        const gId = g.id || `game-${now}-${Math.random()}`;
        await conn.query('INSERT IGNORE INTO games (group_id, id, session_id, court_id, court_name, played_at, shuttles_used, shuttle_cost, court_fee) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [gid, gId, sessionId, g.courtId, g.courtName, g.playedAt, g.shuttlesUsed, g.shuttleCostPerPerson, g.courtFeePerPerson]);
        await conn.query('DELETE FROM game_players WHERE group_id = ? AND game_id = ?', [gid, gId]);
        for (const p of (g.players || [])) {
          await conn.query('INSERT INTO game_players (group_id, game_id, member_id, member_name, member_rank) VALUES (?, ?, ?, ?, ?)', [gid, gId, p.id, p.name, p.rank]);
        }
      }
      for (const p of paymentHistory) {
        const pId = p.id || `payment-${now}-${Math.random()}`;
        await conn.query('INSERT IGNORE INTO payments (group_id, id, session_id, member_id, member_name, member_rank, amount, method, note, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [gid, pId, sessionId, p.memberId, p.memberName, p.memberRank, p.amount, p.method, p.note || '', p.details ? JSON.stringify(p.details) : null, p.timestamp]);
      }
    }

    const resetMembers = members.map(m => ({
      ...m, gamesPlayed: 0, balance: 0, courtBalance: 0, shuttleBalance: 0, shuttleCount: 0, snackBalance: 0, snackHistory: [],
      paidCourtFee: false, status: 'resting', checkInTime: now, totalCourt: 0, totalShuttle: 0, totalSnack: 0,
    }));
    const next = {
      members: resetMembers,
      courts: initialCourts(),
      gameHistory: [],
      paymentHistory: [],
      sessionHistory: archived ? [archived, ...sessionHistory] : sessionHistory,
      sessionStartDate: null,
      sessionMode: null,
      modeConfig: { ...(st.modeConfig || {}), splitApplied: undefined, splitCourtTotal: 0, splitShuttleTotal: 0 },
    };
    for (const [k, v] of Object.entries(next)) {
      await conn.query('INSERT INTO system_states (group_id, state_key, state_value) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE state_value = VALUES(state_value)', [gid, k, JSON.stringify(v)]);
    }
    await conn.query('UPDATE state_meta SET version = ? WHERE group_id = ?', [(meta[0]?.version ?? 0) + 1, gid]);
    await conn.commit();
    return true;
  } catch (e) {
    await conn.rollback();
    console.error(`[auto-end-day] ${gid} ล้มเหลว:`, e.message);
    return false;
  } finally {
    conn.release();
  }
}

let running = false;
export async function runAutoEndDay({ dryRun = false } = {}) {
  if (running) return [];
  running = true;
  const done = [];
  try {
    const [groups] = await pool.query('SELECT id FROM `groups`');
    for (const g of groups) {
      const r = await endDayForGroup(g.id, dryRun);
      if (r) done.push(dryRun ? r : g.id);
    }
    if (done.length && !dryRun) console.log(`[auto-end-day] ตัดรอบจบวันให้ ${done.length} ก๊วน:`, done.join(', '));
  } catch (e) {
    console.error('[auto-end-day] error:', e.message);
  } finally {
    running = false;
  }
  return done;
}

// เช็กทุก 5 นาที: อยู่ในชั่วโมงที่ตั้งไว้ (เวลาไทย) ก็รัน — ซ้ำได้ปลอดภัย จึงไม่ต้องกลัวรีสตาร์ทตอนตี 4
export function startAutoEndDay() {
  if (String(process.env.AUTO_END_DAY || '').toLowerCase() === 'off') { console.log('[auto-end-day] ปิดอยู่ (AUTO_END_DAY=off)'); return; }
  const tick = () => { if (new Date(Date.now() + BKK_OFFSET).getUTCHours() === HOUR) runAutoEndDay(); };
  setInterval(tick, 5 * 60 * 1000);
  console.log(`[auto-end-day] เปิดใช้งาน — ตัดรอบจบวันอัตโนมัติช่วง ${String(HOUR).padStart(2, '0')}:00–${String(HOUR).padStart(2, '0')}:59 (เวลาไทย)`);
}
