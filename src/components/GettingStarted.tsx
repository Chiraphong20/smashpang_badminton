import React, { useEffect, useState } from 'react';
import { Check, X, ChevronRight, UserPlus, Trophy, Flag, Banknote, CalendarCheck, Sparkles, type LucideIcon } from 'lucide-react';
import { cn } from '../lib/utils';

// เส้นทางมือใหม่สำหรับผู้จัดก๊วน: ไล่ทีละขั้นตั้งแต่ตั้งค่า → ลงชื่อ → จัดคอร์ท → เก็บเงิน → จบวัน
// ขั้นที่ระบบตรวจเองได้ (มีข้อมูลแล้ว) จะติ๊กให้อัตโนมัติ ที่เหลือกด "ทำแล้ว" เอง (จำไว้แยกตามก๊วน)

// ไอคอน + สีประจำแต่ละขั้น (ผูกตาม id ของขั้น)
const STEP_ICON: Record<string, { icon: LucideIcon; tone: string }> = {
  members: { icon: UserPlus, tone: 'bg-sky-100 text-sky-600' },
  arrange: { icon: Trophy, tone: 'bg-amber-100 text-amber-600' },
  finish: { icon: Flag, tone: 'bg-violet-100 text-violet-600' },
  pay: { icon: Banknote, tone: 'bg-emerald-100 text-emerald-600' },
  endday: { icon: CalendarCheck, tone: 'bg-rose-100 text-rose-600' },
};

export interface OnboardStep {
  id: string;
  title: string;
  desc: string;
  cta: string;
  go: () => void;
  /** ระบบตรวจได้เองว่าทำแล้ว (ไม่ใส่ = ต้องกดติ๊กเอง) */
  auto?: boolean;
}

