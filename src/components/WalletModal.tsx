import React, { useMemo, useState } from 'react';
import { X, Plus, Copy } from 'lucide-react';
import { WalletState, WalletEntry, walletKey } from '../types';
import { addWalletEntry, walletTotals, outstandingDebts } from '../lib/wallet';
import { cn } from '../lib/utils';

type Filter = 'all' | 'debt' | 'credit';
type Act = 'topup' | 'debt' | 'settle';
const TYPE_LABEL: Record<WalletEntry['type'], string> = { topup: 'เติมเครดิต', spend: 'หักเครดิตจ่ายบิล', debt: 'ค้างจ่าย', settle: 'ชำระหนี้', adjust: 'ปรับยอด' };
const fmt = (n: number) => `฿${Math.abs(Math.round(n)).toLocaleString()}`;

// Wallet เครดิต + ค้างจ่าย (PayLater) — ดูว่าใครค้าง ใครมีเครดิต เติม/บันทึกค้าง/รับชำระหนี้ และรวบยอดส่งให้คนในก๊วน
export function WalletModal({ wallet, todayNames, readOnly, onChange, onClose }: {
  wallet: WalletState; todayNames: string[]; readOnly?: boolean; onChange: (w: WalletState) => void; onClose: () => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [act, setAct] = useState<Act | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [newName, setNewName] = useState('');
  const [copied, setCopied] = useState(false);

  const totals = walletTotals(wallet);
  const accounts = useMemo(() => Object.entries(wallet)
    .map(([key, a]) => ({ key, ...a }))
    .filter(a => (filter === 'all' || (filter === 'debt' ? a.balance < 0 : a.balance > 0)) && a.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((x, y) => x.balance - y.balance), [wallet, filter, q]);
  const addable = todayNames.filter(n => !wallet[walletKey(n)]);

  const startAct = (key: string, a: Act, bal: number) => { setOpen(key); setAct(a); setAmount(a === 'settle' && bal < 0 ? String(-bal) : ''); setNote(''); };
  const submit = (name: string) => {
    const n = Math.round(Number(amount));
    if (!act || !Number.isFinite(n) || n <= 0) return;
    onChange(addWalletEntry(wallet, name, act, act === 'debt' ? -n : n, note.trim() || undefined));
    setAct(null); setAmount(''); setNote('');
  };
  const addPlayer = (name: string) => {
    const n = name.trim(); if (!n || wallet[walletKey(n)]) return;
    onChange({ ...wallet, [walletKey(n)]: { name: n, balance: 0, entries: [] } });
    setNewName(''); setOpen(walletKey(n));
  };
  const copySummary = async () => {
    const debtors = Object.values(wallet).filter(a => a.balance < 0).sort((x, y) => x.balance - y.balance);
    const text = debtors.length === 0 ? 'ไม่มียอดค้างจ่าย 🎉'
      : `📋 ยอดค้างจ่ายก๊วน\n${debtors.map((a, i) => {
        const o = outstandingDebts(a);
        const parts = [o.court > 0 && `สนาม ${fmt(o.court)}`, o.shuttle > 0 && `ลูก ${fmt(o.shuttle)}`, o.snack > 0 && `น้ำ/ขนม ${fmt(o.snack)}`].filter(Boolean).join(' ');
        return `${i + 1}. ${a.name} ${fmt(a.balance)}${o.days ? ` (ค้าง ${o.days} วัน)` : ''}${parts ? ` [${parts}]` : ''}`;
      }).join('\n')}\nรวม ${fmt(-debtors.reduce((s, a) => s + a.balance, 0))}`;
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { window.prompt('คัดลอกข้อความนี้', text); }
  };

  const chip = (on: boolean) => cn('px-3 py-1.5 rounded-full text-xs font-black border-2 transition-colors', on ? 'bg-primary text-white border-primary' : 'border-primary/15 text-primary/70 hover:border-primary/40');
  const input = 'px-3 py-2 rounded-xl bg-background border-2 border-primary/10 font-bold text-on-surface focus:outline-none focus:border-primary/40';

  return (
    <div className="fixed inset-0 z-[550] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 overflow-y-auto" onClick={onClose}>
      <div className="bg-white rounded-3xl w-full max-w-2xl my-auto shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="relative px-6 py-5 text-white" style={{ background: 'linear-gradient(90deg, var(--color-primary), color-mix(in srgb, var(--color-primary) 70%, #000))' }}>
          <h2 className="font-headline font-black text-2xl">👛 Wallet & ค้างจ่าย</h2>
          <p className="text-xs text-white/70">เครดิตล่วงหน้า · ค้างไว้ก่อน (PayLater) · รวบยอดส่งให้คนในก๊วน</p>
          <button onClick={onClose} aria-label="ปิด" className="absolute right-4 top-4 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"><X size={18} /></button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-red-50 p-3"><p className="text-[11px] font-bold text-red-400">ค้างจ่ายรวม</p><p className="font-headline font-black text-xl text-red-600">{fmt(totals.debt)}</p></div>
            <div className="rounded-2xl bg-green-50 p-3"><p className="text-[11px] font-bold text-green-500">เครดิตคงเหลือ</p><p className="font-headline font-black text-xl text-green-600">{fmt(totals.credit)}</p></div>
            <div className="rounded-2xl bg-background p-3"><p className="text-[11px] font-bold text-on-surface/40">คนค้างจ่าย</p><p className="font-headline font-black text-xl text-primary">{totals.debtors} คน</p></div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {([['all', 'ทั้งหมด'], ['debt', 'ค้างจ่าย'], ['credit', 'มีเครดิต']] as [Filter, string][]).map(([k, l]) => <button key={k} onClick={() => setFilter(k)} className={chip(filter === k)}>{l}</button>)}
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="ค้นหาชื่อ" className={cn(input, 'flex-1 min-w-[8rem] py-1.5')} />
            <button onClick={copySummary} className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black bg-primary/10 text-primary hover:bg-primary/15"><Copy size={13} /> {copied ? 'คัดลอกแล้ว' : 'คัดลอกยอดค้าง'}</button>
          </div>

          {!readOnly && (
            <div className="flex flex-wrap gap-2">
              <input value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => e.key === 'Enter' && addPlayer(newName)} placeholder="เพิ่มผู้เล่นเข้า Wallet (พิมพ์ชื่อ)" maxLength={60} className={cn(input, 'flex-1 min-w-[10rem]')} />
              <button onClick={() => addPlayer(newName)} disabled={!newName.trim()} className="px-4 rounded-xl bg-primary text-white font-black text-sm disabled:opacity-40 flex items-center gap-1"><Plus size={16} /> เพิ่ม</button>
              {addable.length > 0 && (
                <select value="" onChange={e => e.target.value && addPlayer(e.target.value)} className={cn(input, 'text-sm')}>
                  <option value="">เลือกจากคนที่มาวันนี้…</option>
                  {addable.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              )}
            </div>
          )}

          <div className="space-y-2">
            {accounts.length === 0 && <p className="text-center text-sm text-on-surface/40 font-semibold py-8">{Object.keys(wallet).length === 0 ? 'ยังไม่มีใครใน Wallet — เพิ่มผู้เล่น หรือกด "ค้างไว้ก่อน" ตอนเก็บเงินที่หน้าหลัก' : 'ไม่พบรายการ'}</p>}
            {accounts.map(a => {
              const isOpen = open === a.key;
              return (
                <div key={a.key} className="rounded-2xl border-2 border-primary/10 overflow-hidden">
                  <button onClick={() => { setOpen(isOpen ? null : a.key); setAct(null); }} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-background">
                    <span className="flex-1 min-w-0">
                      <span className="block truncate font-black text-on-surface">{a.name}</span>
                      {a.balance < 0 && (() => { const o = outstandingDebts(a); return o.days > 0 ? <span className="block text-[11px] font-semibold text-red-400">ค้าง {o.days} วัน · ตั้งแต่ {new Date(o.since).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}</span> : null; })()}
                    </span>
                    <span className={cn('px-3 py-1 rounded-full text-sm font-black', a.balance < 0 ? 'bg-red-100 text-red-600' : a.balance > 0 ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-400')}>
                      {a.balance < 0 ? `ค้าง ${fmt(a.balance)}` : a.balance > 0 ? `เครดิต ${fmt(a.balance)}` : '฿0'}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 space-y-3 border-t border-primary/5">
                      {!readOnly && (
                        <div className="flex flex-wrap gap-2 pt-3">
                          <button onClick={() => startAct(a.key, 'topup', a.balance)} className={chip(act === 'topup')}>+ เติมเครดิต</button>
                          <button onClick={() => startAct(a.key, 'debt', a.balance)} className={chip(act === 'debt')}>บันทึกค้างจ่าย</button>
                          {a.balance < 0 && <button onClick={() => startAct(a.key, 'settle', a.balance)} className={chip(act === 'settle')}>รับชำระหนี้</button>}
                        </div>
                      )}
                      {act && (
                        <div className="flex flex-wrap gap-2 items-center">
                          <input type="number" inputMode="numeric" min={1} value={amount} onChange={e => setAmount(e.target.value)} onKeyDown={e => e.key === 'Enter' && submit(a.name)} placeholder="จำนวนเงิน" className={cn(input, 'w-32')} autoFocus />
                          <input value={note} onChange={e => setNote(e.target.value)} onKeyDown={e => e.key === 'Enter' && submit(a.name)} placeholder="หมายเหตุ (ไม่บังคับ)" maxLength={80} className={cn(input, 'flex-1 min-w-[8rem]')} />
                          <button onClick={() => submit(a.name)} className="px-4 py-2 rounded-xl bg-primary text-white font-black text-sm">บันทึก</button>
                        </div>
                      )}
                      {a.balance < 0 && (() => {
                        const o = outstandingDebts(a);
                        if (o.items.length === 0) return null;
                        return (
                          <div className="rounded-xl bg-red-50 p-3 space-y-2">
                            <p className="text-xs font-black text-red-600">รายการที่ยังไม่ชำระ · ค้าง {o.days} วัน · รวม {fmt(a.balance)}</p>
                            {(o.court > 0 || o.shuttle > 0 || o.snack > 0) && (
                              <div className="flex flex-wrap gap-1.5 text-[11px] font-black">
                                {o.court > 0 && <span className="px-2 py-0.5 rounded-full bg-white text-red-500">ค่าสนาม {fmt(o.court)}</span>}
                                {o.shuttle > 0 && <span className="px-2 py-0.5 rounded-full bg-white text-red-500">ค่าลูก {fmt(o.shuttle)}</span>}
                                {o.snack > 0 && <span className="px-2 py-0.5 rounded-full bg-white text-red-500">ค่าน้ำ/ขนม {fmt(o.snack)}</span>}
                              </div>
                            )}
                            <div className="space-y-1">
                              {o.items.map(({ entry, remaining }) => (
                                <div key={entry.id} className="flex items-start gap-2 text-xs">
                                  <span className="text-on-surface/50 w-14 shrink-0">{new Date(entry.ts).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}</span>
                                  <span className="flex-1 min-w-0 text-on-surface/70 font-semibold">
                                    {entry.parts ? `${entry.parts.games} เกม · สนาม ${fmt(entry.parts.court)} · ลูก ${fmt(entry.parts.shuttle)} · น้ำ/ขนม ${fmt(entry.parts.snack)}` : (entry.note || 'ค้างจ่าย')}
                                  </span>
                                  <span className="font-black text-red-500 shrink-0">{fmt(remaining)}{remaining < -entry.amount ? ' (เหลือ)' : ''}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                      <div className="space-y-1 max-h-48 overflow-y-auto">
                        {a.entries.length === 0 && <p className="text-xs text-on-surface/30 font-semibold">ยังไม่มีประวัติ</p>}
                        {a.entries.map(e => (
                          <div key={e.id} className="flex items-center gap-2 text-xs">
                            <span className="text-on-surface/40 w-28 shrink-0">{new Date(e.ts).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                            <span className="flex-1 min-w-0 truncate font-semibold text-on-surface/70">{TYPE_LABEL[e.type]}{e.note ? ` · ${e.note}` : ''}</span>
                            <span className={cn('font-black shrink-0', e.amount < 0 ? 'text-red-500' : 'text-green-600')}>{e.amount < 0 ? '−' : '+'}{fmt(e.amount)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
