import React, { useState } from 'react';
import { cn } from '../lib/utils';
import { SettingsCard, Switch, settingsInput } from './SettingsUI';
import { DEFAULT_RANK_CONFIG, RANK_LABEL_MAX, clampRankLabel, RANK_PRESETS, RankConfig, nearestActive, normalizeRankConfig, rankLabel } from '../lib/ranks';
import { Member, Rank, RANKS, RANK_COLORS } from '../types';

const same = (a: RankConfig, b: RankConfig) => RANKS.every(r => a.hidden.includes(r) === b.hidden.includes(r) && (a.labels[r] || r) === (b.labels[r] || r));

/** ตั้งค่า > ระดับมือ: เลือกชุดสำเร็จรูป เปิด/ปิด และตั้งชื่อแต่ละระดับ (บันทึกเองทันที) */
export function RankSettings({ config, onChange, members, onMove }: {
  config: RankConfig; onChange: (c: RankConfig) => void; members: Member[]; onMove: (ids: string[], rank: Rank) => void;
}) {
  const [draft, setDraft] = useState<Partial<Record<Rank, string>>>({}); // ข้อความที่กำลังพิมพ์ ยังไม่บันทึก
  const label = (r: Rank) => config.labels[r] || r;
  const clash = (r: Rank, text: string) => RANKS.find(x => x !== r && label(x).toLowerCase() === text.trim().toLowerCase());
  const countOf = (r: Rank) => members.filter(m => m.rank === r).length;
  const activeCount = RANKS.length - config.hidden.length;

  const toggle = (r: Rank, on: boolean) => {
    if (!on && activeCount <= 1) return;
    onChange({ ...config, hidden: on ? config.hidden.filter(x => x !== r) : [...config.hidden, r] });
  };
  const commit = (r: Rank) => {
    const text = draft[r];
    setDraft(d => { const n = { ...d }; delete n[r]; return n; });
    if (text === undefined || clash(r, text || r)) return; // ชื่อซ้ำ = คงชื่อเดิม
    onChange(normalizeRankConfig({ hidden: config.hidden, labels: { ...config.labels, [r]: text } }));
  };

  // สมาชิกที่ยังอยู่ในระดับที่ปิดแล้ว
  const stranded = RANKS.filter(r => config.hidden.includes(r) && countOf(r) > 0);
  const strandedCount = stranded.reduce((s, r) => s + countOf(r), 0);
  const move = () => {
    const plan = stranded.map(r => ({ from: r, to: nearestActive(r), ids: members.filter(m => m.rank === r).map(m => m.id) }));
    if (!confirm(`ย้ายระดับมือสมาชิก ${strandedCount} คน?\n\n${plan.map(p => `${rankLabel(p.from)} → ${rankLabel(p.to)} (${p.ids.length} คน)`).join('\n')}\n\nประวัติเก่าไม่เปลี่ยน แต่ระดับมือปัจจุบันจะย้อนกลับเองไม่ได้`)) return;
    plan.forEach(p => onMove(p.ids, p.to));
  };

  return (
    <>
      <SettingsCard title="ชุดระดับมือ" desc="เลือกชุดที่ใกล้กับก๊วนของคุณ แล้วปรับเพิ่มเองด้านล่างได้">
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">
          {RANK_PRESETS.map(p => {
            const on = same(config, p.config);
            return (
              <button key={p.id} onClick={() => { setDraft({}); onChange(p.config); }} aria-pressed={on}
                className={cn('p-3.5 rounded-xl text-left border-2 transition-colors', on ? 'border-primary bg-primary/5' : 'border-on-surface/10 hover:border-on-surface/25')}>
                <span className={cn('block font-black text-sm', on ? 'text-primary' : 'text-on-surface')}>{p.name}</span>
                <span className="block text-xs font-medium text-on-surface/60 mt-0.5">{p.desc}</span>
              </button>
            );
          })}
        </div>
      </SettingsCard>

      {strandedCount > 0 && (
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm font-semibold text-amber-900">มีสมาชิก {strandedCount} คนอยู่ในระดับที่ปิดแล้ว ({stranded.map(label).join(', ')}) ยังใช้งานได้ตามเดิม หรือย้ายไประดับที่ใกล้ที่สุดได้เลย</p>
          <button onClick={move} className="shrink-0 px-4 py-2.5 rounded-xl bg-amber-700 text-white text-sm font-black">ย้าย {strandedCount} คน</button>
        </div>
      )}

      <SettingsCard title={`ระดับที่ใช้ (${activeCount})`} desc={`เรียงจากมือสูงไปมือต่ำ ลำดับนี้ใช้ตอนจัดคู่อัตโนมัติ แตะชื่อเพื่อเปลี่ยน (ไม่เกิน ${RANK_LABEL_MAX} ตัวอักษร) และปิดระดับที่ไม่ใช้`}
        action={!same(config, DEFAULT_RANK_CONFIG) ? <button onClick={() => { setDraft({}); onChange(DEFAULT_RANK_CONFIG); }} className="shrink-0 text-xs font-black text-primary hover:underline py-2">คืนค่าเริ่มต้น</button> : undefined}>
        <ul className="grid md:grid-cols-2 gap-x-6">
          {RANKS.map(r => {
            const on = !config.hidden.includes(r);
            const text = draft[r] ?? label(r);
            const dup = draft[r] !== undefined && draft[r]!.trim() ? clash(r, draft[r]!) : undefined;
            const n = countOf(r);
            return (
              <li key={r} className="py-2.5 border-b border-on-surface/5">
                <div className="flex items-center gap-3">
                  <span className={cn('w-12 h-10 rounded-xl flex items-center justify-center text-xs font-black shrink-0', RANK_COLORS[r], !on && 'opacity-30')}>{label(r)}</span>
                  <input value={text} disabled={!on} aria-label={`ชื่อระดับ ${r}`} aria-invalid={!!dup}
                    onChange={e => setDraft(d => ({ ...d, [r]: clampRankLabel(e.target.value) }))} onBlur={() => commit(r)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                    className={cn(settingsInput, 'flex-1 min-w-0 px-3 py-2.5 text-sm disabled:opacity-40', dup && 'border-red-500')} />
                  <span className="w-12 text-right text-xs font-bold text-on-surface/55 shrink-0">{n > 0 ? `${n} คน` : ''}</span>
                  <Switch checked={on} onChange={v => toggle(r, v)} label={`ใช้ระดับ ${label(r)}`} disabled={on && activeCount <= 1} />
                </div>
                {dup && <p className="text-xs font-bold text-red-600 mt-1.5">ชื่อซ้ำกับอีกระดับหนึ่ง{config.hidden.includes(dup) ? ' (ที่ปิดอยู่)' : ''} จะไม่ถูกบันทึก</p>}
              </li>
            );
          })}
        </ul>
        <p className="text-xs font-medium text-on-surface/55 leading-relaxed">ชื่อที่ตั้งจะเปลี่ยนทุกหน้าในก๊วนนี้รวมถึงหน้าคิวของผู้เล่น ส่วนประกาศ "หาสมาชิก" ยังใช้ระดับมาตรฐาน เพื่อให้คนนอกค้นหาข้ามก๊วนได้</p>
      </SettingsCard>
    </>
  );
}
