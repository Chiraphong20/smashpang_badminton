import React, { useState } from 'react';
import { X, Copy } from 'lucide-react';
import { UnpaidPerson } from '../lib/unpaid';

const fmt = (n: number) => `฿${Math.round(n).toLocaleString()}`;
const dayTxt = (ts: number) => new Date(ts).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });

// ค้างชำระ — รายชื่อคนที่มียอดค้างและยังไม่ได้กดชำระเงิน (วันนี้ + วันก่อนหน้า) แยกค่าสนาม/ค่าลูก/ค่าน้ำ
export function UnpaidModal({ people, readOnly, onSettle, onGoCollect, onClose }: {
  people: UnpaidPerson[]; readOnly?: boolean; onSettle: (keys: string[]) => void; onGoCollect: () => void; onClose: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const total = people.reduce((s, p) => s + p.total, 0);

  const copy = async () => {
    const text = people.length === 0 ? 'ไม่มียอดค้างชำระ'
      : `ยอดค้างชำระ\n${people.map((p, i) => {
        const parts = [p.court > 0 && `สนาม ${fmt(p.court)}`, p.shuttle > 0 && `ลูก ${fmt(p.shuttle)}`, p.snack > 0 && `น้ำ/ขนม ${fmt(p.snack)}`].filter(Boolean).join(' ');
        return `${i + 1}. ${p.name} ${fmt(p.total)}${p.days > 1 ? ` (ค้าง ${p.days} วัน)` : ''}${parts ? ` [${parts}]` : ''}`;
      }).join('\n')}\nรวม ${fmt(total)}`;
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { window.prompt('คัดลอกข้อความนี้', text); }
  };

  return (
    <div className="fixed inset-0 z-[550] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 overflow-y-auto" onClick={onClose}>
      <div className="bg-white rounded-3xl w-full max-w-2xl my-auto shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="relative px-6 py-5 text-white" style={{ background: 'linear-gradient(90deg, var(--color-primary), color-mix(in srgb, var(--color-primary) 70%, #000))' }}>
          <h2 className="font-headline font-black text-2xl">ค้างชำระ</h2>
          <p className="text-xs text-white/70">คนที่มียอดค้างและยังไม่ได้กดชำระเงิน</p>
          <button onClick={onClose} aria-label="ปิด" className="absolute right-4 top-4 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"><X size={18} /></button>
        </div>
        <div className="p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-2xl bg-red-50 p-3"><p className="text-[11px] font-bold text-red-400">ยอดค้างรวม</p><p className="font-headline font-black text-2xl text-red-600">{fmt(total)}</p></div>
            <div className="rounded-2xl bg-background p-3"><p className="text-[11px] font-bold text-on-surface/40">คนค้างชำระ</p><p className="font-headline font-black text-2xl text-primary">{people.length} คน</p></div>
          </div>
          {people.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button onClick={copy} className="flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-black bg-primary/10 text-primary hover:bg-primary/15"><Copy size={13} /> {copied ? 'คัดลอกแล้ว' : 'คัดลอกยอดค้าง'}</button>
              {people.some(p => p.items.some(i => i.today)) && !readOnly && (
                <button onClick={() => { onClose(); onGoCollect(); }} className="px-3 py-2 rounded-full text-xs font-black bg-primary text-white">ไปเก็บเงินที่หน้าหลัก</button>
              )}
            </div>
          )}
          {people.length === 0 && <p className="text-center text-sm text-on-surface/40 font-semibold py-8">ไม่มียอดค้างชำระ</p>}
          <div className="space-y-2">
            {people.map(p => {
              const isOpen = open === p.name;
              return (
                <div key={p.name} className="rounded-2xl border-2 border-primary/10 overflow-hidden">
                  <button onClick={() => setOpen(isOpen ? null : p.name)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-background">
                    <span className="flex-1 min-w-0">
                      <span className="block truncate font-black text-on-surface">{p.name}</span>
                      <span className="block text-[11px] font-semibold text-red-400">
                        {p.days > 1 ? `ค้าง ${p.days} วัน · ตั้งแต่ ${dayTxt(p.since)}` : p.items[0]?.today ? 'วันนี้' : `วันที่ ${dayTxt(p.since)}`}
                      </span>
                    </span>
                    <span className="px-3 py-1 rounded-full text-sm font-black bg-red-100 text-red-600">{fmt(p.total)}</span>
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 pt-2 space-y-2 border-t border-primary/5">
                      <div className="flex flex-wrap gap-1.5 text-[11px] font-black">
                        {p.court > 0 && <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-500">ค่าสนาม {fmt(p.court)}</span>}
                        {p.shuttle > 0 && <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-500">ค่าลูก {fmt(p.shuttle)}</span>}
                        {p.snack > 0 && <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-500">ค่าน้ำ/ขนม {fmt(p.snack)}</span>}
                      </div>
                      {p.items.map(i => (
                        <div key={i.key} className="flex items-center gap-2 text-xs">
                          <span className="w-14 shrink-0 text-on-surface/50">{i.today ? 'วันนี้' : dayTxt(i.date)}</span>
                          <span className="flex-1 min-w-0 font-semibold text-on-surface/70">{i.games} เกม · สนาม {fmt(i.court)} · ลูก {fmt(i.shuttle)} · น้ำ/ขนม {fmt(i.snack)}</span>
                          <span className="font-black text-red-500 shrink-0">{fmt(i.amount)}</span>
                          {!i.today && !readOnly && (
                            <button onClick={() => { if (confirm(`ยืนยันว่า ${p.name} ชำระยอดวันที่ ${dayTxt(i.date)} (${fmt(i.amount)}) แล้ว?\nระบบจะบันทึกเป็นรายรับของวันนี้`)) onSettle([i.key]); }}
                              className="px-3 py-2 rounded-xl bg-green-100 text-green-700 font-black shrink-0">ชำระแล้ว</button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-[11px] text-on-surface/40 font-semibold">ยอดของวันนี้ ให้กดชำระที่หน้าหลักตามปกติ รายการวันก่อนหน้าที่เก็บเงินได้แล้ว กด "ชำระแล้ว" ระบบจะบันทึกเป็นรายรับของวันนี้</p>
        </div>
      </div>
    </div>
  );
}
