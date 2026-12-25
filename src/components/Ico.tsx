import React from 'react';
import { Divide, Shuffle, Ticket } from 'lucide-react';
import { ShuttleIcon } from './ShuttleIcon';
import type { SessionMode } from '../types';
import { cn } from '../lib/utils';

type IconType = React.ComponentType<{ size?: number | string; className?: string; strokeWidth?: number; style?: React.CSSProperties }>;

// ไอคอนแทรกในบรรทัดข้อความ — ขนาดและสีตามตัวอักษรรอบข้าง
export function Ico({ i: I, className }: { i: IconType; className?: string }) {
  return <I size="1.15em" strokeWidth={2.4} className={cn('inline-block shrink-0 align-[-0.2em]', className)} />;
}

const MODE_ICONS: Record<SessionMode, IconType> = { perGame: ShuttleIcon, buffet: Ticket, split: Divide, fun: Shuffle };

// ไอคอนประจำโหมดก๊วน
export function ModeIcon({ mode, className }: { mode: SessionMode; className?: string }) {
  return <Ico i={MODE_ICONS[mode]} className={className} />;
}
