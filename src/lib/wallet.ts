import { WalletState, WalletEntry, walletKey } from '../types';

/** บันทึกรายการเข้า Wallet ของผู้เล่น (สร้างบัญชีให้ถ้ายังไม่มี) — amount บวก = เครดิตเพิ่ม/หนี้ลด · ลบ = เครดิตลด/หนี้เพิ่ม */
export function addWalletEntry(w: WalletState, name: string, type: WalletEntry['type'], amount: number, note?: string): WalletState {
  const key = walletKey(name);
  if (!key || !Number.isFinite(amount) || amount === 0) return w;
  const acc = w[key] ?? { name: name.trim(), balance: 0, entries: [] };
  const entry: WalletEntry = { id: Math.random().toString(36).slice(2, 10), ts: Date.now(), type, amount, ...(note ? { note } : {}) };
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
