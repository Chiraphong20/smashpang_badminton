import { Member, PaymentRecord, SessionRecord } from '../types';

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

/** เงินที่รับจากยอดค้างของวันก่อน — ไม่ใช่ยอดของวันที่รับเงิน (ยอดนั้นนับอยู่ในวันที่ตีแล้ว) */
export const isPastDebt = (p: PaymentRecord) => !!p.settles?.length || !!p.note?.startsWith('ชำระยอดค้างวันที่');
/** รายการรับเงินของวันนั้นจริงๆ ไม่รวมเงินค้างของวันก่อน */
export const dayPayments = (ps: PaymentRecord[]) => ps.filter(p => !isPastDebt(p));
export const sumPayments = (ps: PaymentRecord[]) => ps.reduce((a, p) => a + p.amount, 0);

/** ปิดยอดค้างที่จ่ายแล้วลงในวันที่ตี: สมาชิกเป็น "ชำระแล้ว" + มีรายการรับเงินแทน → ยอดรวมของวันนั้นเท่าเดิม */
export function applySettled(s: SessionRecord, settled: Iterable<string>, onUse?: (key: string) => void): SessionRecord {
  const done = new Set(settled);
  const paid: PaymentRecord[] = [];
  const membersSnapshot = (s.membersSnapshot || []).map(m => {
    const key = `${s.id}:${m.id}`;
    if (!done.has(key)) return m;
    onUse?.(key);
    if (m.balance <= 0 || m.status === 'paid') return m;
    paid.push({
      id: `settled-${key}`, memberId: m.id, memberName: m.name, memberRank: m.rank, amount: m.balance, timestamp: s.date, method: 'Cash',
      note: 'ชำระภายหลัง', settledLater: true,
      details: { courtBalance: m.courtBalance, shuttleBalance: m.shuttleBalance, snackHistory: m.snackHistory || [] },
    });
    return {
      ...m, status: 'paid' as const, balance: 0, courtBalance: 0, shuttleBalance: 0, snackBalance: 0,
      totalCourt: m.totalCourt ?? m.courtBalance, totalShuttle: m.totalShuttle ?? m.shuttleBalance, totalSnack: m.totalSnack ?? m.snackBalance,
    };
  });
  return { ...s, membersSnapshot, paymentHistory: [...paid, ...(s.paymentHistory || [])] };
}

/** ก่อนรวมชื่อซ้ำ: ปิดยอดที่กดชำระไปแล้วของคนกลุ่มนี้ลงในประวัติจริง แล้วเอาคีย์ออก — กันยอดที่จ่ายแล้วกลับมาค้าง หรือยอดที่ยังค้างถูกซ่อน */
export function bakeSettled(sessionHistory: SessionRecord[], settled: string[], memberIds: string[]): { sessionHistory: SessionRecord[]; settled: string[] } {
  const ids = new Set(memberIds);
  const mine = settled.filter(k => ids.has(k.slice(k.indexOf(':') + 1)));
  const used = new Set<string>();
  const next = sessionHistory.map(s => applySettled(s, mine, k => used.add(k)));
  return { sessionHistory: next, settled: settled.filter(k => !used.has(k)) };
}
