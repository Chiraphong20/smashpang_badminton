import { WalletState, WalletEntry, WalletAccount, walletKey } from '../types';

/** บันทึกรายการเข้า Wallet ของผู้เล่น (สร้างบัญชีให้ถ้ายังไม่มี) — amount บวก = เครดิตเพิ่ม/หนี้ลด · ลบ = เครดิตลด/หนี้เพิ่ม */
export function addWalletEntry(w: WalletState, name: string, type: WalletEntry['type'], amount: number, note?: string, parts?: WalletEntry['parts']): WalletState {
  const key = walletKey(name);
  if (!key || !Number.isFinite(amount) || amount === 0) return w;
  const acc = w[key] ?? { name: name.trim(), balance: 0, entries: [] };
  const entry: WalletEntry = { id: Math.random().toString(36).slice(2, 10), ts: Date.now(), type, amount, ...(note ? { note } : {}), ...(parts ? { parts } : {}) };
  return { ...w, [key]: { ...acc, balance: acc.balance + amount, entries: [entry, ...acc.entries].slice(0, 200) } };
}

export const walletBalance = (w: WalletState, name: string) => w[walletKey(name)]?.balance ?? 0;

export const walletTotals = (w: WalletState) => {
  const accs = Object.values(w);
  return {
    debt: accs.reduce((s, a) => s + (a.balance < 0 ? -a.balance : 0), 0),
    credit: accs.reduce((s, a) => s + (a.balance > 0 ? a.balance : 0), 0),
    debtors: accs.filter(a => a.balance < 0).length,
  };
};

/** รายการค้างที่ยังไม่ได้ชำระของบัญชีนี้ (ตัดจากรายการล่าสุดย้อนไป ให้รวมเท่ายอดค้างปัจจุบัน) + ค้างมากี่วัน */
export function outstandingDebts(acc: WalletAccount) {
  if (acc.balance >= 0) return { items: [] as Array<{ entry: WalletEntry; remaining: number }>, days: 0, since: 0, court: 0, shuttle: 0, snack: 0 };
  let left = -acc.balance;
  const items: Array<{ entry: WalletEntry; remaining: number }> = [];
  for (const e of acc.entries) { // entries เรียงใหม่→เก่า
    if (e.type !== 'debt' || left <= 0) continue;
    const amt = Math.min(-e.amount, left);
    items.push({ entry: e, remaining: amt });
    left -= amt;
  }
  const dayKey = (ts: number) => new Date(ts).toDateString();
  const days = new Set(items.map(i => dayKey(i.entry.ts))).size;
  const since = items.length ? Math.min(...items.map(i => i.entry.ts)) : 0;
  let court = 0, shuttle = 0, snack = 0;
  for (const { entry, remaining } of items) {
    const p = entry.parts; const full = -entry.amount;
    if (!p || full <= 0) continue;
    const r = remaining / full; // ถ้าชำระบางส่วนแล้ว ลดตามสัดส่วน
    court += p.court * r; shuttle += p.shuttle * r; snack += p.snack * r;
  }
  return { items, days, since, court, shuttle, snack };
}
