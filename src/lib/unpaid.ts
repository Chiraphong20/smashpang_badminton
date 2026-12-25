import { Member, SessionRecord } from '../types';

export interface UnpaidItem {
  /** คีย์ไม่ซ้ำของรายการ — วันนี้ = today:<memberId> · วันก่อนหน้า = <sessionId>:<memberId> */
  key: string;
  date: number;
  today: boolean;
  amount: number;
  court: number;
  shuttle: number;
  snack: number;
  games: number;
}
export interface UnpaidPerson {
  name: string;
  total: number;
  days: number;
  since: number;
  court: number;
  shuttle: number;
  snack: number;
  items: UnpaidItem[];
}

const toItem = (m: Member, key: string, date: number, today: boolean): UnpaidItem => ({
  key, date, today, amount: m.balance, court: m.courtBalance, shuttle: m.shuttleBalance, snack: m.snackBalance, games: m.gamesPlayed,
});

/** รวมคนที่ยังมียอดค้างชำระ: วันนี้ (ยังไม่กดชำระ) + วันก่อนหน้าที่จบวันไปทั้งที่ยังไม่ชำระ (ยกเว้นที่กดว่า "ชำระแล้ว") */
export function computeUnpaid(members: Member[], sessionHistory: SessionRecord[], settled: string[], sessionStart: number | null): UnpaidPerson[] {
  const done = new Set(settled);
  const byName = new Map<string, UnpaidPerson>();
  const push = (m: Member, item: UnpaidItem) => {
    const k = m.name.trim().toLowerCase();
    let p = byName.get(k);
    if (!p) { p = { name: m.name.trim(), total: 0, days: 0, since: item.date, court: 0, shuttle: 0, snack: 0, items: [] }; byName.set(k, p); }
    p.items.push(item);
    p.total += item.amount; p.court += item.court; p.shuttle += item.shuttle; p.snack += item.snack;
    p.since = Math.min(p.since, item.date);
  };
  for (const m of members) {
    if (m.balance > 0 && m.status !== 'paid') push(m, toItem(m, `today:${m.id}`, sessionStart ?? m.checkInTime ?? Date.now(), true));
  }
  for (const sess of sessionHistory) {
    for (const m of sess.membersSnapshot || []) {
      const key = `${sess.id}:${m.id}`;
      if (m.balance > 0 && m.status !== 'paid' && !done.has(key)) push(m, toItem(m, key, sess.date, false));
    }
  }
  const out = [...byName.values()];
  for (const p of out) {
    p.items.sort((a, b) => b.date - a.date);
    p.days = new Set(p.items.map(i => new Date(i.date).toDateString())).size;
  }
  return out.sort((a, b) => b.total - a.total);
}

/** ก่อนรวมชื่อซ้ำ: ปิดยอดที่กดชำระไปแล้วของคนกลุ่มนี้ลงในประวัติจริง แล้วเอาคีย์ออก — กันยอดที่จ่ายแล้วกลับมาค้าง หรือยอดที่ยังค้างถูกซ่อน */
export function bakeSettled(sessionHistory: SessionRecord[], settled: string[], memberIds: string[]): { sessionHistory: SessionRecord[]; settled: string[] } {
  const ids = new Set(memberIds), done = new Set(settled);
  const used = new Set<string>();
  const next = sessionHistory.map(s => ({
    ...s,
    membersSnapshot: (s.membersSnapshot || []).map(m => {
      const key = `${s.id}:${m.id}`;
      if (!ids.has(m.id) || !done.has(key)) return m;
      used.add(key);
      return {
        ...m, status: 'paid' as const, balance: 0, courtBalance: 0, shuttleBalance: 0, snackBalance: 0,
        totalCourt: m.totalCourt ?? m.courtBalance, totalShuttle: m.totalShuttle ?? m.shuttleBalance, totalSnack: m.totalSnack ?? m.snackBalance,
      };
    }),
  }));
  return { sessionHistory: next, settled: settled.filter(k => !used.has(k)) };
}
