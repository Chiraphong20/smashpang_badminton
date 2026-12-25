import React, { useState } from 'react';
import { Ico } from './Ico';
import { X, Check } from 'lucide-react';
import { THEMES, getTheme, setTheme } from '../lib/themes';
import { cn } from '../lib/utils';

// เลือกธีมสี 10 แบบ — บันทึกที่เครื่องนี้ ('ตามโหมดก๊วน' = สีเปลี่ยนตามโหมดของวันนั้นเหมือนเดิม)
export function ThemePicker({ onClose }: { onClose: () => void }) {
  const [cur, setCur] = useState(getTheme());
  const pick = (id: string) => { setTheme(id); setCur(id); };
  return (
    <div className="fixed inset-0 z-[600] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-3xl w-full max-w-md p-6 space-y-4 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="font-headline font-black text-xl text-primary">ธีมสี</h3>
          <button onClick={onClose} aria-label="ปิด" className="w-8 h-8 rounded-full bg-background flex items-center justify-center"><X size={16} /></button>
        </div>
        <button onClick={() => pick('auto')} className={cn('w-full py-3 rounded-2xl font-black text-sm border-2', cur === 'auto' ? 'bg-primary text-white border-primary' : 'border-primary/15 text-primary')}>
          ตามโหมดก๊วน (อัตโนมัติ) {cur === 'auto' && <Ico i={Check} />}
        </button>
        <div className="grid grid-cols-5 gap-3">
          {THEMES.map(t => (
            <button key={t.id} onClick={() => pick(t.id)} title={t.label} aria-label={t.label} className="flex flex-col items-center gap-1.5">
              <span className={cn('w-12 h-12 rounded-full flex items-center justify-center border-4 transition-transform hover:scale-105', cur === t.id ? 'border-on-surface/30 scale-105' : 'border-transparent')}
                style={{ background: `linear-gradient(135deg, ${t.primary} 55%, ${t.container} 55%)` }}>
                {cur === t.id && <Check size={18} className="text-white drop-shadow" />}
              </span>
              <span className="text-[10px] font-bold text-on-surface/60 leading-tight text-center">{t.label}</span>
            </button>
          ))}
        </div>
        <p className="text-xs text-on-surface/40 font-semibold text-center">ธีมที่เลือกใช้เฉพาะเครื่องนี้</p>
      </div>
    </div>
  );
}
