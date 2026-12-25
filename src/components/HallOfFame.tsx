import React, { useMemo } from 'react';
import { Ico } from './Ico';
import { CalendarDays, Flame, Target, Trophy, Wallet, X } from 'lucide-react';
import { ShuttleIcon } from './ShuttleIcon';
import { GameRecord, PaymentRecord, SessionRecord } from '../types';

interface Stat { name: string; games: number; wins: number; decided: number; sessions: Set<string>; spent: number; streak: number; best: number }

const MEDAL = ['bg-amber-400 text-amber-950', 'bg-slate-300 text-slate-800', 'bg-orange-300 text-orange-950'];

// หอเกียรติยศ — รวมสถิติทุกวันที่เคยจัด (ประวัติทุกครั้ง + วันนี้) จัดอันดับ Top 3 ในแต่ละด้าน
export function HallOfFame({ gameHistory, sessionHistory, paymentHistory, onClose }: {
  gameHistory: GameRecord[]; sessionHistory: SessionRecord[]; paymentHistory: PaymentRecord[]; onClose: () => void;
}) {
  const board = useMemo(() => {
    const stats = new Map<string, Stat>();
    const get = (name: string) => {
      const k = name.trim().toLowerCase();
      let s = stats.get(k);
      if (!s) { s = { name: name.trim(), games: 0, wins: 0, decided: 0, sessions: new Set(), spent: 0, streak: 0, best: 0 }; stats.set(k, s); }
      return s;
    };
    const seen = new Set<string>();
    const games: Array<{ g: GameRecord; sid: string }> = [];
    sessionHistory.forEach(sess => (sess.gameHistory || []).forEach(g => { if (!seen.has(g.id)) { seen.add(g.id); games.push({ g, sid: sess.id }); } }));
    gameHistory.forEach(g => { if (!seen.has(g.id)) { seen.add(g.id); games.push({ g, sid: 'today' }); } });
    games.sort((a, b) => a.g.playedAt - b.g.playedAt);

    for (const { g, sid } of games) {
      const a = g.scoreA, b = g.scoreB;
      const hasResult = typeof a === 'number' && typeof b === 'number' && a !== b;
      const aWon = hasResult && a! > b!;
      g.players.forEach((p, i) => {
        const s = get(p.name);
        s.games++; s.sessions.add(sid);
        if (hasResult) {
          s.decided++;
          const won = i < 2 ? aWon : !aWon;
          if (won) { s.wins++; s.streak++; s.best = Math.max(s.best, s.streak); } else s.streak = 0;
        }
      });
    }
    const pay = new Set<string>();
    const allPay = [...sessionHistory.flatMap(s => s.paymentHistory || []), ...paymentHistory];
    for (const p of allPay) {
      if (p.settledLater || pay.has(p.id)) continue; pay.add(p.id);
      get(p.memberName).spent += p.amount;
    }
    const list = [...stats.values()];
    const top = (rows: Stat[], val: (s: Stat) => number, min = 1) =>
      rows.filter(s => val(s) >= min).sort((x, y) => val(y) - val(x)).slice(0, 3);
    return {
      total: list.length,
      cats: [
        { icon: ShuttleIcon, title: 'นักตีตัวยง', sub: 'เล่นเกมมากที่สุด', rows: top(list, s => s.games), fmt: (s: Stat) => `${s.games} เกม` },
        { icon: Trophy, title: 'ราชาชนะ', sub: 'ชนะมากที่สุด', rows: top(list, s => s.wins), fmt: (s: Stat) => `ชนะ ${s.wins} เกม` },
        { icon: Target, title: 'วินเรตสูงสุด', sub: 'อัตราชนะ (ตั้งแต่ 10 เกมที่มีผลขึ้นไป)', rows: list.filter(s => s.decided >= 10).sort((x, y) => y.wins / y.decided - x.wins / x.decided).slice(0, 3), fmt: (s: Stat) => `${Math.round((s.wins / s.decided) * 100)}% (${s.wins}/${s.decided})` },
        { icon: Flame, title: 'ชนะติดต่อกัน', sub: 'สตรีคชนะยาวที่สุด', rows: top(list, s => s.best, 2), fmt: (s: Stat) => `${s.best} เกมติด` },
        { icon: CalendarDays, title: 'ขาประจำ', sub: 'มาตีบ่อยที่สุด (จำนวนวัน)', rows: top(list, s => s.sessions.size), fmt: (s: Stat) => `${s.sessions.size} วัน` },
        { icon: Wallet, title: 'สปอนเซอร์ก๊วน', sub: 'จ่ายค่าตีสะสมมากที่สุด', rows: top(list, s => s.spent), fmt: (s: Stat) => `฿${Math.round(s.spent).toLocaleString()}` },
      ],
    };
  }, [gameHistory, sessionHistory, paymentHistory]);

  return (
    <div className="fixed inset-0 z-[550] bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 overflow-y-auto" onClick={onClose}>
      <div className="bg-white rounded-3xl w-full max-w-3xl my-auto shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="relative px-6 py-5 text-white" style={{ background: 'linear-gradient(90deg, var(--color-primary), color-mix(in srgb, var(--color-primary) 70%, #000))' }}>
          <h2 className="font-headline font-black text-2xl">Hall of Fame</h2>
          <p className="text-xs text-white/70">หอเกียรติยศของก๊วน · รวมทุกวันที่เคยจัด · {board.total} คน</p>
          <button onClick={onClose} aria-label="ปิด" className="absolute right-4 top-4 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"><X size={18} /></button>
        </div>
        {board.total === 0 ? (
          <p className="p-10 text-center text-on-surface/40 font-bold">ยังไม่มีข้อมูล — เล่นสักเกมแล้วกลับมาดูอันดับได้เลย</p>
        ) : (
          <div className="p-4 sm:p-6 grid sm:grid-cols-2 gap-4">
            {board.cats.map(c => (
              <div key={c.title} className="rounded-2xl border-2 border-primary/10 p-4 space-y-2">
                <div>
                  <p className="font-headline font-black text-lg text-primary"><Ico i={c.icon} /> {c.title}</p>
                  <p className="text-[11px] text-on-surface/40 font-semibold">{c.sub}</p>
                </div>
                {c.rows.length === 0 ? <p className="text-sm text-on-surface/30 font-semibold py-2">ยังไม่มีอันดับ</p> : (
                  <ol className="space-y-1.5">
                    {c.rows.map((s, i) => (
                      <li key={s.name} className="flex items-center gap-2 bg-background rounded-xl px-3 py-2">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${MEDAL[i]}`}>{i + 1}</span>
                        <span className="flex-1 min-w-0 truncate font-black text-on-surface">{s.name}</span>
                        <span className="text-sm font-black text-primary shrink-0">{c.fmt(s)}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
