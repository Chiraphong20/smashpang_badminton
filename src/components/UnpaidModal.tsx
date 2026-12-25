import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X, Copy, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { UnpaidPerson } from '../lib/unpaid';

const fmt = (n: number) => `฿${Math.round(n).toLocaleString()}`;
const dayTxt = (ts: number) => new Date(ts).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });

// ค้างมาแล้วกี่วัน นับจากรายการเก่าสุดที่ยังไม่จ่าย
const ageDays = (p: UnpaidPerson) => Math.round((new Date().setHours(0, 0, 0, 0) - new Date(p.since).setHours(0, 0, 0, 0)) / 864e5);

type AgeFilter = 'all' | 'today' | 'week' | 'month' | 'old';
const AGE: [AgeFilter, string, (p: UnpaidPerson) => boolean][] = [
  ['all', 'ทั้งหมด', () => true],
  ['today', 'มียอดวันนี้', p => p.items.some(i => i.today)],
  ['week', 'ไม่เกิน 7 วัน', p => ageDays(p) <= 7],
  ['month', '8–30 วัน', p => ageDays(p) > 7 && ageDays(p) <= 30],
  ['old', 'เกิน 30 วัน', p => ageDays(p) > 30],
];
type SortKey = 'most' | 'least' | 'oldest' | 'name';
const SORTS: Record<SortKey, [string, (a: UnpaidPerson, b: UnpaidPerson) => number]> = {
  most: ['ยอดมากสุดก่อน', (a, b) => b.total - a.total],
  least: ['ยอดน้อยสุดก่อน', (a, b) => a.total - b.total],
  oldest: ['ค้างนานสุดก่อน', (a, b) => a.since - b.since || b.total - a.total],
  name: ['ชื่อ ก–ฮ', (a, b) => a.name.localeCompare(b.name, 'th')],
};
const SIZES = [10, 20, 50];
const SIZE_KEY = 'sp_unpaid_pagesize';

