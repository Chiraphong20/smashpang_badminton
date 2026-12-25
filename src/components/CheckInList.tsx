import React, { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { Member, PlayerProfile } from '../types';
import { cn } from '../lib/utils';
import { PlayerBadge } from './Avatar';

type Show = 'all' | 'out' | 'in';
export const isCheckedIn = (m: Member) => m.status !== 'resting' || m.gamesPlayed > 0;

// เช็คอินเร็ว: แตะทั้งแถวเพื่อเอาคนเข้า แตะอีกครั้งเพื่อยกเลิก (ถ้ายังไม่ได้ตี) · เรียงตามชื่อ แถวไม่ขยับหลังกด
export function CheckInList({ members, profiles, query, onCheckIn, onCheckOut }: {
  members: Member[]; profiles: Record<string, PlayerProfile>; query: string;
  onCheckIn: (id: string) => void; onCheckOut: (id: string) => void;
}) {
  const [show, setShow] = useState<Show>('all');
  const came = members.filter(isCheckedIn).length;
  const q = query.trim().toLowerCase();
  const list = members
    .filter(m => (!q || m.name.toLowerCase().includes(q) || (profiles[m.id]?.nickname || '').toLowerCase().includes(q)))
    .filter(m => show === 'all' || isCheckedIn(m) === (show === 'in'))
    .sort((a, b) => a.name.localeCompare(b.name, 'th'));
  const chips: [Show, string][] = [['all', `ทั้งหมด ${members.length}`], ['out', `ยังไม่มา ${members.length - came}`], ['in', `มาแล้ว ${came}`]];

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {chips.map(([id, label]) => (
          <button key={id} onClick={() => setShow(id)} aria-pressed={show === id}
            className={cn('px-4 py-2.5 rounded-xl text-sm font-bold whitespace-nowrap transition-colors', show === id ? 'bg-primary text-white' : 'bg-white text-on-surface/65 hover:bg-primary/10')}>{label}</button>
        ))}
      </div>
      {list.length === 0 && !q && <p className="text-center py-12 font-bold text-on-surface/40">{show === 'out' ? 'มากันครบทุกคนแล้ว' : 'ยังไม่มีใครเช็คอิน'}</p>}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2">
        {list.map(m => {
          const inn = isCheckedIn(m);
          const again = m.status === 'resting' || m.status === 'paid'; // กดแล้วเข้าคิวได้
          const undo = m.status === 'waiting' && m.gamesPlayed === 0 && m.balance === 0;
          const note = m.status === 'playing' ? 'กำลังตี' : m.status === 'paid' ? 'จ่ายแล้ว แตะเพื่อเข้าคิวอีกครั้ง'
            : m.status === 'resting' ? (m.gamesPlayed > 0 ? `พักอยู่ · ${m.gamesPlayed} เกม` : 'แตะเพื่อเช็คอิน')
            : m.gamesPlayed > 0 ? `รอคิว · ${m.gamesPlayed} เกม` : 'รอคิว';
          return (
            <button key={m.id} onClick={() => again ? onCheckIn(m.id) : undo ? onCheckOut(m.id) : undefined} aria-pressed={!again} disabled={!again && !undo}
              className={cn('min-h-16 flex items-center gap-3 px-3 py-2.5 rounded-2xl border-2 text-left transition-colors active:scale-[0.99] disabled:active:scale-100',
                again ? 'bg-white border-transparent hover:border-primary/40' : 'bg-emerald-50 border-emerald-300')}>
              <PlayerBadge rank={m.rank} name={m.name} profile={profiles[m.id]} className="w-11 h-11 rounded-xl text-sm shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block font-bold text-on-surface truncate">{m.name}</span>
                <span className={cn('block text-xs font-medium', inn ? 'text-emerald-700' : 'text-on-surface/50')}>{note}</span>
              </span>
              <span className={cn('w-10 h-10 rounded-full flex items-center justify-center shrink-0', again ? 'bg-primary text-white' : 'bg-emerald-600 text-white')}>
                {again ? <Plus size={20} strokeWidth={3} /> : <Check size={20} strokeWidth={3} />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
