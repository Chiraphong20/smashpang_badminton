import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { cn } from '../lib/utils';

export interface Command { id: string; label: string; group: string; hint?: string; keywords?: string; run: () => void }

// ปุ่มลัด Ctrl+K / ⌘K — พิมพ์ค้นหาคำสั่ง (ไปหน้าต่างๆ, เปิดค้างชำระ, Hall of Fame, เปลี่ยนธีม ฯลฯ) แล้วกด Enter
export function CommandPalette({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return commands;
    return commands.filter(c => `${c.label} ${c.group} ${c.keywords || ''}`.toLowerCase().includes(t));
  }, [q, commands]);

  useEffect(() => { setIdx(0); }, [q]);
  useEffect(() => { listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' }); }, [idx]);

  const run = (c?: Command) => { if (!c) return; onClose(); c.run(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx(i => Math.min(i + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); run(results[idx]); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  return (
    <div className="fixed inset-0 z-[700] bg-black/50 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-3" onClick={onClose}>
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()} role="dialog" aria-label="ค้นหาคำสั่ง">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-primary/10">
          <Search size={18} className="text-primary/50 shrink-0" />
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKey} placeholder="พิมพ์คำสั่ง เช่น ค้างชำระ, สถิติ, ธีม…"
            className="flex-1 bg-transparent font-bold text-on-surface placeholder:text-on-surface/30 focus:outline-none" />
          <kbd className="hidden sm:block text-[10px] font-black text-on-surface/40 border border-on-surface/15 rounded px-1.5 py-0.5">Esc</kbd>
        </div>
        <div ref={listRef} className="max-h-[50vh] overflow-y-auto p-2">
          {results.length === 0 && <p className="text-center text-sm text-on-surface/40 font-semibold py-8">ไม่พบคำสั่ง</p>}
          {results.map((c, i) => (
            <button key={c.id} data-active={i === idx} onMouseEnter={() => setIdx(i)} onClick={() => run(c)}
              className={cn('w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left', i === idx ? 'bg-primary text-white' : 'hover:bg-background')}>
              <span className={cn('text-[10px] font-black uppercase tracking-wider w-16 shrink-0', i === idx ? 'text-white/60' : 'text-on-surface/30')}>{c.group}</span>
              <span className="flex-1 min-w-0 truncate font-bold">{c.label}</span>
              {c.hint && <span className={cn('text-xs shrink-0', i === idx ? 'text-white/70' : 'text-on-surface/40')}>{c.hint}</span>}
            </button>
          ))}
        </div>
        <div className="px-4 py-2 border-t border-primary/5 text-[11px] font-semibold text-on-surface/40 flex gap-4">
          <span>↑↓ เลือก</span><span>Enter ใช้คำสั่ง</span><span>Ctrl+K เปิด/ปิด</span>
        </div>
      </div>
    </div>
  );
}