// ค้างชำระ — รายชื่อคนที่มียอดค้างและยังไม่ได้กดชำระเงิน (วันนี้ + วันก่อนหน้า) แยกค่าสนาม/ค่าลูก/ค่าน้ำ
export function UnpaidModal({ people, readOnly, onSettle, onGoCollect, onClose }: {
  people: UnpaidPerson[]; readOnly?: boolean; onSettle: (keys: string[]) => void; onGoCollect: () => void; onClose: () => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [query, setQuery] = useState('');
  const [age, setAge] = useState<AgeFilter>('all');
  const [sort, setSort] = useState<SortKey>('most');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(() => { try { const v = Number(localStorage.getItem(SIZE_KEY)); return SIZES.includes(v) ? v : 10; } catch { return 10; } });
  const listRef = useRef<HTMLDivElement>(null);

  const q = query.trim().toLowerCase();
  const found = useMemo(() => people.filter(p => p.name.toLowerCase().includes(q)), [people, q]);
  const shown = useMemo(() => found.filter(AGE.find(a => a[0] === age)![2]).sort(SORTS[sort][1]), [found, age, sort]);
  const filtering = q !== '' || age !== 'all';
  const total = shown.reduce((s, p) => s + p.total, 0);
  const pageCount = Math.max(1, Math.ceil(shown.length / pageSize));
  const curPage = Math.min(page, pageCount); // กดชำระจนรายการหน้าสุดท้ายหมด → ถอยมาหน้าก่อนเอง
  const offset = (curPage - 1) * pageSize;
  const paged = shown.slice(offset, offset + pageSize);
  useEffect(() => { setPage(1); }, [q, age, sort, pageSize]);
  useEffect(() => { setOpen(null); listRef.current?.scrollTo({ top: 0 }); }, [curPage, q, age, sort, pageSize]);
  const changeSize = (n: number) => { setPageSize(n); try { localStorage.setItem(SIZE_KEY, String(n)); } catch { /* storage blocked */ } };

  const copy = async () => {
    const text = shown.length === 0 ? 'ไม่มียอดค้างชำระ'
      : `ยอดค้างชำระ\n${shown.map((p, i) => {
        const parts = [p.court > 0 && `สนาม ${fmt(p.court)}`, p.shuttle > 0 && `ลูก ${fmt(p.shuttle)}`, p.snack > 0 && `น้ำ/ขนม ${fmt(p.snack)}`].filter(Boolean).join(' ');
        return `${i + 1}. ${p.name} ${fmt(p.total)}${p.days > 1 ? ` (ค้าง ${p.days} ครั้ง)` : ''}${parts ? ` [${parts}]` : ''}`;
      }).join('\n')}\nรวม ${fmt(total)}`;
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { window.prompt('คัดลอกข้อความนี้', text); }
  };

  return (
    <div className="fixed inset-0 z-[550] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3" onClick={onClose}>
      <div className="bg-white rounded-3xl w-full max-w-2xl max-h-full flex flex-col shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="relative shrink-0 px-6 py-4 sm:py-5 text-white" style={{ background: 'linear-gradient(90deg, var(--color-primary), color-mix(in srgb, var(--color-primary) 70%, #000))' }}>
          <h2 className="font-headline font-black text-2xl">ค้างชำระ</h2>
          <p className="text-xs text-white/70">คนที่มียอดค้างและยังไม่ได้กดชำระเงิน</p>
          <button onClick={onClose} aria-label="ปิด" className="absolute right-4 top-4 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"><X size={18} /></button>
        </div>
        <div ref={listRef} className="p-4 sm:p-6 space-y-4 flex-1 min-h-0 overflow-y-auto">
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-2xl bg-red-50 p-3"><p className="text-[11px] font-bold text-red-400">{filtering ? 'ยอดค้างตามที่กรอง' : 'ยอดค้างรวม'}</p><p className="font-headline font-black text-2xl text-red-600">{fmt(total)}</p></div>
            <div className="rounded-2xl bg-background p-3"><p className="text-[11px] font-bold text-on-surface/40">คนค้างชำระ</p><p className="font-headline font-black text-2xl text-primary">{shown.length} คน{filtering && <span className="text-sm text-on-surface/50"> / {people.length}</span>}</p></div>
          </div>
          {people.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <label className="relative flex-1">
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface/40" />
                  <input value={query} onChange={e => setQuery(e.target.value)} placeholder="ค้นหาชื่อ" aria-label="ค้นหาชื่อคนค้างชำระ"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-background text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </label>
                <select value={sort} onChange={e => setSort(e.target.value as SortKey)} aria-label="เรียงลำดับ" className="px-3 py-2.5 rounded-xl bg-background text-sm font-bold">
                  {(Object.keys(SORTS) as SortKey[]).map(k => <option key={k} value={k}>{SORTS[k][0]}</option>)}
                </select>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" role="group" aria-label="กรองตามระยะเวลาที่ค้าง">
                {AGE.map(([k, label, test]) => (
                  <button key={k} onClick={() => setAge(k)} aria-pressed={age === k}
                    className={`shrink-0 px-3 py-2 rounded-xl text-xs font-black whitespace-nowrap ${age === k ? 'bg-primary text-white' : 'bg-background text-on-surface/70 hover:bg-on-surface/10'}`}>
                    {label} {found.filter(test).length}
                  </button>
                ))}
              </div>
            </div>
          )}
          {shown.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button onClick={copy} className="flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-black bg-primary/10 text-primary hover:bg-primary/15"><Copy size={13} /> {copied ? 'คัดลอกแล้ว' : filtering ? `คัดลอก ${shown.length} คนที่กรอง` : 'คัดลอกยอดค้าง'}</button>
              {people.some(p => p.items.some(i => i.today)) && !readOnly && (
                <button onClick={() => { onClose(); onGoCollect(); }} className="px-3 py-2 rounded-full text-xs font-black bg-primary text-white">ไปเก็บเงินที่หน้าหลัก</button>
              )}
            </div>
          )}
          {people.length === 0 && <p className="text-center text-sm text-on-surface/40 font-semibold py-8">ไม่มียอดค้างชำระ</p>}
          {people.length > 0 && shown.length === 0 && (
            <div className="text-center py-8 space-y-2">
              <p className="text-sm text-on-surface/60 font-semibold">ไม่พบคนค้างชำระตามที่กรอง</p>
              <button onClick={() => { setQuery(''); setAge('all'); }} className="px-4 py-2 rounded-xl bg-primary/10 text-primary text-xs font-black">ล้างตัวกรอง</button>
            </div>
          )}
          <div className="space-y-2">
            {paged.map(p => {
              const isOpen = open === p.name;
              return (
                <div key={p.name} className="rounded-2xl border-2 border-primary/10 overflow-hidden">
                  <button onClick={() => setOpen(isOpen ? null : p.name)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-background">
                    <span className="flex-1 min-w-0">
                      <span className="block truncate font-black text-on-surface">{p.name}</span>
                      <span className="block text-[11px] font-semibold text-red-400">
                        {p.days > 1 ? `ค้าง ${p.days} ครั้ง · ตั้งแต่ ${dayTxt(p.since)} (${ageDays(p)} วัน)` : p.items[0]?.today ? 'วันนี้' : `วันที่ ${dayTxt(p.since)}`}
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
                            <button onClick={() => { if (confirm(`ยืนยันว่า ${p.name} ชำระยอดวันที่ ${dayTxt(i.date)} (${fmt(i.amount)}) แล้ว?\nยอดนี้นับอยู่ในวันที่ตีแล้ว จึงไม่รวมในยอดของวันนี้`)) onSettle([i.key]); }}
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
          <p className="text-[11px] text-on-surface/40 font-semibold">ยอดของวันนี้ ให้กดชำระที่หน้าหลักตามปกติ รายการวันก่อนหน้าที่เก็บเงินได้แล้ว กด "ชำระแล้ว" ยอดนี้นับอยู่ในวันที่ตีแล้ว จึงไม่รวมในยอดของวันนี้</p>
        </div>
        {shown.length > SIZES[0] && (
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 sm:px-6 py-3 border-t border-on-surface/10 bg-white">
            <label className="flex items-center gap-2 text-xs font-bold text-on-surface/60">
              {offset + 1}–{Math.min(offset + pageSize, shown.length)} จาก {shown.length} คน
              <select value={pageSize} onChange={e => changeSize(Number(e.target.value))} aria-label="จำนวนคนต่อหน้า" className="hidden sm:block px-2 py-2 rounded-lg bg-background font-bold">
                {SIZES.map(n => <option key={n} value={n}>{n}/หน้า</option>)}
              </select>
            </label>
            <div className="flex items-center gap-1.5">
              <button onClick={() => setPage(curPage - 1)} disabled={curPage === 1} aria-label="หน้าก่อนหน้า" className="w-10 h-10 rounded-xl bg-background flex items-center justify-center disabled:opacity-30"><ChevronLeft size={18} /></button>
              <span className="px-1 text-sm font-black whitespace-nowrap">หน้า {curPage}/{pageCount}</span>
              <button onClick={() => setPage(curPage + 1)} disabled={curPage === pageCount} aria-label="หน้าถัดไป" className="w-10 h-10 rounded-xl bg-background flex items-center justify-center disabled:opacity-30"><ChevronRight size={18} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
