import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { X } from 'lucide-react';
import { userApi } from '../lib/api';

export interface GroupActivity {
  lastSeenAt: number | null; lastChangeAt: number | null; lastUsedAt: number | null; lastSessionAt: number | null;
  sessions30d: number; sessionsTotal: number; games30d: number; memberCount: number;
}

export type ActivityLevel = 'online' | 'active' | 'quiet' | 'idle' | 'never';
const DAY = 864e5;

export const ACTIVITY: Record<ActivityLevel, { label: string; hint: string; dot: string; chip: string }> = {
  online: { label: 'ออนไลน์', hint: 'เปิดแอปอยู่ตอนนี้', dot: 'bg-emerald-500 animate-pulse', chip: 'bg-emerald-100 text-emerald-700' },
  active: { label: 'ใช้งานอยู่', hint: 'ใช้ภายใน 7 วัน', dot: 'bg-sky-500', chip: 'bg-sky-100 text-sky-700' },
  quiet: { label: 'เริ่มเงียบ', hint: 'ไม่ได้ใช้ 7–30 วัน', dot: 'bg-amber-500', chip: 'bg-amber-100 text-amber-700' },
  idle: { label: 'หยุดใช้', hint: 'ไม่ได้ใช้เกิน 30 วัน', dot: 'bg-red-500', chip: 'bg-red-100 text-red-600' },
  never: { label: 'ยังไม่เคยใช้', hint: 'สร้างก๊วนไว้แต่ยังไม่เคยเปิดใช้', dot: 'bg-on-surface/25', chip: 'bg-on-surface/10 text-on-surface/60' },
};

export function activityLevel(a: GroupActivity): ActivityLevel {
  const now = Date.now();
  if (a.lastSeenAt && now - a.lastSeenAt < 150_000) return 'online'; // แอปส่งสัญญาณทุก 1 นาที
  if (!a.lastUsedAt) return 'never';
  const d = now - a.lastUsedAt;
  return d <= 7 * DAY ? 'active' : d <= 30 * DAY ? 'quiet' : 'idle';
}

export function ago(t: number | null): string {
  if (!t) return '—';
  const min = Math.floor((Date.now() - t) / 60000);
  if (min < 1) return 'เมื่อสักครู่';
  if (min < 60) return `${min} นาทีที่แล้ว`;
  if (min < 1440) return `${Math.floor(min / 60)} ชม.ที่แล้ว`;
  const d = Math.floor(min / 1440);
  return d < 60 ? `${d} วันที่แล้ว` : format(t, 'dd/MM/yyyy');
}

export function ActivityBadge({ level }: { level: ActivityLevel }) {
  const v = ACTIVITY[level];
  return (
    <span title={v.hint} className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${v.chip}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${v.dot}`} />{v.label}
    </span>
  );
}

interface Detail { now: { waiting: number; playing: number; games: number }; sessions: { id: string; date: number; games: number; players: number }[] }

export function GroupActivityModal({ group, onClose }: { group: { id: string; name: string; activity: GroupActivity }; onClose: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    userApi<Detail>(`/admin/groups/${group.id}/activity`).then(r => (r.ok ? setD(r.data) : setFailed(true))).catch(() => setFailed(true));
  }, [group.id]);
  const a = group.activity;
  const stat = (label: string, value: React.ReactNode) => (
    <div className="bg-background rounded-2xl p-3"><p className="text-[11px] font-bold text-on-surface/50">{label}</p><p className="font-black text-sm">{value}</p></div>
  );
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50" onClick={onClose}>
      <div className="bg-white rounded-3xl p-5 sm:p-6 w-full max-w-md max-h-[90vh] overflow-y-auto space-y-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h3 className="font-headline font-black text-lg break-words">{group.name}</h3>
            <ActivityBadge level={activityLevel(a)} />
          </div>
          <button aria-label="ปิด" onClick={onClose} className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center hover:bg-background"><X className="w-5 h-5" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {stat('เปิดแอปล่าสุด', ago(a.lastSeenAt))}
          {stat('แก้ข้อมูลล่าสุด', ago(a.lastChangeAt))}
          {stat('จัดก๊วนใน 30 วัน', `${a.sessions30d} ครั้ง · ${a.games30d} เกม`)}
          {stat('จัดก๊วนทั้งหมด', `${a.sessionsTotal} ครั้ง`)}
        </div>
        {failed && <p className="text-sm font-bold text-red-500">โหลดรายละเอียดไม่สำเร็จ ลองเปิดใหม่อีกครั้ง</p>}
        {!d && !failed && <p className="text-sm font-bold text-on-surface/50">กำลังโหลด...</p>}
        {d && (
          <>
            <div>
              <p className="text-xs font-bold text-on-surface/50 mb-1.5">รอบที่เปิดค้างอยู่ (ยังไม่จบวัน)</p>
              <p className="text-sm font-bold">{d.now.playing + d.now.waiting + d.now.games === 0 ? 'ยังไม่มีคนเช็คอิน' : `กำลังเล่น ${d.now.playing} คน · รอ ${d.now.waiting} คน · จบไปแล้ว ${d.now.games} เกม`}</p>
            </div>
            <div>
              <p className="text-xs font-bold text-on-surface/50 mb-1.5">จัดก๊วนครั้งล่าสุด</p>
              {d.sessions.length === 0 ? <p className="text-sm font-bold text-on-surface/40">ยังไม่เคยจบวัน</p> : (
                <ul className="divide-y divide-on-surface/5">
                  {d.sessions.map(s => (
                    <li key={s.id} className="flex justify-between gap-3 py-2 text-sm">
                      <span className="font-bold">{format(s.date, 'dd/MM/yyyy')}</span>
                      <span className="text-on-surface/60 font-semibold">{s.players} คน · {s.games} เกม</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