/** ready = ตั้งชื่อก๊วน/เลือกโหมดเสร็จแล้ว (ก่อนหน้านั้นยังไม่แสดงอะไร) */
/** established = ก๊วนที่เคยใช้งานแล้ว (มีสมาชิก/เกม/ประวัติ) — ไม่ต้องสอน ซ่อนทั้งหน้าต่างและปุ่มลอย */
export function GettingStarted({ gid, steps, ready, established }: { gid: string; steps: OnboardStep[]; ready: boolean; established: boolean }) {
  const key = `sp_onboard_${gid}`;
  const seenKey = `${key}_seen`;
  const decidedKey = `${key}_decided`; // ตัดสินครั้งเดียวว่าเป็นก๊วนใหม่หรือก๊วนเก่า
  const hideKey = `${key}_hide`;
  const read = <T,>(k: string, fb: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch { return fb; } };
  const [manual, setManual] = useState<string[]>(() => read<string[]>(key, []));
  const [hidden, setHidden] = useState<boolean>(() => read<boolean>(hideKey, false));
  const [open, setOpen] = useState(false);

  const done = (s: OnboardStep) => !!s.auto || manual.includes(s.id);
  const doneCount = steps.filter(done).length;
  const nextIdx = steps.findIndex(s => !done(s));
  const allDone = doneCount === steps.length;

  // เปิดให้เองครั้งแรกที่เข้าก๊วนนี้ (เฉพาะถ้ายังไม่ครบทุกขั้น)
  useEffect(() => {
    if (!ready) return;
    try {
      if (!localStorage.getItem(decidedKey)) {
        localStorage.setItem(decidedKey, '1');
        if (established) { setHidden(true); localStorage.setItem(hideKey, 'true'); localStorage.setItem(seenKey, '1'); return; }
      }
      if (!localStorage.getItem(seenKey) && !allDone) { localStorage.setItem(seenKey, '1'); setOpen(true); }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const toggle = (id: string) => setManual(prev => {
    const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  });
  const hide = () => { setHidden(true); setOpen(false); try { localStorage.setItem(hideKey, 'true'); } catch { /* ignore */ } };

  const pct = Math.round((doneCount / steps.length) * 100);
  if (!ready) return null;

  return (
    <>
      {!hidden && !open && (
        <button onClick={() => setOpen(true)}
          className="fixed right-4 bottom-24 lg:bottom-6 z-[90] flex items-center gap-2 pl-3 pr-4 py-2.5 rounded-full bg-primary text-white font-black text-sm shadow-xl shadow-primary/30 hover:scale-105 active:scale-95 transition-all">
          <img src="/mascot-blue-racket.webp" alt="" draggable={false} className="w-9 h-auto -my-2 -ml-1 select-none pointer-events-none drop-shadow" />
          เริ่มต้นใช้งาน
          <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-white/20">{doneCount}/{steps.length}</span>
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-on-surface/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="relative bg-white w-full sm:max-w-xl max-h-[92vh] rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl flex flex-col">
            <div className="flex items-center gap-3 p-5 sm:p-6 border-b border-on-surface/5 shrink-0 bg-gradient-to-br from-primary/10 via-white to-white rounded-t-[2rem]">
              <img src="/mascot-racket.webp" alt="" draggable={false} className="w-16 sm:w-20 h-auto shrink-0 select-none pointer-events-none drop-shadow-lg -my-1" />
              <div className="flex-1 min-w-0">
                <h2 className="font-headline font-black text-xl leading-tight">เส้นทางผู้จัดก๊วนมือใหม่</h2>
                <p className="text-xs font-semibold text-on-surface/55 mt-0.5">
                  {allDone ? 'เก่งมาก! ครบทุกขั้นแล้ว' : nextIdx === 0 && doneCount === 0 ? 'สวัสดี! เดี๋ยวพาทำทีละขั้น ไม่ยากเลย' : `ไปต่อกัน! เหลืออีก ${steps.length - doneCount} ขั้น`}
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex-1 h-2.5 rounded-full bg-on-surface/10 overflow-hidden"><div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} /></div>
                  <span className="text-[11px] font-black text-primary">{doneCount}/{steps.length}</span>
                </div>
              </div>
              <button onClick={() => setOpen(false)} aria-label="ปิด" className="p-2 rounded-full hover:bg-background"><X size={20} /></button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 min-h-0">
              {allDone && <p className="rounded-2xl bg-emerald-50 text-emerald-700 text-sm font-black px-4 py-3 flex items-center gap-2"><Sparkles size={18} /> ครบทุกขั้นแล้ว — พร้อมจัดก๊วนเต็มรูปแบบ!</p>}
              {steps.map((s, i) => {
                const d = done(s);
                const isNext = i === nextIdx;
                const ic = STEP_ICON[s.id];
                return (
                  <div key={s.id} className={cn('relative rounded-2xl border-2 p-4 flex gap-3 transition-colors',
                    d ? 'border-emerald-200 bg-emerald-50/50' : isNext ? 'border-primary bg-primary/5' : 'border-on-surface/10 bg-white')}>
                    <button onClick={() => !s.auto && toggle(s.id)} disabled={!!s.auto}
                      title={s.auto ? 'ระบบติ๊กให้เองเมื่อทำแล้ว' : d ? 'ยกเลิกติ๊ก' : 'ทำแล้ว'}
                      className={cn('w-8 h-8 rounded-full flex items-center justify-center shrink-0 font-black text-sm border-2 transition-colors',
                        d ? 'bg-emerald-500 border-emerald-500 text-white' : isNext ? 'border-primary text-primary bg-white' : 'border-on-surface/20 text-on-surface/40 bg-white')}>
                      {d ? <Check size={16} /> : i + 1}
                    </button>
                    {ic && (
                      <div className={cn('w-11 h-11 rounded-2xl flex items-center justify-center shrink-0', d ? 'bg-emerald-100 text-emerald-600' : ic.tone)}>
                        <ic.icon size={22} />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className={cn('font-black text-[15px]', d && 'text-on-surface/60')}>{s.title}</p>
                      <p className="text-xs font-semibold text-on-surface/55 leading-relaxed mt-0.5">{s.desc}</p>
                      <button onClick={() => { setOpen(false); s.go(); }}
                        className={cn('mt-2 inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-black transition active:scale-95',
                          isNext && !d ? 'bg-primary text-white shadow-md shadow-primary/20' : 'bg-background text-on-surface/70 hover:bg-on-surface/10')}>
                        {s.cta} <ChevronRight size={14} />
                      </button>
                      {!d && !s.auto && (
                        <button onClick={() => toggle(s.id)} className="mt-2 ml-2 px-3 py-2 rounded-xl text-xs font-bold text-on-surface/40 hover:text-on-surface/70 hover:bg-on-surface/5">ข้ามขั้นนี้</button>
                      )}
                    </div>
                    {isNext && !d && <span className="absolute -top-2.5 right-3 px-2.5 py-0.5 rounded-full bg-primary text-white text-[10px] font-black shadow">ทำขั้นนี้ต่อ 👇</span>}
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 p-4 sm:p-5 border-t border-on-surface/5 shrink-0">
              <button onClick={hide} className="text-xs font-bold text-on-surface/40 hover:text-on-surface/70 underline underline-offset-2">ข้ามและไม่แสดงอีก</button>
              <button onClick={() => setOpen(false)} className="px-5 py-2.5 rounded-xl bg-background font-black text-sm hover:bg-on-surface/10">ข้ามไปก่อน</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
