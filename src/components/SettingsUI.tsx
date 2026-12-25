import React from 'react';
import { cn } from '../lib/utils';

// ชิ้นส่วนกลางของหน้าตั้งค่า — ทุกการ์ดใช้หัวเรื่อง ระยะห่าง และช่องกรอกแบบเดียวกัน

export const settingsInput = 'w-full px-4 py-3 bg-background rounded-xl font-bold text-on-surface border border-on-surface/10 focus:outline-none focus:ring-2 focus:ring-primary/25';

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={cn('relative w-12 h-7 rounded-full shrink-0 transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/25 disabled:opacity-40',
        checked ? 'bg-primary' : 'bg-on-surface/20')}>
      <span className={cn('absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
    </button>
  );
}

/** แถวตั้งค่า: คำอธิบายซ้าย ตัวควบคุมขวา */
export function SettingRow({ title, desc, children }: { title: React.ReactNode; desc?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="font-bold text-sm text-on-surface">{title}</p>
        {desc && <p className="text-xs font-medium text-on-surface/55 mt-0.5 leading-relaxed">{desc}</p>}
      </div>
      {children}
    </div>
  );
}

export function SwitchRow({ title, desc, checked, onChange, disabled }: { title: string; desc?: React.ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <SettingRow title={title} desc={desc}><Switch checked={checked} onChange={onChange} label={title} disabled={disabled} /></SettingRow>;
}

export function Field({ label, hint, className, children }: { label: string; hint?: React.ReactNode; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn('block space-y-1.5', className)}>
      <span className="block text-xs font-bold text-on-surface/65">{label}</span>
      {children}
      {hint && <span className="block text-xs font-medium text-on-surface/50">{hint}</span>}
    </label>
  );
}

export function SettingsCard({ title, desc, action, children }: { title: string; desc?: React.ReactNode; action?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl p-5 sm:p-6 shadow-sm border border-on-surface/5 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h4 className="font-headline font-black text-lg text-on-surface leading-tight">{title}</h4>
          {desc && <p className="text-xs font-medium text-on-surface/55 mt-1 leading-relaxed">{desc}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
