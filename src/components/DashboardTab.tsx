import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Users, TrendingUp, Calendar, Search, LogOut, Check, ChevronUp, ChevronDown,
  Trash2, ShoppingCart, UserPlus, Clock, Trophy, FileText, ChevronLeft, Bolt, Banknote, X, Plus, RefreshCw, Monitor, Cloud, Upload, Download, CheckCircle2, History, Gift, BarChart3, ChevronRight, Share2, ImageDown
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { Member, Court, PaymentRecord, GameRecord, Snack, Rank, RANKS, RANK_COLORS, RANK_LEVEL_LABELS, SessionRecord, RANK_WEIGHTS, SessionMode, ModeConfig, MODE_LABELS, MODE_THEME, PlayerProfile } from '../types';
import { format } from 'date-fns';
import { th } from 'date-fns/locale';
import { POSModal } from './POSModal';
import { PlayerBadge } from './Avatar';
import { PromptPayQR } from './PromptPayQR';
import { PromptPayModal } from './PromptPayModal';
import { RankPickerModal } from './RankPickerModal';
import { ShuttleIcon } from './ShuttleIcon';
import { useModalHotkeys } from '../hooks/useModalHotkeys';
import { appHostLabel, copyText, downloadElementPng, formatBillText } from '../lib/share';
import { parsePromptPayId } from '../lib/promptpay';

interface Props {
  groupName?: string;
  /** เพิ่มสมาชิกใหม่ (ใช้เมื่อค้นหาแล้วไม่เจอ) */
  onNewMember?: (name: string, rank: Rank) => boolean | void;
  members: Member[];
  courts: Court[];
  snacks: Snack[];
  paymentHistory: PaymentRecord[];
  gameHistory: GameRecord[];
  onAddSnack: (memberId: string, snacks: Snack[]) => void;
  onUpdateRank: (memberId: string, rank: Rank) => void;
  onRemoveSnack: (memberId: string, snackIndex: number) => void;
  viewingSession: SessionRecord | null;
  onCloseSession: () => void;
  sessionHistory: SessionRecord[];
  onViewSession: (s: SessionRecord) => void;
  onProcessPayment: (memberId: string, amount: number, method?: string, otherMemberIds?: string[]) => void;
  onReOpen: (memberId: string) => void;
  onUpdateSnackPrice: (memberId: string, index: number, price: number) => void;
  onPullSession: (date: string) => Promise<any>;
  onAddCourt: () => void;
  isSidebarCollapsed: boolean;
  onCheckIn: (memberId: string) => void;
  onRemove: (memberId: string) => void;
  onResetDay: () => void;
  onClearBoard: () => void;
  onUpdateGame: (id: string, players: string[], shuttles: number) => void;
  isSyncing: boolean;
  onImportLine: () => void;
  sessionStartDate?: number | null;
  /** กดการ์ด "คอร์ดที่กำลังเล่น" เพื่อไปหน้าจัดคอร์ทของคอร์ทนั้น */
  onOpenCourt?: (courtId: string) => void;
  /** โหมดก๊วนวันนี้ + ราคา — ใช้แสดงแบนเนอร์โหมดและเครื่องคิดหารเท่า */
  mode?: SessionMode;
  modeConfig?: ModeConfig;
  courtFeePerPerson?: number;
  shuttlePrice?: number;
  onChangeConfig?: (patch: Partial<ModeConfig>) => void;
  onApplySplit?: () => void;
  /** เปลี่ยนโหมดจากแบนเนอร์ (ถ้าเลือกโหมดผิด) */
  onSwitchMode?: (m: SessionMode) => void;
  allowedModes?: SessionMode[];
  /** โปรไฟล์ผู้เล่น — มีรูปแล้วแสดงรูปแทนกล่องระดับมือ */
  profiles?: Record<string, PlayerProfile>;
  promptPay?: { id: string; name: string };
  onChangePromptPay?: (v: { id: string; name: string }) => void;
  /** แพ็กเกจเปิดใช้พร้อมเพย์ QR / สินค้า หรือไม่ (ไม่ส่ง = เปิด) */
  promptPayOn?: boolean;
  productsOn?: boolean;
  /** ตั้งราคาจากแถบโหมดได้เลย (โหมดนับเกม) */
  onChangeCourtFee?: (v: number) => void;
  onChangeShuttlePrice?: (v: number) => void;
  /** ผู้ช่วยแก้พร้อมเพย์ไม่ได้ */
  canEditPromptPay?: boolean;
}



// Modal showing a player's checkout details (snacks, games, and payment)
function CheckoutModal({ member, gameHistory, otherMembers, paymentHistory = [], initialOthers = [], onUpdateRank, onRemoveSnack, onUpdateSnackPrice, onPay, onReOpen, isReadOnly, onClose, promptPay }: {
  promptPay?: { id: string; name: string };
  member: Member;
  gameHistory: GameRecord[];
  otherMembers: Member[];
  paymentHistory?: PaymentRecord[];
  initialOthers?: string[];
  onUpdateRank: (memberId: string, rank: Rank) => void;
  onRemoveSnack: (memberId: string, snackIndex: number) => void;
  onUpdateSnackPrice: (memberId: string, index: number, price: number) => void;
  onPay: (amount: number, otherMemberIds: string[]) => void;
  onReOpen: (memberId: string) => void;
  isReadOnly: boolean;
  onClose: () => void;
}) {
  const [selectedOthers, setSelectedOthers] = useState<string[]>(initialOthers);
  // จ่ายให้คนอื่นพร้อมกัน: เลือกคนที่ค้างชำระมารวมในบิลนี้ (A จ่ายให้ B)
  const [picking, setPicking] = useState(false);
  const [pickQ, setPickQ] = useState('');
  const myGames = gameHistory.filter(g => g.players.some(p => p.id === member.id));

  const othersNames = otherMembers.filter(m => selectedOthers.includes(m.id)).map(m => m.name).join(', ');
  const totalBalance = member.balance + otherMembers.filter(m => selectedOthers.includes(m.id)).reduce((a, b) => a + b.balance, 0);

  const [manualAmount, setManualAmount] = useState<number | null>(null);
  const toggleOther = (id: string) => {
    setSelectedOthers(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    setManualAmount(null); // ยอดรับจริงกลับไปใช้ยอดรวมใหม่
  };
  const payable = otherMembers.filter(m => m.id !== member.id && m.status !== 'paid' && m.balance > 0);
  const pickList = payable.filter(m => m.name.toLowerCase().includes(pickQ.trim().toLowerCase()));
  const chosen = otherMembers.filter(m => selectedOthers.includes(m.id));
  const displayAmount = manualAmount !== null ? manualAmount : totalBalance;
  // แจกแจงว่าเงินก้อนนี้ปิดยอดให้ใครเท่าไหร่ (ผู้จ่ายก่อน แล้วตามลำดับที่เลือก)
  const allocation = (() => {
    let left = Math.max(0, displayAmount);
    return [member, ...chosen].map(m => {
      const a = Math.max(0, Math.min(m.balance, left));
      left -= a;
      return { id: m.id, name: m.name, owe: m.balance, amount: a };
    });
  })();
  // บิลที่จ่ายไปแล้ว: ดูว่าใครจ่ายให้ใครจากประวัติรับเงิน
  const paidCovers = (member.status === 'paid' ? paymentHistory.filter(p => p.covers && p.covers.some(c => c.id === member.id)) : [])[0]?.covers;

  const [showQr, setShowQr] = useState(false);
  const [showRankPick, setShowRankPick] = useState(false);
  const [editingSnackIndex, setEditingSnackIndex] = useState<number | null>(null);
  const [tempPrice, setTempPrice] = useState<string>('');

  // ดึง snack history จาก PaymentRecord สำหรับคนที่จ่ายแล้ว (snackHistory จะถูกล้างหลังจ่าย)
  const isPaid = member.status === 'paid';
  const paidSnackHistory = isPaid
    ? paymentHistory
        .filter(p => p.memberId === member.id)
        .flatMap(p => p.details?.snackHistory || [])
    : [];
  // ถ้าคนยังไม่จ่าย ใช้ snackHistory ปกติ ถ้าจ่ายแล้วใช้จาก payment records
  const displaySnackHistory = isPaid ? paidSnackHistory : (member.snackHistory || []);

  useModalHotkeys({
    onClose,
    onSubmit: () => {
      if (!isReadOnly && member.status !== 'paid' && displayAmount >= 0) onPay(displayAmount, selectedOthers);
    },
  });

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="absolute inset-0 bg-on-surface/50 backdrop-blur-sm" />
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
        onClick={e => e.stopPropagation()}
        className="bg-white rounded-[2.5rem] w-full max-w-[min(80vw,1400px)] p-8 shadow-2xl relative z-10 max-h-[92vh] flex flex-col">

        {/* Header */}
        <div className="flex items-center gap-5 mb-6">
          <div className="relative group/rank">
            <div className={cn('w-16 h-16 rounded-[1.5rem] flex items-center justify-center font-black text-xl shrink-0 shadow-lg', RANK_COLORS[member.rank])}>
              {member.rank}
            </div>
            {!isReadOnly && (
              <button type="button" onClick={() => setShowRankPick(true)} aria-label="เปลี่ยนระดับมือ" className="absolute inset-0 rounded-[1.5rem]">
                <span className="absolute -top-1.5 -left-1.5 w-6 h-6 rounded-full bg-white shadow ring-1 ring-on-surface/10 flex items-center justify-center text-xs">✎</span>
              </button>
            )}
            {showRankPick && <RankPickerModal title={`ระดับมือของ ${member.name}`} current={member.rank} onPick={r => { onUpdateRank(member.id, r); setShowRankPick(false); }} onClose={() => setShowRankPick(false)} />}
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="font-headline font-black text-3xl tracking-tight leading-none mb-2">{member.name}</h2>
            <div className="flex items-center gap-2">
              {RANK_LEVEL_LABELS[member.rank] && (
                <>
                  <span className="text-xs font-semibold text-primary px-2 py-0.5 bg-primary/5 rounded-full">{RANK_LEVEL_LABELS[member.rank]}</span>
                  <span className="text-on-surface/20">•</span>
                </>
              )}
              <span className="text-xs font-semibold text-on-surface/45">{member.gamesPlayed} เกมส์</span>
            </div>
          </div>
          <button onClick={onClose} className="p-2.5 rounded-full hover:bg-background shrink-0 text-on-surface/20 hover:text-on-surface transition-colors"><X size={24} /></button>
        </div>

        {/* Cost summary cards */}
        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="bg-primary/5 rounded-[1.5rem] p-4 text-center border border-primary/5">
            <p className="text-xs font-semibold text-primary/50 mb-1">ยอดรวม (ค่ากิจกรรม / ค่าลูก)</p>
            <p className="font-headline font-black text-2xl text-primary">฿{((member.totalCourt ?? member.courtBalance) + (member.totalShuttle ?? member.shuttleBalance)).toFixed(0)}</p>
          </div>
          <div className="bg-tertiary/5 rounded-[1.5rem] p-4 text-center border border-tertiary/5 shadow-inner">
            <p className="text-xs font-semibold text-tertiary/50 mb-1">สินค้า</p>
            <p className="font-headline font-black text-2xl text-tertiary">฿{(member.totalSnack || member.snackBalance || paidSnackHistory.reduce((a,s)=>a+s.price,0)).toFixed(0)}</p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto min-h-0 pr-1 custom-scrollbar">
        <div className="space-y-6">
          {/* Detailed Snack List — แสดงจาก payment record ถ้าจ่ายแล้ว */}
          {displaySnackHistory.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-bold text-xs text-on-surface/40 flex items-center gap-2">
                <ShoppingCart size={13} /> รายละเอียดน้ำ/ขนม
                {isPaid && <span className="text-green-600 normal-case font-semibold text-xs bg-green-500/10 px-2 py-0.5 rounded-full">บันทึกจากการชำระเงิน</span>}
              </h3>
              <div className="bg-background rounded-3xl p-4 space-y-2.5">
                {displaySnackHistory.map((s, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 group/snk">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-2 h-2 rounded-full bg-tertiary/20" />
                      <p className="text-sm font-bold truncate text-on-surface/70">{s.name}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      {editingSnackIndex === idx ? (
                        <input
                          type="number"
                          autoFocus
                          value={tempPrice}
                          onChange={e => setTempPrice(e.target.value)}
                          onBlur={() => {
                            const p = parseFloat(tempPrice);
                            if (!isNaN(p)) onUpdateSnackPrice(member.id, idx, p);
                            setEditingSnackIndex(null);
                          }}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.stopPropagation();
                              const p = parseFloat(tempPrice);
                              if (!isNaN(p)) onUpdateSnackPrice(member.id, idx, p);
                              setEditingSnackIndex(null);
                            }
                          }}
                          className="w-16 px-1.5 py-0.5 bg-white border border-primary/20 rounded text-xs font-black text-on-surface focus:ring-1 focus:ring-primary/20 outline-none"
                        />
                      ) : (
                        <button
                          onClick={() => {
                            if (!isReadOnly && !isPaid) {
                              setEditingSnackIndex(idx);
                              setTempPrice(s.price.toString());
                            }
                          }}
                          className="text-xs font-black text-on-surface/80 hover:text-primary transition-colors decoration-dotted hover:underline"
                        >
                          ฿{s.price}
                        </button>
                      )}
                      {!isReadOnly && !isPaid && (
                        <button
                          onClick={() => onRemoveSnack(member.id, idx)}
                          className="p-1.5 rounded-lg bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all shadow-sm"
                          title="ลบรายการน้ำ"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Detailed Game History with Partners */}
          <div className="space-y-3">
            <h3 className="font-bold text-xs text-on-surface/40 flex items-center gap-2">
              <Trophy size={13} /> รายละเอียดการตี
            </h3>
            {myGames.length === 0 ? (
              <p className="text-center py-6 text-on-surface/20 text-xs font-bold italic">ไม่มีประวัติการตีในรอบนี้</p>
            ) : (
              <div className="space-y-3">
                {myGames.map((g, idx) => {
                  const myIdx = g.players.findIndex(p => p.id === member.id);
                  const four = g.players.length === 4 && myIdx >= 0;
                  const mates = four ? g.players.filter((_, i) => (i < 2) === (myIdx < 2)) : [];
                  const foes = four ? g.players.filter((_, i) => (i < 2) !== (myIdx < 2)) : [];
                  const scored = typeof g.scoreA === 'number' && typeof g.scoreB === 'number';
                  const mine = scored ? (myIdx < 2 ? g.scoreA! : g.scoreB!) : 0;
                  const theirs = scored ? (myIdx < 2 ? g.scoreB! : g.scoreA!) : 0;
                  const res: 'win' | 'lose' | 'draw' | null = !scored ? null : mine > theirs ? 'win' : mine < theirs ? 'lose' : 'draw';
                  const cost = (g.shuttleCostPerPerson + (g.courtFeePerPerson || 0)).toFixed(0);
                  const side = (list: typeof g.players, label: string, ours: boolean, won: boolean, lost: boolean) => (
                    <div className={cn('rounded-2xl p-3 border-2 transition-colors min-w-0',
                      won ? 'bg-emerald-50 border-emerald-400 shadow-sm shadow-emerald-200/60' : ours ? 'bg-blue-50/70 border-blue-100' : 'bg-orange-50/70 border-orange-100',
                      lost && 'opacity-60')}>
                      <p className={cn('text-[11px] font-black mb-2 flex items-center gap-1', won ? 'text-emerald-700' : ours ? 'text-blue-600' : 'text-orange-600')}>
                        {won ? '🏆' : ours ? '🤝' : '⚔️'} {label}{won ? ' · ชนะ' : ''}
                      </p>
                      <div className="space-y-1.5">
                        {list.map(p => (
                          <div key={p.id} className={cn('flex items-center gap-2 rounded-xl px-2 py-1.5 bg-white border', p.id === member.id ? 'border-primary/40 ring-1 ring-primary/20' : 'border-on-surface/5')}>
                            <span className={cn('shrink-0 min-w-[2rem] text-center px-1.5 py-0.5 rounded-md text-[10px] font-black leading-none', RANK_COLORS[p.rank])}>{p.rank}</span>
                            <span className={cn('truncate text-sm', p.id === member.id ? 'font-black text-primary' : 'font-bold text-on-surface/75')}>{p.name}{p.id === member.id ? ' (คุณ)' : ''}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                  return (
                    <div key={g.id} className={cn('rounded-3xl bg-white border-2 overflow-hidden shadow-sm transition-all',
                      res === 'win' ? 'border-emerald-300' : res === 'lose' ? 'border-red-200' : 'border-on-surface/10')}>
                      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-b border-on-surface/5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 shrink-0 rounded-xl bg-primary/10 flex items-center justify-center text-xs font-black text-primary">{myGames.length - idx}</div>
                          <div className="min-w-0">
                            <p className="text-sm font-black text-on-surface/85 truncate">{g.courtName}</p>
                            <p className="text-xs text-on-surface/45 font-semibold">{format(g.playedAt, 'HH:mm น.')}</p>
                          </div>
                        </div>
                        {res && (
                          <span className={cn('shrink-0 px-3 py-1 rounded-full text-xs font-black',
                            res === 'win' ? 'bg-emerald-500 text-white' : res === 'lose' ? 'bg-red-100 text-red-600' : 'bg-slate-200 text-slate-600')}>
                            {res === 'win' ? '🏆 ชนะ' : res === 'lose' ? 'แพ้' : 'เสมอ'}
                          </span>
                        )}
                      </div>
                      <div className="p-3">
                        {four ? (
                          <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-stretch">
                            {side(mates, 'ทีมเรา', true, res === 'win', res === 'lose')}
                            <span className="self-center text-[11px] font-black text-on-surface/30">VS</span>
                            {side(foes, 'ฝั่งตรงข้าม', false, res === 'lose', res === 'win')}
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {g.players.filter(p => p.id !== member.id).map(p => (
                              <span key={p.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-background rounded-lg text-xs font-bold text-on-surface/70">
                                <span className={cn('w-2 h-2 rounded-full shrink-0', RANK_COLORS[p.rank])} />{p.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between px-4 py-2.5 border-t border-on-surface/5 text-xs font-bold">
                        <span className="text-on-surface/45 flex items-center gap-1.5">🏸 ใช้ {g.shuttlesUsed} ลูก</span>
                        <span className="text-primary font-black text-sm">฿{cost}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* จ่ายให้คนอื่นพร้อมกัน (A จ่ายให้ B) */}
        {!isReadOnly && member.status !== 'paid' && (payable.length > 0 || chosen.length > 0) && (
          <div className="mt-4 rounded-3xl border border-primary/15 bg-primary/5 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-black text-primary">👥 จ่ายให้คนอื่นพร้อมกัน</h4>
              <button type="button" onClick={() => { setPicking(v => !v); setPickQ(''); }} aria-label="เลือกคนที่จะจ่ายให้"
                className="px-3 py-1.5 rounded-xl bg-primary text-white text-xs font-black hover:scale-105 active:scale-95 transition-transform">
                {picking ? 'ปิดรายชื่อ' : '+ เลือกคน'}
              </button>
            </div>

            {picking && (
              <div className="rounded-2xl bg-white border border-primary/10 overflow-hidden">
                <div className="p-2 border-b border-on-surface/5">
                  <input autoFocus value={pickQ} onChange={e => setPickQ(e.target.value)} placeholder="ค้นหาชื่อคนที่ค้างชำระ…" aria-label="ค้นหาคนที่จะจ่ายให้"
                    className="w-full px-3 py-2 rounded-xl bg-background text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20" />
                </div>
                <div className="max-h-52 overflow-y-auto divide-y divide-on-surface/5">
                  {pickList.length === 0 && <p className="text-center text-xs font-bold text-on-surface/30 py-5">ไม่พบคนที่ค้างชำระ</p>}
                  {pickList.map(m => {
                    const on = selectedOthers.includes(m.id);
                    return (
                      <button type="button" key={m.id} onClick={() => toggleOther(m.id)} aria-pressed={on}
                        className={cn('w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors', on ? 'bg-primary/10' : 'hover:bg-primary/5')}>
                        <span className={cn('w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0', on ? 'bg-primary border-primary text-white' : 'border-on-surface/20')}>{on && <Check size={13} strokeWidth={4} />}</span>
                        <span className={cn('px-1.5 py-0.5 rounded-md text-[10px] font-black shrink-0', RANK_COLORS[m.rank])}>{m.rank}</span>
                        <span className="flex-1 min-w-0 truncate text-sm font-bold">{m.name}</span>
                        <span className="text-sm font-black text-tertiary shrink-0">฿{m.balance.toFixed(0)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {chosen.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-xs font-black text-on-surface/50 px-1">
                  <span className="text-primary">{member.name}</span> เป็นผู้จ่าย · จ่ายให้ {chosen.length} คน
                </p>
                <div className="flex items-center gap-2 text-sm font-bold bg-white rounded-xl px-3 py-2.5">
                  <span className="flex-1 min-w-0 truncate text-on-surface/80">{member.name} <span className="text-[11px] text-on-surface/40">(ผู้จ่าย · ยอดของตัวเอง)</span></span>
                  <span className="text-primary font-black">฿{allocation[0].amount.toFixed(0)}</span>
                </div>
                {chosen.map((m, i) => (
                  <div key={m.id} className="flex items-center gap-2 text-sm font-bold bg-white rounded-xl px-3 py-2.5">
                    <span className="flex-1 min-w-0 truncate text-on-surface/80">
                      <span className="text-on-surface/40">{member.name} จ่ายให้</span> {m.name}
                    </span>
                    <span className="text-primary font-black">฿{(allocation[i + 1]?.amount ?? 0).toFixed(0)}</span>
                    {(allocation[i + 1]?.amount ?? 0) < m.balance && <span className="text-[11px] text-tertiary">ค้าง ฿{(m.balance - (allocation[i + 1]?.amount ?? 0)).toFixed(0)}</span>}
                    <button type="button" onClick={() => toggleOther(m.id)} aria-label={`เอา ${m.name} ออก`} className="text-on-surface/30 hover:text-error"><X size={15} /></button>
                  </div>
                ))}
                <div className="flex items-center justify-between px-3 pt-1 text-sm font-black text-primary">
                  <span>รวมจ่ายพร้อมกัน {chosen.length + 1} คน</span>
                  <span>฿{displayAmount.toFixed(0)}</span>
                </div>
              </div>
            ) : (
              !picking && <p className="text-xs font-semibold text-on-surface/45">ต้องการจ่ายให้เพื่อน/คนในกลุ่มด้วย? กด “+ เลือกคน” แล้วรับเงินครั้งเดียวปิดยอดให้ทุกคน</p>
            )}
          </div>
        )}

        {/* หลังจ่ายแล้ว: ใครจ่ายให้ใคร เท่าไหร่ */}
        {member.status === 'paid' && paidCovers && paidCovers.length > 1 && (
          <div className="mt-4 rounded-3xl border border-green-500/20 bg-green-500/5 p-4 space-y-1.5">
            <h4 className="text-sm font-black text-green-600">👥 จ่ายรวมกัน {paidCovers.length} คน · ฿{paidCovers.reduce((a, c) => a + c.amount, 0).toLocaleString()}</h4>
            {paidCovers.map((c, i) => (
              <div key={c.id} className="flex items-center gap-2 text-sm font-bold bg-white rounded-xl px-3 py-2.5">
                <span className="flex-1 min-w-0 truncate text-on-surface/80">
                  {i === 0 ? <>{c.name} <span className="text-[11px] text-on-surface/40">(ผู้จ่าย · ยอดของตัวเอง)</span></> : <><span className="text-on-surface/40">{paidCovers[0].name} จ่ายให้</span> {c.name}</>}
                </span>
                <span className="text-green-600 font-black">฿{c.amount.toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}

        </div>

        {/* Footer Checkout */}
        <div className="mt-8 pt-6 border-t border-on-surface/5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-6">
            <div className="flex-1">
              <p className="text-xs font-bold text-on-surface/40 mb-1">ยอดเงินที่รับมาจริง</p>
              <div className="flex items-baseline gap-1 group">
                <span className="font-black text-2xl text-error/40 group-focus-within:text-error transition-colors">฿</span>
                <input
                  type="number"
                  value={displayAmount}
                  onChange={(e) => setManualAmount(Number(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isReadOnly && member.status !== 'paid' && displayAmount >= 0) {
                      e.stopPropagation();
                      onPay(displayAmount, selectedOthers);
                    }
                  }}
                  className="bg-transparent border-none p-0 font-headline font-black text-4xl text-error tracking-tight focus:ring-0 w-full"
                />
              </div>
              {manualAmount !== null && manualAmount !== totalBalance && manualAmount >= 0 && (
                <p className="text-xs font-semibold text-primary mt-1 italic">* ปรับยอดจากเดิม ฿{totalBalance.toFixed(0)}</p>
              )}
            </div>
            {!isReadOnly && member.status !== 'paid' && displayAmount >= 0 && (
              <button
                onClick={() => onPay(displayAmount, selectedOthers)}
                className="flex-1 max-w-[200px] flex items-center justify-center gap-3 bg-primary text-white py-4 rounded-[1.5rem] font-black text-lg shadow-xl shadow-primary/20 hover:scale-[1.02] active:scale-95 transition-all"
              >
                <Banknote size={24} />
                รับเงิน & ปิดยอด
              </button>
            )}
            {member.status === 'paid' && (
              <div className="flex flex-col gap-2 flex-1 max-w-[200px]">
                <div className="flex items-center justify-center gap-2 text-green-500 font-black text-sm px-5 py-3 bg-green-500/10 rounded-2xl">
                  <CheckCircle2 size={20} />
                  จ่ายเรียบร้อย
                </div>
                {!isReadOnly && (
                  <button
                    onClick={() => {
                      if (confirm('ยืนยันยกเลิกสถานะการจ่ายเงิน เพื่อเปิดยอดใหม่?')) {
                        onReOpen(member.id);
                        onClose();
                      }
                    }}
                    className="text-xs font-bold text-on-surface/40 hover:text-error transition-colors text-center"
                  >
                    เปิดยอดใหม่ / ยกเลิกการจ่าย
                  </button>
                )}
              </div>
            )}
          </div>

          {/* QR พร้อมเพย์พร้อมยอด — ให้ลูกค้าสแกนจ่าย */}
          {!isReadOnly && member.status !== 'paid' && displayAmount > 0 && (
            promptPay?.id ? (
              <div className="space-y-3">
                <button onClick={() => setShowQr(v => !v)}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-sky-50 text-[#1a4f9c] border-2 border-sky-200 font-black text-sm hover:bg-sky-100 transition-colors">
                  📱 {showQr ? 'ซ่อน' : 'แสดง'} QR พร้อมเพย์ ฿{displayAmount.toLocaleString()}
                </button>
                {showQr && <div className="flex justify-center"><PromptPayQR id={promptPay.id} name={promptPay.name} amount={displayAmount} /></div>}
              </div>
            ) : (
              <p className="text-xs font-semibold text-on-surface/40 text-center">อยากให้ลูกค้าสแกนจ่ายได้เลย? ตั้งเลขพร้อมเพย์ที่ ตั้งค่า → พร้อมเพย์รับเงิน แล้ว QR พร้อมยอดจะขึ้นตรงนี้</p>
            )
          )}

          {/* Warning for negative amounts */}
          {!isReadOnly && displayAmount < 0 && (
            <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-2xl flex items-center gap-3">
              <X className="text-red-500 shrink-0" size={18} />
              <p className="text-xs font-semibold text-red-600 leading-relaxed">
                หากต้องการลดค่าน้ำ ให้กดไอคอนถังขยะ <Trash2 size={10} className="inline mx-0.5" /> ด้านบนแทนการใส่เลขติดลบที่นี่ครับ
              </p>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

// Search+select popup used by the "เสียน้ำให้เพื่อน" flow — reused for both steps
// (pick the payer, then pick who they're treating).
function TreatMemberPicker({ title, subtitle, members, excludeId, onSelect, onClose }: {
  title: string;
  subtitle: string;
  members: Member[];
  excludeId?: string;
  onSelect: (member: Member) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { setHighlightedIndex(0); }, [q]);
  useEffect(() => { itemRefs.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' }); }, [highlightedIndex]);

  const list = members
    .filter(m => m.id !== excludeId && m.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'th'));

  useModalHotkeys({
    onClose,
    onSubmit: () => { if (list[highlightedIndex]) onSelect(list[highlightedIndex]); },
  });

  return (
    <div className="fixed inset-0 z-[180] flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose} className="absolute inset-0 bg-on-surface/50 backdrop-blur-sm" />
      <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
        onClick={e => e.stopPropagation()}
        className="bg-white rounded-[2rem] w-full max-w-md shadow-2xl relative z-10 flex flex-col max-h-[80vh]">
        <div className="flex items-center gap-3 p-6 pb-4 shrink-0">
          <div className="w-11 h-11 bg-tertiary/10 rounded-2xl flex items-center justify-center shrink-0">
            <Gift size={20} className="text-tertiary" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="font-headline font-black text-lg leading-tight">{title}</h2>
            <p className="text-xs font-semibold text-on-surface/45">{subtitle}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-background text-on-surface/30 shrink-0"><X size={18} /></button>
        </div>

        <div className="px-6 pb-3 shrink-0">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface/30" />
            <input
              ref={inputRef}
              value={q}
              onChange={e => setQ(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setHighlightedIndex(i => Math.min(i + 1, list.length - 1)); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setHighlightedIndex(i => Math.max(i - 1, 0)); }
              }}
              placeholder="ค้นหาชื่อเพื่อน..."
              className="w-full pl-9 pr-3 py-2.5 bg-background rounded-xl text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-3 min-h-0">
          {list.length === 0 && <p className="text-center py-6 text-sm text-on-surface/30 font-bold">ไม่พบเพื่อน</p>}
          {list.map((m, idx) => (
            <button key={m.id}
              ref={el => { itemRefs.current[idx] = el; }}
              onClick={() => onSelect(m)}
              onMouseEnter={() => setHighlightedIndex(idx)}
              className={cn('w-full flex items-center gap-3 px-3 py-3 rounded-2xl transition-colors text-left',
                idx === highlightedIndex ? 'bg-tertiary/10 ring-2 ring-inset ring-tertiary/30' : 'hover:bg-background')}>
              <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0', RANK_COLORS[m.rank])}>{m.rank}</div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm truncate">{m.name}</p>
                <p className="text-xs text-on-surface/40">{m.gamesPlayed} เกม</p>
              </div>
            </button>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

// ค้นหาแล้วไม่เจอ → เพิ่มเป็นสมาชิกใหม่ได้เลย
export function AddFromSearch({ name, onAdd, onDone }: { name: string; onAdd: (name: string, rank: Rank) => boolean | void; onDone: () => void }) {
  const [rank, setRank] = useState<Rank>(() => { try { return (localStorage.getItem('sp_new_rank') as Rank) || '?'; } catch { return '?'; } });
  return (
    <div className="py-10 px-4 text-center space-y-3">
      <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center mx-auto text-primary"><Search size={26} /></div>
      <p className="font-black text-on-surface/60">ไม่พบ “{name}” ในรายชื่อวันนี้</p>
      <div className="mx-auto max-w-sm rounded-2xl border-2 border-dashed border-primary/30 bg-primary/5 p-3 flex items-center gap-2">
        <select value={rank} onChange={e => { const r = e.target.value as Rank; setRank(r); try { localStorage.setItem('sp_new_rank', r); } catch { /* ignore */ } }}
          aria-label="ระดับมือผู้เล่นใหม่" className="flex-1 min-w-0 bg-white rounded-xl border border-on-surface/10 px-2 py-2 text-sm font-bold">
          <option value="?">ยังไม่ระบุระดับมือ</option>
          {RANKS.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
        <button type="button" aria-label="เพิ่มสมาชิกใหม่จากคำค้นหา" onClick={() => { if (onAdd(name, rank) !== false) onDone(); }}
          className="shrink-0 px-4 py-2 rounded-xl bg-primary text-white text-sm font-black active:scale-95">+ เพิ่ม “{name}”</button>
      </div>
      <p className="text-[11px] font-semibold text-on-surface/40">เพิ่มแล้วเข้าคิวรอ และขึ้นในรายการนี้ทันที</p>
    </div>
  );
}

const SHOW_TREAT = false; // ปุ่ม "เสียน้ำให้เพื่อน" (ซ่อนไว้ชั่วคราว)

export function DashboardTab({
  groupName,
  members, courts, snacks, paymentHistory, gameHistory,
  onAddSnack, onUpdateRank, onRemoveSnack, onUpdateSnackPrice, viewingSession, onCloseSession,
  sessionHistory, onViewSession,
  onProcessPayment, onReOpen, onPullSession,
  onAddCourt, isSidebarCollapsed, onCheckIn, onRemove, onResetDay,
  onClearBoard, onUpdateGame,
  isSyncing, onImportLine,
  sessionStartDate, onOpenCourt, mode, modeConfig, courtFeePerPerson, shuttlePrice, onChangeConfig, onApplySplit, onSwitchMode, allowedModes, profiles = {}, promptPay, onChangePromptPay, canEditPromptPay = true, promptPayOn = true, productsOn = true, onChangeCourtFee, onChangeShuttlePrice, onNewMember
}: Props) {
  const [showPayQr, setShowPayQr] = useState(false);
  const [showBillCard, setShowBillCard] = useState(false);
  useModalHotkeys({ onClose: () => setShowBillCard(false), enabled: showBillCard });
  const [copiedBill, setCopiedBill] = useState(false);
  const [exportingBill, setExportingBill] = useState(false);
  const billCardRef = useRef<HTMLDivElement>(null);
  const [editPrice, setEditPrice] = useState(false);
  const [rankPickId, setRankPickId] = useState<string | null>(null);
  // เก็บแค่ id ไม่เก็บ snapshot ของ Member ทั้งก้อน — เดี๋ยว modal จะได้อ่านข้อมูลสดจาก currentMembers
  // เสมอ (ไม่งั้นพอลบสินค้า/แก้ไขอะไรระหว่างเปิด modal อยู่ จะไม่เห็นการเปลี่ยนแปลงจนกว่าจะปิดเปิดใหม่)
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [posTargetRaw, setPosTarget] = useState<Member | null>(null);
  const posTarget = productsOn ? posTargetRaw : null;
  // "เสียน้ำให้เพื่อน": เลือกคนจ่าย (A) ก่อน แล้วค่อยเลือกคนรับ (B)
  const [treatStep, setTreatStep] = useState<'payer' | 'recipient' | null>(null);
  const [treatPayer, setTreatPayer] = useState<Member | null>(null);
  const [treatRecipient, setTreatRecipient] = useState<Member | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dbSearch, setDbSearch] = useState('');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [bulkCheckoutInfo, setBulkCheckoutInfo] = useState<{ memberId: string, others: string[] } | null>(null);
  const [sortConfig, setSortConfig] = useState<{ key: 'default' | 'name' | 'shuttles' | 'balance' | 'games', direction: 'asc' | 'desc' }>({ key: 'default', direction: 'desc' });
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);

  const isReadOnly = !!viewingSession;
  const currentMembers = viewingSession ? viewingSession.membersSnapshot : members;
  const currentPayments = viewingSession ? viewingSession.paymentHistory : paymentHistory;
  const currentGames = viewingSession ? viewingSession.gameHistory : gameHistory;

  // คนที่ "มาตีวันนี้จริงๆ" (ไม่ใช่สมาชิกทั้งหมดในฐานข้อมูล) — ใช้เป็นตัวเลือกใน "เสียน้ำให้เพื่อน"
  const todayPlayers = useMemo(
    () => currentMembers.filter(m => m.status !== 'resting' || m.balance > 0 || m.gamesPlayed > 0),
    [currentMembers]
  );

  // ข้อมูลสดของคนที่กำลังเปิด CheckoutModal อยู่ (bulk เอาก่อน ถ้าไม่มีค่อยใช้ selectedMemberId)
  // คำนวณใหม่ทุกครั้งที่ currentMembers เปลี่ยน จึงเห็นผลการลบ/แก้ไขสินค้าในตัวทันทีไม่ต้องปิดเปิด modal ใหม่
  const activeCheckoutMemberId = bulkCheckoutInfo?.memberId ?? selectedMemberId;
  const activeCheckoutMember = activeCheckoutMemberId
    ? currentMembers.find(m => m.id === activeCheckoutMemberId) ?? null
    : null;
  const activeCheckoutOthers = bulkCheckoutInfo?.others ?? [];

  const filteredMembers = useMemo(() => {
    const query = dbSearch.toLowerCase().trim();
    let list = [...currentMembers];

    if (!isReadOnly) {
      if (!query) {
        // Default view: ACTIVE (waiting, playing, or balance > 0, or has played games)
        list = list.filter(m => m.status !== 'resting' || m.balance > 0 || m.gamesPlayed > 0);
      } else {
        // Search view: Only active members matching query
        list = list.filter(m => 
          m.name.toLowerCase().includes(query) && 
          (m.status !== 'resting' || m.balance > 0 || m.gamesPlayed > 0)
        );
      }
    } else {
      // History view: Only show members who actually participated in this session
      list = list.filter(m => 
        m.name.toLowerCase().includes(query) && 
        (m.gamesPlayed > 0 || m.balance > 0 || (m.snackHistory && m.snackHistory.length > 0))
      );
    }

    // Apply Status Filter
    if (statusFilter === 'pending') {
      list = list.filter(m => m.balance > 0);
    } else if (statusFilter === 'paid') {
      list = list.filter(m => m.balance === 0 && (m.gamesPlayed > 0 || m.snackHistory.length > 0));
    }

    return list;
  }, [currentMembers, dbSearch, isReadOnly, statusFilter]);

  const sortedMembers = useMemo(() => {
    const list = [...filteredMembers];
    if (sortConfig.key === 'name') {
      list.sort((a, b) => {
        const res = sortConfig.direction === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name);
        if (res !== 0) return res;
        return (RANK_WEIGHTS[b.rank] || 0) - (RANK_WEIGHTS[a.rank] || 0); // fallback to rank
      });
    } else if (sortConfig.key === 'games') {
      list.sort((a, b) => sortConfig.direction === 'asc' ? a.gamesPlayed - b.gamesPlayed : b.gamesPlayed - a.gamesPlayed);
    } else if (sortConfig.key === 'shuttles') {
      list.sort((a, b) => sortConfig.direction === 'asc' ? a.shuttleCount - b.shuttleCount : b.shuttleCount - a.shuttleCount);
    } else if (sortConfig.key === 'balance') {
      list.sort((a, b) => sortConfig.direction === 'asc' ? a.balance - b.balance : b.balance - a.balance);
    } else {
      // Default sort: Status (playing first), then Rank weight, then Games Played, then Balance
      list.sort((a, b) => {
        if (a.status === 'playing' && b.status !== 'playing') return -1;
        if (a.status !== 'playing' && b.status === 'playing') return 1;
        const rw = (RANK_WEIGHTS[b.rank] || 0) - (RANK_WEIGHTS[a.rank] || 0);
        if (rw !== 0) return rw;
        return b.gamesPlayed - a.gamesPlayed || b.balance - a.balance;
      });
    }
    return list;
  }, [filteredMembers, sortConfig]);

  // Keyboard shortcut: Press Enter to checkout selected/highlighted members
  // ต้องใช้ 'keydown' (ไม่ใช่ 'keyup') ให้เฟสเดียวกับตัวดักคีย์ของ modal อื่นๆ (Checkout/POS ใช้
  // 'keydown' ปิดตัวเองทั้งคู่) — ถ้าใช้คนละเฟสกัน พอกด Enter ปิด modal ตอน keydown จะทำให้ state
  // (selectedMember/posTarget) กลายเป็น null ไปแล้วตอน keyup มาถึง เงื่อนไขกันซ้ำด้านล่างเลยหลุด
  // แล้วเปิด modal ของคนที่ไฮไลต์อยู่ซ้อนขึ้นมาอีกอันจากการกด Enter ครั้งเดียวกัน
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.repeat || bulkCheckoutInfo || selectedMemberId || posTarget || treatStep || settingsOpen) return;

      const active = document.activeElement as HTMLElement;
      // If user is focused on a text input, don't trigger (unless it's the search box or a checkbox)
      if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') && active !== searchInputRef.current) {
        if ((active as HTMLInputElement).type !== 'checkbox') return;
      }

      if (checkedIds.length > 0) {
        const mainMember = currentMembers.find(m => m.id === checkedIds[0]);
        if (mainMember) { e.preventDefault(); setBulkCheckoutInfo({ memberId: mainMember.id, others: checkedIds.slice(1) }); }
      } else if (highlightedIndex >= 0 && sortedMembers[highlightedIndex]) {
        e.preventDefault();
        setSelectedMemberId(sortedMembers[highlightedIndex].id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [checkedIds, bulkCheckoutInfo, selectedMemberId, posTarget, treatStep, settingsOpen, currentMembers, highlightedIndex, sortedMembers]);

  // Keyboard shortcuts: Space -> focus search, + -> ลงชื่อวันนี้, ↑/↓ -> เลื่อนเลือกชื่อในตาราง
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (bulkCheckoutInfo || selectedMemberId || posTarget || treatStep || settingsOpen) return;

      const active = document.activeElement as HTMLElement;
      const isSearchFocused = active === searchInputRef.current;
      const isOtherInputFocused = !!active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT') && !isSearchFocused
        && (active as HTMLInputElement).type !== 'checkbox';
      if (isOtherInputFocused) return;

      if (e.key === ' ' && !isSearchFocused) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === '+') {
        e.preventDefault();
        onImportLine();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex(prev => sortedMembers.length === 0 ? -1 : Math.min(prev + 1, sortedMembers.length - 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex(prev => sortedMembers.length === 0 ? -1 : Math.max(prev - 1, 0));
      } else if (e.key === '/' || e.code === 'Slash') {
        // "/" = เปิด modal ขายของ (สินค้า) ให้คนที่ไฮไลต์อยู่
        // เช็คทั้ง e.key และ e.code เผื่อกรณีใดกรณีหนึ่งไม่ตรง แล้ว preventDefault เสมอ
        // กันไม่ให้ "/" หลุดไปพิมพ์ในช่องค้นหา ไม่ว่าจะมีคนไฮไลต์อยู่จริงหรือเปล่าก็ตาม
        e.preventDefault();
        if (highlightedIndex >= 0 && sortedMembers[highlightedIndex]) {
          const m = sortedMembers[highlightedIndex];
          if (!isReadOnly && m.status !== 'paid') setPosTarget(m);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [bulkCheckoutInfo, selectedMemberId, posTarget, treatStep, settingsOpen, sortedMembers, onImportLine, highlightedIndex, isReadOnly]);

  // Reset the highlighted row whenever the visible list changes (new search/filter)
  useEffect(() => {
    setHighlightedIndex(-1);
  }, [dbSearch, statusFilter]);

  // Keep the highlighted row scrolled into view
  useEffect(() => {
    if (highlightedIndex >= 0) rowRefs.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex]);

  const handleSort = (key: 'name' | 'shuttles' | 'balance' | 'games') => {
    setSortConfig(prev => {
      if (prev.key === key) {
        if (prev.direction === 'desc') return { key, direction: 'asc' };
        return { key: 'default', direction: 'desc' }; // Toggle off
      }
      return { key, direction: 'desc' };
    });
  };

  const [modeMenu, setModeMenu] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const activePlayers = currentMembers.filter(m => m.status === 'playing').length;
  const waitingPlayers = currentMembers.filter(m => m.status === 'waiting').length;
  const activeCourts = courts.filter(c => c.players.some(Boolean)).length;
  const totalPending = currentMembers.reduce((a, m) => a + m.balance, 0);
  const totalPaid = currentPayments.reduce((a, r) => a + r.amount, 0);
  
  // Total Revenue: Sum of pending debts and already received payments
  const totalRevenue = totalPending + totalPaid;
  
  // Total Snacks: Sum of pending snacks and snacks from payment history
  const paidSnacks = currentPayments.reduce((total, p) => {
    const itemTotal = (p.details?.snackHistory || []).reduce((sum, s) => sum + s.price, 0);
    return total + itemTotal;
  }, 0);
  const totalSnacks = currentMembers.reduce((a, m) => a + (m.snackBalance || 0), 0) + paidSnacks;
  
  // Calculate total shuttles from game history for 100% accuracy based on matches
  const totalShuttles = (viewingSession?.gameHistory || gameHistory).reduce((a, g) => a + (g.shuttlesUsed || 0), 0);
  const totalGames = (viewingSession?.gameHistory || gameHistory).length;
  const courtState = (c: Court): 'playing' | 'preparing' | 'empty' =>
    c.status === 'active' && c.players.some(Boolean) ? 'playing' : c.players.some(Boolean) ? 'preparing' : 'empty';
  const courtCounts = {
    playing: courts.filter(c => courtState(c) === 'playing').length,
    preparing: courts.filter(c => courtState(c) === 'preparing').length,
    empty: courts.filter(c => courtState(c) === 'empty').length,
  };
  const recentGames = [...(viewingSession?.gameHistory || gameHistory)].sort((a, b) => b.playedAt - a.playedAt).slice(0, 6);
  const pendingBillMembers = useMemo(
    () => currentMembers.filter(m => m.balance > 0).sort((a, b) => b.balance - a.balance),
    [currentMembers]
  );
  const billSessionDate = isReadOnly && viewingSession ? new Date(viewingSession.date) : new Date();
  const hasPromptPay = !!(promptPayOn && promptPay?.id && parsePromptPayId(promptPay.id));
  const handleCopyBill = async () => {
    const text = formatBillText({
      groupName,
      members: currentMembers,
      promptPay: promptPayOn ? promptPay : undefined,
      totalPaid,
      date: billSessionDate,
    });
    if (await copyText(text)) {
      setCopiedBill(true);
      setTimeout(() => setCopiedBill(false), 2000);
    }
  };
  const handleSaveBillPng = async () => {
    if (!billCardRef.current) return;
    setExportingBill(true);
    try {
      await downloadElementPng(billCardRef.current, `smashpang-bill-${groupName || 'session'}.png`, '#eaf3ff');
    } catch {
      alert('บันทึกรูปไม่สำเร็จ ลองใหม่อีกครั้ง');
    }
    setExportingBill(false);
  };

  return (
    <div className="space-y-4">
      {/* Dashboard Header with Session Selector (Compact) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white px-4 sm:px-6 py-4 rounded-3xl shadow-sm border border-on-surface/5">
        <div className="relative flex items-center gap-4 min-w-0 sm:pr-28">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1.5">
              <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-black text-white", isReadOnly ? "bg-primary" : "bg-green-600")}>
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                {isReadOnly ? 'ย้อนหลัง' : 'LIVE'}
              </span>
              <span className="text-xs font-semibold text-on-surface/50 truncate">
                {isReadOnly
                  ? format(viewingSession!.date, 'd MMMM yyyy', { locale: th })
                  : sessionStartDate
                    ? `เริ่มตั้งแต่ ${format(sessionStartDate, 'HH:mm น.', { locale: th })}`
                    : 'เชื่อมต่อระบบเรียลไทม์'}
              </span>
            </div>
            <h2 className="font-headline font-black text-2xl md:text-3xl tracking-tight leading-tight">
              {isReadOnly ? 'ย้อนดูก๊วนวันนั้นเป็นยังไง?' : 'วันนี้ก๊วนคึกคักแค่ไหน?'}
            </h2>
          </div>
          <img src="/mascot-peek.webp" alt="" draggable={false} className="hidden sm:block absolute -right-2 -top-6 h-24 w-auto object-contain pointer-events-none select-none" />
        </div>

        <div className="flex flex-wrap bg-background p-1.5 rounded-3xl gap-1.5 shadow-inner w-full sm:w-auto min-w-0">
          <div className="relative group w-full sm:w-auto">
            <Calendar size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-on-surface/30 group-focus-within:text-primary transition-colors z-10" />
            <input
              type="date"
              value={isReadOnly ? format(viewingSession!.date, 'yyyy-MM-dd') : format(new Date(), 'yyyy-MM-dd')}
              max={format(new Date(), 'yyyy-MM-dd')}
              onChange={(e) => {
                const selected = e.target.value;
                const today = format(new Date(), 'yyyy-MM-dd');

                if (selected === today) {
                  onCloseSession();
                } else {
                  const s = sessionHistory.find(sh => format(sh.date, 'yyyy-MM-dd') === selected);
                  if (s) {
                    onViewSession(s);
                  } else {
                    // Start with an empty view so it's responsive
                    onViewSession({
                      id: `empty-${selected}`,
                      date: new Date(selected).getTime(),
                      membersSnapshot: [],
                      gameHistory: [],
                      paymentHistory: []
                    });

                    // Pull from API
                    onPullSession(selected);
                  }
                }
              }}
              className="bg-white pl-10 pr-4 py-2.5 rounded-2xl font-semibold text-sm text-on-surface/60 outline-none border border-on-surface/5 focus:border-primary/20 appearance-none transition-all cursor-pointer w-full sm:min-w-[200px]"
            />
          </div>

          {isReadOnly ? (
            <button
              onClick={onCloseSession}
              className="px-4 py-2.5 whitespace-nowrap flex-1 sm:flex-none justify-center bg-primary text-white rounded-2xl font-bold text-sm shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-all flex items-center gap-2"
            >
              <Monitor size={15} /> ดูวันนี้
            </button>
          ) : (
            <div className="flex flex-wrap gap-2 w-full sm:w-auto">
              <button
                onClick={onClearBoard}
                className="px-4 py-2.5 whitespace-nowrap flex-1 sm:flex-none justify-center bg-background text-on-surface/50 rounded-2xl font-bold text-sm border border-on-surface/10 hover:bg-on-surface/5 active:scale-95 transition-all flex items-center gap-2"
              >
                <Trash2 size={15} /> ล้างกระดาน
              </button>
              <button
                onClick={onResetDay}
                className="px-4 py-2.5 whitespace-nowrap flex-1 sm:flex-none justify-center bg-error text-white rounded-2xl font-bold text-sm shadow-lg shadow-error/20 hover:scale-105 active:scale-95 transition-all flex items-center gap-2"
              >
                <RefreshCw size={15} /> จบวันและสรุปยอด
              </button>
            </div>
          )}
        </div>
      </div>

      {/* POS modal for manual charging from dashboard */}
      <AnimatePresence>
        {posTarget && (
          <POSModal
            member={posTarget}
            snacks={snacks}
            onAddSnack={onAddSnack}
            treatFor={treatRecipient}
            onClearTreat={() => setTreatRecipient(null)}
            onClose={() => { setPosTarget(null); setTreatRecipient(null); }}
          />
        )}
      </AnimatePresence>

      {/* "เสียน้ำให้เพื่อน" — เลือกคนจ่าย (A) ก่อน แล้วเลือกคนรับ (B) แล้วเปิด POS ให้ A ตามปกติ */}
      <AnimatePresence>
        {treatStep === 'payer' && (
          <TreatMemberPicker
            title="เสียน้ำให้เพื่อน"
            subtitle="ใครจะเป็นคนจ่าย?"
            members={todayPlayers}
            onClose={() => setTreatStep(null)}
            onSelect={(payer) => { setTreatPayer(payer); setTreatStep('recipient'); }}
          />
        )}
        {treatStep === 'recipient' && treatPayer && (
          <TreatMemberPicker
            title="เสียน้ำให้เพื่อน"
            subtitle={`${treatPayer.name} จะเลี้ยงใคร?`}
            members={todayPlayers}
            excludeId={treatPayer.id}
            onClose={() => { setTreatStep(null); setTreatPayer(null); }}
            onSelect={(recipient) => {
              setTreatRecipient(recipient);
              setPosTarget(treatPayer);
              setTreatStep(null);
              setTreatPayer(null);
            }}
          />
        )}
      </AnimatePresence>

      {/* ── แบนเนอร์โหมดก๊วนวันนี้ (ถ้าเป็นหารเท่า มีเครื่องคิดหารต่อคน) ── */}
      {!isReadOnly && mode && modeConfig && (() => {
        const t = MODE_THEME[mode];
        const splitPlayers = currentMembers.filter(m => m.gamesPlayed > 0).length;
        const courtTotal = modeConfig.splitCourtTotal || 0;
        const shuttleTotal = modeConfig.splitShuttleTotal || 0;
        const courtShare = splitPlayers ? Math.ceil(courtTotal / splitPlayers) : 0;
        const shuttleShare = splitPlayers ? Math.ceil(shuttleTotal / splitPlayers) : 0;
        const share = courtShare + shuttleShare;
        const applied = !!modeConfig.splitApplied && Object.keys(modeConfig.splitApplied).length > 0;
        const money = 'w-full px-3 py-2.5 rounded-xl bg-white font-headline font-black text-lg focus:outline-none focus:ring-2';
        const desc = mode === 'perGame' ? `ค่าสนาม ฿${courtFeePerPerson ?? 0}/คน (ครั้งเดียวต่อวัน) + ค่าลูก ฿${shuttlePrice ?? 0}/ลูก ตามเกมที่ตีจริง`
          : mode === 'buffet' ? `฿${modeConfig.buffetPrice}/คน ตีกี่เกมก็ได้ (คิดตอนจบเกมแรกของแต่ละคน)`
            : mode === 'fun' ? 'ไม่คิดเงิน — สุ่มจับคู่และบันทึกแพ้/ชนะ/เสมอ'
              : 'รวมค่าสนามกับค่าลูก แล้วหารเท่ากันทุกคนที่ได้ตี';
        return (
          <div className="rounded-3xl p-4 sm:p-5 border-2 space-y-3" style={{ backgroundColor: t.soft, borderColor: t.color + '55' }}>
            <div className="flex flex-wrap items-center gap-3">
              <span className="px-4 py-1.5 rounded-full text-white text-sm font-black shadow-sm" style={{ backgroundColor: t.color }}>{t.emoji} โหมด{MODE_LABELS[mode]}</span>
              {(() => {
                const canEdit = !isReadOnly && ((mode === 'perGame' && !!onChangeCourtFee && !!onChangeShuttlePrice) || mode === 'buffet');
                const num = (v: string) => Math.max(0, Number(v) || 0);
                const box = 'w-24 px-3 py-2 rounded-xl bg-white font-headline font-black text-base text-center focus:outline-none focus:ring-2';
                if (canEdit && editPrice) {
                  return (
                    <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[12rem] text-sm font-bold" style={{ color: t.color }}>
                      {mode === 'perGame' ? (
                        <>
                          <label className="flex items-center gap-1.5">ค่าสนาม ฿<input autoFocus type="number" inputMode="decimal" min={0} value={courtFeePerPerson ?? 0} onChange={e => onChangeCourtFee!(num(e.target.value))} className={box} />/คน</label>
                          <label className="flex items-center gap-1.5">ค่าลูก ฿<input type="number" inputMode="decimal" min={0} value={shuttlePrice ?? 0} onChange={e => onChangeShuttlePrice!(num(e.target.value))} className={box} />/ลูก</label>
                        </>
                      ) : (
                        <label className="flex items-center gap-1.5">บุฟเฟต์ ฿<input autoFocus type="number" inputMode="decimal" min={0} value={modeConfig.buffetPrice} onChange={e => onChangeConfig({ buffetPrice: num(e.target.value) })} className={box} />/คน</label>
                      )}
                      <button onClick={() => setEditPrice(false)} className="px-4 py-2 rounded-xl text-white text-xs font-black" style={{ backgroundColor: t.color }}>เสร็จ</button>
                    </div>
                  );
                }
                return canEdit ? (
                  <button onClick={() => setEditPrice(true)} title="แตะเพื่อแก้ราคา"
                    className="text-sm font-bold flex-1 min-w-[12rem] text-left underline decoration-dotted underline-offset-4 hover:opacity-80" style={{ color: t.color }}>
                    {desc} <span className="no-underline">✏️</span>
                  </button>
                ) : (
                  <p className="text-sm font-bold flex-1 min-w-[12rem]" style={{ color: t.color }}>{desc}</p>
                );
              })()}
              {promptPayOn && <button onClick={() => setShowPayQr(true)}
                className="px-5 py-2.5 rounded-2xl text-white text-sm font-black shadow-lg ring-4 ring-white/70 hover:scale-105 active:scale-95 transition-transform flex items-center gap-2"
                style={{ background: 'linear-gradient(135deg, #1a4f9c, #0ea5e9)', boxShadow: '0 8px 20px -6px rgba(14,165,233,.65)' }}>
                <span className="text-base">📱</span> สแกนจ่าย
              </button>}
              {onSwitchMode && (
                <div className="relative">
                  <button onClick={() => setModeMenu(v => !v)}
                    className="px-3.5 py-1.5 rounded-xl bg-white text-xs font-black shadow-sm border hover:shadow transition-all" style={{ color: t.color, borderColor: t.color + '55' }}>
                    ⇄ เปลี่ยนโหมด
                  </button>
                  {modeMenu && (
                    <div className="absolute right-0 top-full mt-2 z-30 w-60 bg-white rounded-2xl shadow-2xl border border-on-surface/10 p-2 space-y-1">
                      <p className="px-2 py-1 text-[11px] font-bold text-on-surface/45">เลือกโหมดใหม่ (มีผลกับเกมที่จบหลังจากนี้)</p>
                      {(Object.keys(MODE_LABELS) as SessionMode[]).map(m => {
                        const on = m === mode;
                        const locked = !!allowedModes && !allowedModes.includes(m);
                        return (
                          <button key={m} disabled={locked || on} onClick={() => { setModeMenu(false); onSwitchMode(m); }}
                            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-sm font-black disabled:opacity-50"
                            style={{ backgroundColor: on ? MODE_THEME[m].soft : undefined, color: MODE_THEME[m].color }}>
                            <span>{MODE_THEME[m].emoji}</span><span className="flex-1">{MODE_LABELS[m]}</span>
                            {on && <span className="text-[11px]">ใช้อยู่</span>}{locked && <span className="text-xs">🔒</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
            {mode === 'split' && onChangeConfig && (
              <div className="space-y-3">
                <div className="grid sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
                  <label className="space-y-1"><span className="text-xs font-bold text-on-surface/55">ค่าเช่าสนามรวม (฿)</span>
                    <input type="number" inputMode="decimal" min={0} className={money} style={{ ['--tw-ring-color' as string]: t.color }} value={courtTotal || ''} placeholder="0"
                      onChange={e => onChangeConfig({ splitCourtTotal: Math.max(0, Number(e.target.value) || 0) })} /></label>
                  <label className="space-y-1"><span className="text-xs font-bold text-on-surface/55">ค่าลูกรวม (฿)</span>
                    <input type="number" inputMode="decimal" min={0} className={money} style={{ ['--tw-ring-color' as string]: t.color }} value={shuttleTotal || ''} placeholder="0"
                      onChange={e => onChangeConfig({ splitShuttleTotal: Math.max(0, Number(e.target.value) || 0) })} /></label>
                  <div className="rounded-2xl bg-white px-4 py-2 text-center min-w-[9rem]">
                    <p className="text-[11px] font-bold text-on-surface/45">หาร {splitPlayers} คน</p>
                    <p className="font-headline font-black text-2xl leading-tight" style={{ color: t.color }}>฿{share}<span className="text-xs font-bold text-on-surface/50"> /คน</span></p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button onClick={onApplySplit} disabled={!splitPlayers || !(courtTotal + shuttleTotal)}
                    className="px-5 py-2.5 rounded-xl text-white font-black text-sm disabled:opacity-40" style={{ backgroundColor: t.color }}>
                    {applied ? 'คำนวณและเรียกเก็บใหม่' : 'เรียกเก็บเข้าบิลทุกคน'}
                  </button>
                  <p className="text-xs font-semibold text-on-surface/55 flex-1 min-w-[12rem]">
                    {splitPlayers === 0 ? 'หารจากคนที่ได้ตีอย่างน้อย 1 เกม — ตอนนี้ยังไม่มีใครตี'
                      : `ค่าสนาม ฿${courtShare} + ค่าลูก ฿${shuttleShare} ต่อคน (ปัดขึ้น) · เก็บรวม ฿${(share * splitPlayers).toLocaleString()} จากยอดรวม ฿${(courtTotal + shuttleTotal).toLocaleString()}${share * splitPlayers > courtTotal + shuttleTotal ? ` (เกิน ฿${share * splitPlayers - courtTotal - shuttleTotal} เพราะปัดขึ้นเป็นเลขเต็มต่อคน)` : ''}${applied ? ' · เรียกเก็บแล้ว กดซ้ำได้ถ้ามีคนมาเพิ่ม' : ' · กรอกยอดแล้วกดเรียกเก็บเมื่อจบก๊วน'}`}
                  </p>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* ── Quick Stats ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 md:gap-4">
        <div className="col-span-2 md:col-span-4 lg:col-span-2 rounded-3xl p-5 bg-primary text-on-primary shadow-lg shadow-primary/20 flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center shrink-0"><Banknote size={28} /></div>
          <div className="min-w-0">
            <p className="text-xs font-bold opacity-80">ยอดเก็บจากลูกค้า (รวม)</p>
            <p className="text-4xl font-headline font-black leading-tight">฿{totalRevenue.toLocaleString()}</p>
          </div>
        </div>
        {[
          { label: 'จำนวนเกมวันนี้', value: totalGames, unit: 'เกม', icon: Trophy, bg: '#fff1e6', fg: '#ea580c' },
          { label: 'ลูกแบดที่ใช้', value: totalShuttles.toFixed(0), unit: 'ลูก', icon: ShuttleIcon, bg: '#f1eafc', fg: '#5b21b6' },
          { label: 'จำนวนผู้เล่น', value: currentMembers.filter(m => m.gamesPlayed > 0 || m.status !== 'resting' || (m.balance ?? 0) > 0).length, unit: 'คน', icon: Users, bg: '#e3f6f3', fg: '#0f766e' },
          { label: 'ยอดขายสินค้า', value: '฿' + totalSnacks.toLocaleString(), unit: '', icon: ShoppingCart, bg: '#fff3c4', fg: '#a16207' },
        ].map(s => (
          <div key={s.label} className="rounded-3xl p-4 md:p-5 flex items-center gap-3 min-w-0" style={{ backgroundColor: s.bg }}>
            <s.icon size={34} style={{ color: s.fg }} className="shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-on-surface/60 leading-tight">{s.label}</p>
              <p className="text-2xl md:text-3xl font-headline font-black leading-tight text-on-surface">{s.value}{s.unit && <span className="text-base font-bold ml-1 text-on-surface/60">{s.unit}</span>}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_20rem] gap-4 items-start">
      {/* ── Main Player Table ── */}
      <div className="@container bg-white rounded-3xl shadow-sm border border-on-surface/5 overflow-hidden">
        <div className="px-4 sm:px-6 py-5 border-b border-on-surface/5 space-y-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <h2 className="font-headline font-black text-xl whitespace-nowrap">ลูกค้าที่เล่นวันนี้</h2>
            {isSyncing && (
              <div className="flex items-center gap-1.5 px-2 py-1 bg-primary/5 rounded-lg">
                <div className="w-1.5 h-1.5 bg-primary rounded-full animate-ping" />
                <span className="text-xs font-semibold text-primary whitespace-nowrap">กำลังบันทึก...</span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              {todayPlayers.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleCopyBill}
                    className={cn(
                      'flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap transition-all border',
                      copiedBill
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-[#06C755]/10 text-[#059642] border-[#06C755]/25 hover:bg-[#06C755]/15'
                    )}
                  >
                    {copiedBill ? <><Check size={15} /> คัดลอกบิลแล้ว</> : <><Share2 size={15} /> คัดลอกบิล (LINE)</>}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBillCard(true)}
                    className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap bg-sky-50 text-[#1a4f9c] border border-sky-200 hover:bg-sky-100 transition-all"
                  >
                    <ImageDown size={15} /> แชร์รูปบิล{hasPromptPay ? ' + QR' : ''}
                  </button>
                </>
              )}
              <button
                onClick={onImportLine}
                className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap shadow-lg shadow-primary/20 hover:scale-105 active:scale-95 transition-all"
              >
                <FileText size={15} className="shrink-0" /> เพิ่มสมาชิก
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md border border-white/30 text-white/80">+</span>
              </button>
              {/* ซ่อนปุ่ม "เสียน้ำให้เพื่อน" ไว้ชั่วคราว — เปลี่ยน SHOW_TREAT เป็น true เพื่อเปิดกลับ */}
              {SHOW_TREAT && !isReadOnly && (
                <button
                  onClick={() => setTreatStep('payer')}
                  disabled={todayPlayers.length < 2}
                  className="flex items-center gap-2 bg-orange-500 text-white px-4 py-2.5 rounded-xl font-bold text-sm whitespace-nowrap shadow-lg shadow-orange-500/20 hover:scale-105 active:scale-95 transition-all disabled:opacity-40 disabled:scale-100 disabled:cursor-not-allowed"
                  title={todayPlayers.length < 2 ? "ต้องมีคนมาตีอย่างน้อย 2 คนก่อน" : "เลือกคนจ่ายแล้วเลือกคนรับ"}
                >
                  <Gift size={15} className="shrink-0" /> เสียน้ำให้เพื่อน
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative group flex-1 min-w-[12rem]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface/30 group-focus-within:text-primary transition-colors" size={15} />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="ค้นหาชื่อผู้เล่น... (กด spacebar)"
                value={dbSearch}
                onChange={e => setDbSearch(e.target.value)}
                onKeyDown={e => { if (e.key === ' ') e.stopPropagation(); }}
                className="w-full pl-10 pr-4 py-2.5 bg-background border border-on-surface/5 rounded-xl text-sm font-semibold focus:ring-2 focus:ring-primary/20 outline-none transition-all"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {[
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'pending', label: 'ค้างชำระ' },
                { id: 'paid', label: 'ชำระแล้ว' }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setStatusFilter(tab.id as any)}
                  className={cn(
                    "px-4 py-2.5 rounded-xl font-semibold text-sm transition-all whitespace-nowrap",
                    statusFilter === tab.id
                      ? "bg-primary text-white shadow-sm"
                      : "bg-background text-on-surface/50 hover:bg-on-surface/5"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <p className="hidden lg:block text-[11px] font-semibold text-on-surface/35">↑↓ เลื่อน · Enter ดูข้อมูล · / ขายของ</p>
        </div>

        {/* ── พื้นที่แคบ (มือถือ/iPad/มีแผงข้าง): การ์ดต่อคน — กว้างพอ (≥768px ของกล่องนี้) ใช้ตารางด้านล่าง ── */}
        <div className="@3xl:hidden p-3 space-y-3">
          {!isReadOnly && sortedMembers.some(m => m.balance > 0) && (
            <label className="flex items-center gap-2 px-1 text-xs font-bold text-on-surface/55">
              <input type="checkbox"
                checked={checkedIds.length === sortedMembers.filter(m => m.balance > 0).length && checkedIds.length > 0}
                onChange={(e) => setCheckedIds(e.target.checked ? sortedMembers.filter(m => m.balance > 0).map(m => m.id) : [])}
                className="w-4 h-4 rounded border-on-surface/10 text-primary focus:ring-primary/20" />
              เลือกทุกคนที่ค้างชำระ
            </label>
          )}
          {sortedMembers.length === 0 && !isReadOnly && onNewMember && dbSearch.trim() ? (
            <AddFromSearch name={dbSearch.trim()} onAdd={onNewMember} onDone={() => setDbSearch('')} />
          ) : sortedMembers.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-14 h-14 bg-on-surface/5 rounded-full flex items-center justify-center mx-auto text-on-surface/25"><Calendar size={28} /></div>
              <p className="font-black text-on-surface/40">วันนี้ไม่ได้มีตีเกม</p>
              <p className="text-xs font-semibold text-on-surface/30">{isReadOnly ? 'ไม่พบประวัติในวันนี้จากเครื่องนี้' : 'ยังไม่มีข้อมูลผู้เล่นในวันนี้'}</p>
              {isReadOnly && (
                <button onClick={() => onPullSession(format(viewingSession!.date, 'yyyy-MM-dd'))} disabled={isSyncing}
                  className="mx-auto mt-2 flex items-center gap-2 px-5 py-2.5 bg-secondary text-white rounded-xl font-black text-xs disabled:opacity-50">
                  <Cloud size={14} /> {isSyncing ? 'กำลังเชื่อมต่อ...' : 'ดึงประวัติจากฐานข้อมูล'}
                </button>
              )}
            </div>
          ) : sortedMembers.map(m => {
            const settled = m.status === 'paid';
            const court = m.totalCourt || m.courtBalance;
            const shuttle = m.totalShuttle || m.shuttleBalance;
            const snack = m.totalSnack || m.snackBalance;
            const total = court + shuttle + snack;
            const cells: [string, string, boolean][] = [
              ['เกม', String(m.gamesPlayed), false],
              ['ค่าสนาม', court > 0 ? '฿' + court.toFixed(0) : '—', court > 0],
              ['ค่าลูก', shuttle > 0 ? '฿' + shuttle.toFixed(0) : '—', shuttle > 0],
              ['สินค้า', snack > 0 ? '฿' + snack.toFixed(0) : '—', snack > 0],
            ];
            return (
              <div key={m.id} onClick={() => setSelectedMemberId(m.id)}
                className={cn('rounded-2xl border p-3.5 space-y-3 active:scale-[0.99] transition-transform',
                  settled ? 'bg-green-50 border-green-200' : 'bg-white border-on-surface/10')}>
                <div className="flex items-center gap-3">
                  {!isReadOnly && m.balance > 0 && (
                    <input type="checkbox" checked={checkedIds.includes(m.id)}
                      onClick={e => e.stopPropagation()}
                      onChange={e => setCheckedIds(prev => e.target.checked ? [...prev, m.id] : prev.filter(id => id !== m.id))}
                      className="w-5 h-5 rounded border-on-surface/10 text-primary focus:ring-primary/20 shrink-0" />
                  )}
                  <div className="relative shrink-0">
                    <PlayerBadge zoom rank={m.rank} name={m.name} profile={profiles[m.id]} className="w-11 h-11 rounded-xl text-sm shadow-sm" />
                    {!isReadOnly && (
                      <button type="button" onClick={e => { e.stopPropagation(); setRankPickId(m.id); }} aria-label="เปลี่ยนระดับมือ" className={cn('absolute rounded-xl', profiles[m.id]?.avatar ? '-top-2 -left-2 w-7 h-7 rounded-full' : 'inset-0')}>
                        <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-white shadow ring-1 ring-on-surface/10 flex items-center justify-center text-[10px]">✎</span>
                      </button>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={cn('font-headline font-black text-base truncate', settled && 'text-green-700')}>{m.name}</p>
                    {m.paidByName && <p className="text-xs font-semibold text-green-600 flex items-center gap-1"><Check size={10} /> จ่ายโดย {m.paidByName}</p>}
                    <span className={cn('inline-block mt-0.5 text-[11px] font-bold px-2 py-0.5 rounded-full',
                      settled ? 'bg-green-500 text-white' :
                        m.status === 'playing' ? 'bg-green-100 text-green-700' :
                          m.status === 'waiting' ? 'bg-secondary/10 text-secondary' : 'bg-on-surface/5 text-on-surface/40')}>
                      {settled ? '✓ จ่ายแล้ว' : m.status === 'playing' ? '🏸 กำลังเล่น' : m.status === 'waiting' ? '⌛ รอคิว' : '😴 พัก'}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={cn('font-headline font-black text-2xl leading-none', settled ? 'text-green-600' : m.balance > 0 ? 'text-error' : 'text-on-surface/25')}>฿{total.toFixed(0)}</p>
                    <p className={cn('text-[11px] font-bold mt-1', settled ? 'text-green-600' : m.balance > 0 ? 'text-error' : 'text-on-surface/30')}>
                      {settled ? 'ชำระแล้ว' : m.balance > 0 ? 'ค้างชำระ' : '—'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 text-center">
                  {cells.map(([label, val, on]) => (
                    <div key={label} className="rounded-xl bg-background py-2">
                      <p className="text-[10px] font-bold text-on-surface/45">{label}</p>
                      <p className={cn('font-black text-sm', on ? 'text-on-surface' : 'text-on-surface/30')}>{val}</p>
                    </div>
                  ))}
                </div>

                {!isReadOnly && (
                  <div className="flex gap-2" onClick={e => e.stopPropagation()}>
                    {(m.status === 'resting' || settled) && (
                      <button onClick={() => onCheckIn(m.id)}
                        className="flex-1 py-2.5 rounded-xl bg-primary text-white font-black text-xs flex items-center justify-center gap-1.5">
                        <UserPlus size={14} /> {settled ? 'กลับมาตีใหม่' : 'เช็คอิน'}
                      </button>
                    )}
                    {!settled && productsOn && (
                      <button onClick={() => setPosTarget(m)}
                        className="flex-1 py-2.5 rounded-xl bg-tertiary/10 text-tertiary font-black text-xs flex items-center justify-center gap-1.5">
                        <ShoppingCart size={14} /> ซื้อสินค้า
                      </button>
                    )}
                    <button onClick={() => onRemove(m.id)} title="ลบออกจากเซสชัน"
                      className="px-3.5 rounded-xl bg-error/10 text-error flex items-center justify-center"><Trash2 size={15} /></button>
                  </div>
                )}
              </div>
            );
          })}
          <div className="flex items-center justify-between rounded-2xl bg-background px-4 py-3">
            <span className="text-xs font-black text-on-surface/50">สรุปยอดรวมวันนี้</span>
            <span className="font-headline font-black text-xl text-error">฿{filteredMembers.reduce((a, m) => a + ((m.totalCourt || m.courtBalance) + (m.totalShuttle || m.shuttleBalance) + (m.totalSnack || m.snackBalance)), 0).toFixed(0)}</span>
          </div>
        </div>

        {/* ── md ขึ้นไป: ตาราง ── */}
        <div className="hidden @3xl:block overflow-x-auto custom-scrollbar">
        <div className="min-w-[760px]">
        {/* Table header */}
        <div className="grid grid-cols-12 gap-2 px-6 py-3 bg-background text-xs font-bold uppercase tracking-wider text-on-surface/45 border-b border-on-surface/5">
          <div className="col-span-3 flex items-center gap-3">
            {!isReadOnly && (
              <input
                type="checkbox"
                checked={checkedIds.length === sortedMembers.filter(m => m.balance > 0).length && checkedIds.length > 0}
                onChange={(e) => {
                  if (e.target.checked) setCheckedIds(sortedMembers.filter(m => m.balance > 0).map(m => m.id));
                  else setCheckedIds([]);
                }}
                className="w-4 h-4 rounded border-on-surface/10 text-primary focus:ring-primary/20"
              />
            )}
            <span className="cursor-pointer hover:text-primary transition-colors flex items-center gap-1 group/h" onClick={() => handleSort('name')}>
              ชื่อ / ระดับ
              {sortConfig.key === 'name' ? (
                sortConfig.direction === 'asc' ? <ChevronUp size={12} className="text-primary" /> : <ChevronDown size={12} className="text-primary" />
              ) : (
                <ChevronDown size={10} className="opacity-0 group-hover/h:opacity-50" />
              )}
            </span>
          </div>
          <div
            className="col-span-1 text-center cursor-pointer hover:text-primary transition-colors flex items-center justify-center gap-1 group/h"
            onClick={() => handleSort('games')}
          >
            {sortConfig.key === 'games' ? (
              sortConfig.direction === 'asc'
                ? <ChevronUp size={12} className="text-primary shrink-0" />
                : <ChevronDown size={12} className="text-primary shrink-0" />
            ) : (
              <ChevronDown size={10} className="opacity-0 group-hover/h:opacity-50 shrink-0" />
            )}
            <span className={sortConfig.key === 'games' ? 'text-primary' : ''}>เกม</span>
          </div>
          <div className="col-span-2 text-right">ค่าสนาม</div>
          <div className="col-span-2 text-right cursor-pointer hover:text-primary transition-colors flex justify-end items-center gap-1 group/h" onClick={() => handleSort('shuttles')}>
            {sortConfig.key === 'shuttles' ? (
              sortConfig.direction === 'asc' ? <ChevronUp size={12} className="text-primary" /> : <ChevronDown size={12} className="text-primary" />
            ) : (
              <ChevronDown size={10} className="opacity-0 group-hover/h:opacity-50" />
            )}
            ค่าลูก
          </div>
          <div className="col-span-2 text-right">สินค้า</div>
          <div className="col-span-2 text-right text-error font-black cursor-pointer hover:text-error/80 transition-colors flex justify-end items-center gap-1 group/h" onClick={() => handleSort('balance')}>
            {sortConfig.key === 'balance' ? (
              sortConfig.direction === 'asc' ? <ChevronUp size={12} className="text-error" /> : <ChevronDown size={12} className="text-error" />
            ) : (
              <ChevronDown size={10} className="opacity-0 group-hover/h:opacity-50" />
            )}
            ยอดรวม
          </div>
        </div>

        {/* Rows */}
        <div className="divide-y divide-on-surface/5 overflow-y-auto max-h-[60vh] custom-scrollbar">
          {sortedMembers.length === 0 && !isReadOnly && onNewMember && dbSearch.trim() ? (
            <AddFromSearch name={dbSearch.trim()} onAdd={onNewMember} onDone={() => setDbSearch('')} />
          ) : sortedMembers.length === 0 ? (
            <div className="px-6 py-20 text-center space-y-4">
              <div className="w-16 h-16 bg-on-surface/5 rounded-full flex items-center justify-center mx-auto text-on-surface/20">
                <Calendar size={32} />
              </div>
              <div>
                <p className="text-lg font-black text-on-surface/40">วันนี้ไม่ได้มีตีเกม</p>
                <p className="text-xs text-on-surface/20 font-bold uppercase tracking-widest mt-1 mb-6">
                  {isReadOnly ? "ไม่พบประวัติการจองและชำระเงินในห้วงเวลานี้จากเครื่องนี้" : "ยังไม่มีข้อมูลผู้เล่นในวันนี้"}
                </p>
                {isReadOnly && (
                  <button
                    onClick={() => onPullSession(format(viewingSession!.date, 'yyyy-MM-dd'))}
                    disabled={isSyncing}
                    className="mx-auto flex items-center gap-2 px-6 py-3 bg-secondary text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-secondary/20 hover:scale-105 active:scale-95 transition-all disabled:opacity-50"
                  >
                    <Cloud size={16} className={isSyncing ? "animate-pulse" : ""} />
                    {isSyncing ? "กำลังเชื่อมต่อฐานข้อมูล..." : "ดึงประวัติจากฐานข้อมูล"}
                  </button>
                )}
              </div>
            </div>
          ) : sortedMembers.map((m, idx) => {
            const isSettled = m.status === 'paid';
            // isHighlighted = คนที่เลือกด้วยคีย์บอร์ด (ลูกศร) เท่านั้น ไม่ผูกกับเมาส์ hover อีกต่อไป
            // ส่วน hover:/group-hover: ด้านล่างคือ feedback ปกติของเมาส์ แยกกันคนละเรื่อง ไม่ทับกัน
            const isHighlighted = idx === highlightedIndex;
            return (
              <div
                key={m.id}
                ref={el => { rowRefs.current[idx] = el; }}
                onClick={() => setSelectedMemberId(m.id)}
                className={cn(
                  "w-full grid grid-cols-12 gap-3 md:gap-4 px-6 py-5 md:py-6 transition-all text-left group items-center cursor-pointer",
                  isHighlighted ? "border-2 border-primary/40" : "border-2 border-transparent",
                  isSettled
                    ? cn("hover:bg-green-100/50", isHighlighted ? "bg-green-100/50" : "bg-green-100/30")
                    : cn("hover:bg-primary/5", isHighlighted ? "bg-primary/5" : "bg-white")
                )}
              >
                {/* Name + rank */}
                <div className="col-span-3 flex items-center gap-3 min-w-0">
                  {!isReadOnly && m.balance > 0 && (
                    <input
                      type="checkbox"
                      checked={checkedIds.includes(m.id)}
                      onClick={e => e.stopPropagation()}
                      onChange={(e) => {
                        setCheckedIds(prev => e.target.checked ? [...prev, m.id] : prev.filter(id => id !== m.id));
                      }}
                      className="w-4 h-4 rounded border-on-surface/10 text-primary focus:ring-primary/20"
                    />
                  )}
                  <div className="relative group/rank shrink-0">
                    <PlayerBadge zoom rank={m.rank} name={m.name} profile={profiles[m.id]} className={cn('w-10 h-10 rounded-xl text-sm shadow-sm transition-transform group-hover:scale-105', isHighlighted && 'scale-105')} />
                    {!isReadOnly && (
                      <button type="button" onClick={e => { e.stopPropagation(); setRankPickId(m.id); }} aria-label="เปลี่ยนระดับมือ" title="เปลี่ยนระดับมือ" className={cn('absolute rounded-xl', profiles[m.id]?.avatar ? '-top-2 -left-2 w-7 h-7 rounded-full' : 'inset-0')}>
                        <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-white shadow ring-1 ring-on-surface/10 flex items-center justify-center text-[10px]">✎</span>
                      </button>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-col gap-0.5">
                      <p className={cn("font-bold text-sm truncate transition-colors", isSettled ? "text-green-700" : cn("group-hover:text-primary", isHighlighted && "text-primary"))}>
                        {m.name}
                      </p>
                      {m.paidByName && (
                        <p className="text-xs font-semibold text-green-600 flex items-center gap-1">
                          <Check size={9} /> จ่ายโดย {m.paidByName}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn('text-[11px] font-bold px-2 py-0.5 rounded-full transition-all',
                        isSettled ? 'bg-green-500 text-white' :
                          m.status === 'playing' ? 'bg-green-100 text-green-700' :
                            m.status === 'waiting' ? 'bg-secondary/10 text-secondary' : 'bg-on-surface/5 text-on-surface/30')}>
                        {isSettled ? '✓ จ่ายแล้ว' : m.status === 'playing' ? '🏸 เล่น' : m.status === 'waiting' ? '⌛ รอ' : '😴 พักค้าง'}
                      </span>
                      {(m.status === 'resting' || isSettled) && !isReadOnly && (
                        <button
                          onClick={(e) => { e.stopPropagation(); onCheckIn(m.id); }}
                          className="text-[11px] font-bold bg-primary text-white px-2.5 py-0.5 rounded-full hover:scale-105 active:scale-95 transition-transform flex items-center gap-1"
                        >
                          <UserPlus size={10} strokeWidth={3} /> {isSettled ? 'กลับมาตีใหม่' : 'เช็คอิน'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Games */}
                <div className="col-span-1 text-center font-black text-sm text-on-surface/70">
                  {m.gamesPlayed}
                </div>

                {/* Court fee */}
                <div className="col-span-2 text-right font-bold text-sm">
                  <span className={(m.totalCourt || m.courtBalance) > 0 ? 'text-primary' : 'text-on-surface/20'}>
                    {(m.totalCourt || m.courtBalance) > 0 ? `฿${(m.totalCourt || m.courtBalance).toFixed(0)}` : '—'}
                  </span>
                </div>

                {/* Shuttle */}
                <div className="col-span-2 text-right">
                  <div className="flex items-center justify-end gap-2 group/shuttle">
                    <div className="text-right">
                      <p className={cn('font-bold text-sm leading-tight', (m.totalShuttle || m.shuttleBalance) > 0 ? 'text-secondary' : 'text-on-surface/20')}>
                        {(m.totalShuttle || m.shuttleBalance) > 0 ? `฿${(m.totalShuttle || m.shuttleBalance).toFixed(0)}` : '—'}
                      </p>

                    </div>
                  </div>
                </div>

                {/* Snacks */}
                <div 
                  className={cn(
                    "col-span-2 text-right font-bold text-sm h-full flex items-center justify-end transition-colors",
                    (!isReadOnly && !isSettled) ? "hover:bg-tertiary/5 cursor-pointer" : ""
                  )}
                  onClick={(e) => {
                    if (!isReadOnly && !isSettled && productsOn) {
                      e.stopPropagation();
                      setPosTarget(m);
                    }
                  }}
                >
                  <div className="flex items-center justify-end gap-2 px-2 group/snack">
                    <span className={(m.totalSnack || m.snackBalance) > 0 ? 'text-tertiary' : 'text-on-surface/20'}>
                      {(m.totalSnack || m.snackBalance) > 0 ? `฿${(m.totalSnack || m.snackBalance).toFixed(0)}` : '—'}
                    </span>
                    {!isReadOnly && !isSettled && (
                      <button
                        className="p-2.5 rounded-2xl text-tertiary bg-tertiary/10 transition-all shadow-sm shadow-tertiary/10 active:scale-90"
                      >
                        <ShoppingCart size={20} strokeWidth={3} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Total */}
                <div className="col-span-2 text-right font-headline font-black text-xl pr-2 relative group-item">
                  <div className="flex flex-col items-end">
                    <div className="flex items-center gap-2">
                      {!isReadOnly && (
                        <button
                          onClick={(e) => { e.stopPropagation(); onRemove(m.id); }}
                          className={cn("p-1.5 text-on-surface/20 hover:text-error hover:bg-error/10 rounded-lg transition-all opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100", isHighlighted && "opacity-100")}
                          title="ลบออกจากเซสชัน"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                      <span className={cn(
                        isSettled ? "text-green-500" : (m.balance > 0 ? "text-error" : "text-on-surface/20")
                      )}>
                        ฿{((m.totalCourt || m.courtBalance) + (m.totalShuttle || m.shuttleBalance) + (m.totalSnack || m.snackBalance)).toFixed(0)}
                      </span>
                    </div>
                    {isSettled && (
                      <span className="text-[11px] font-bold text-green-500 flex items-center gap-1">
                        <CheckCircle2 size={11} strokeWidth={3} /> ชำระแล้ว
                      </span>
                    )}
                    {!isSettled && m.balance > 0 && (
                      <span className="text-[11px] font-bold text-error">
                        ค้างชำระ
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Table footer totals */}
        <div className="relative">
          {checkedIds.length > 0 && (
            <motion.div
              initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
              className="fixed bottom-24 lg:bottom-6 right-4 sm:right-6 z-40 flex justify-end"
            >
              <button
                onClick={() => {
                  const mainMember = filteredMembers.find(m => m.id === checkedIds[0]);
                  if (mainMember) {
                    setBulkCheckoutInfo({ memberId: mainMember.id, others: checkedIds.slice(1) });
                  }
                }}
                className="bg-primary text-white px-8 py-4 rounded-2xl font-black text-sm shadow-2xl shadow-primary/40 flex items-center gap-3 hover:scale-105 active:scale-95 transition-all"
              >
                <Banknote size={20} /> ชำระเงินที่เลือก ({checkedIds.length} คน)
              </button>
            </motion.div>
          )}
          <div className="grid grid-cols-12 gap-2 px-6 py-5 border-t-2 border-on-surface/5 bg-on-surface/2 font-black text-sm">
            <div className="col-span-4 text-on-surface/40 uppercase tracking-widest text-xs">สรุปยอดรวมวันนี้</div>
            <div className="col-span-2 text-right text-primary">฿{filteredMembers.reduce((a, m) => a + (m.totalCourt || m.courtBalance), 0).toFixed(0)}</div>
            <div className="col-span-2 text-right text-secondary">฿{filteredMembers.reduce((a, m) => a + (m.totalShuttle || m.shuttleBalance), 0).toFixed(0)}</div>
            <div className="col-span-2 text-right text-tertiary">฿{filteredMembers.reduce((a, m) => a + (m.totalSnack || m.snackBalance), 0).toFixed(0)}</div>
            <div className="col-span-2 text-right text-error text-2xl font-headline">฿{filteredMembers.reduce((a, m) => a + ((m.totalCourt || m.courtBalance) + (m.totalShuttle || m.shuttleBalance) + (m.totalSnack || m.snackBalance)), 0).toFixed(0)}</div>
          </div>
        </div>
        </div>
        </div>
      </div>

      {/* ── คอร์ดที่กำลังเล่นอยู่ (ย้อนหลัง = เกมของวันนั้น) ── */}
      <aside className="bg-white rounded-3xl shadow-sm border border-on-surface/5 p-5 space-y-3 xl:sticky xl:top-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-headline font-black text-lg">{isReadOnly ? 'เกมของวันนั้น' : 'สถานะคอร์ท'}</h3>
          {!isReadOnly && <span className="text-xs font-black text-primary bg-primary/10 px-2.5 py-1 rounded-full whitespace-nowrap">ทั้งหมด {courts.length} คอร์ท</span>}
        </div>
        {!isReadOnly && courts.length > 0 && (
          <div className="flex flex-wrap gap-1.5 text-[11px] font-black">
            <span className="px-2.5 py-1 rounded-full bg-green-100 text-green-700">กำลังเล่น {courtCounts.playing}</span>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-700">กำลังจัด {courtCounts.preparing}</span>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">ว่าง {courtCounts.empty}</span>
          </div>
        )}
        {isReadOnly ? (
          recentGames.length === 0 ? (
            <p className="text-sm text-on-surface/40 py-8 text-center">ไม่มีเกมในวันนั้น</p>
          ) : recentGames.map(g => {
            const names = g.players.map(p => p.name);
            const half = Math.ceil(names.length / 2);
            return (
              <div key={g.id} className="rounded-2xl border border-on-surface/8 p-3 flex items-center gap-3">
                <span className="text-sm font-black w-12 shrink-0">{format(g.playedAt, 'HH:mm')}</span>
                <span className="px-2.5 py-1 rounded-full bg-primary text-white text-[11px] font-black shrink-0">{g.courtName}</span>
                <div className="flex-1 min-w-0 text-xs font-bold leading-snug">
                  <p className="truncate">{names.slice(0, half).join(' / ')}</p>
                  <p className="truncate">{names.slice(half).join(' / ')}</p>
                </div>
              </div>
            );
          })
        ) : courts.length === 0 ? (
          <p className="text-sm text-on-surface/40 py-8 text-center">ยังไม่มีคอร์ท — เพิ่มได้ที่หน้า "จัดคอร์ท"</p>
        ) : courts.map(c => {
          const st = courtState(c);
          const names = c.players.map(id => (id ? currentMembers.find(m => m.id === id)?.name : null) || '—');
          const filled = c.players.filter(Boolean).length;
          const half = Math.ceil(names.length / 2);
          const mins = st === 'playing' && c.startTime ? Math.max(0, Math.floor((nowTick - c.startTime) / 60000)) : null;
          const tone = st === 'playing'
            ? { card: 'border-green-500/30 bg-green-50/60 hover:border-green-500/60 hover:bg-green-50', chip: 'bg-green-600 text-white', text: 'text-green-700', label: 'กำลังเล่น' }
            : st === 'preparing'
              ? { card: 'border-amber-400/40 bg-amber-50/60 hover:border-amber-400/70 hover:bg-amber-50', chip: 'bg-amber-500 text-white', text: 'text-amber-700', label: `กำลังจัด ${filled}/4` }
              : { card: 'border-on-surface/10 bg-slate-50 hover:border-on-surface/25 hover:bg-white', chip: 'bg-slate-400 text-white', text: 'text-slate-500', label: 'ว่าง' };
          return (
            <button key={c.id} type="button" onClick={() => onOpenCourt?.(c.id)} disabled={!onOpenCourt}
              className={cn('w-full text-left rounded-2xl border p-3 space-y-2 transition-all hover:shadow-md active:scale-[0.99] disabled:cursor-default', tone.card)}>
              <div className="flex items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-full bg-primary text-white text-xs font-black">{c.name}</span>
                <span className={cn('px-2.5 py-1 rounded-full text-[11px] font-black', tone.chip)}>{tone.label}</span>
              </div>
              {st === 'empty' ? (
                <p className="text-xs font-semibold text-on-surface/40">ยังไม่มีผู้เล่น — พร้อมให้จัดคน</p>
              ) : (
                <div className="text-sm font-bold leading-snug">
                  <p className="truncate">{names.slice(0, half).join(' / ')}</p>
                  <p className="text-[11px] font-black text-on-surface/30 my-0.5">VS</p>
                  <p className="truncate">{names.slice(half).join(' / ')}</p>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                {mins !== null
                  ? <span className={cn('flex items-center gap-1 text-xs font-bold', tone.text)}><Clock size={12} /> เล่นมาแล้ว {mins} นาที</span>
                  : <span />}
                {onOpenCourt && <span className={cn('flex items-center gap-0.5 text-[11px] font-black', tone.text)}>{st === 'empty' ? 'จัดคนลงคอร์ทนี้' : 'เปิดคอร์ทนี้'} <ChevronRight size={13} /></span>}
              </div>
            </button>
          );
        })}
      </aside>
      </div>

      {/* ── สรุปรายวัน ── */}
      <div className="rounded-3xl bg-white border border-on-surface/5 shadow-sm px-5 py-4 flex flex-wrap items-center gap-x-8 gap-y-3">
        <div className="flex items-center gap-3 mr-auto">
          <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center"><BarChart3 size={22} /></div>
          <div>
            <p className="font-headline font-black leading-tight">สรุปวันนี้{isReadOnly && viewingSession ? ` (${format(viewingSession.date, 'd/M/yyyy')})` : ''}</p>
            <p className="text-xs text-on-surface/50">ข้อมูลอัปเดตแบบเรียลไทม์</p>
          </div>
        </div>
        {[
          ['เกมทั้งหมด', totalGames], ['ลูกแบดทั้งหมด', totalShuttles.toFixed(0)], ['ผู้เล่นทั้งหมด', currentMembers.length],
          ['ยอดเก็บจากลูกค้า', '฿' + totalRevenue.toLocaleString()], ['ยอดขายสินค้า', '฿' + totalSnacks.toLocaleString()],
        ].map(([l, v]) => (
          <div key={l as string} className="text-center">
            <p className="font-headline font-black text-xl leading-tight">{v}</p>
            <p className="text-[11px] font-semibold text-on-surface/50">{l}</p>
          </div>
        ))}
      </div>

      {rankPickId && (() => {
        const rm = members.find(x => x.id === rankPickId);
        return rm ? <RankPickerModal title={`ระดับมือของ ${rm.name}`} current={rm.rank} onPick={r => { onUpdateRank(rm.id, r); setRankPickId(null); }} onClose={() => setRankPickId(null)} /> : null;
      })()}

      {showPayQr && <PromptPayModal promptPay={promptPay} onChange={onChangePromptPay} canEdit={canEditPromptPay} onClose={() => setShowPayQr(false)} />}

      {showBillCard && (
        <div className="fixed inset-0 z-[200] bg-black/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4" onClick={() => setShowBillCard(false)}>
          <div className="relative bg-white rounded-[2rem] w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6 shadow-2xl space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-headline font-black text-lg">🧾 การ์ดสรุปบิลเซสชัน</h3>
              <button onClick={() => setShowBillCard(false)} aria-label="ปิด" className="p-2 rounded-full text-on-surface/40 hover:bg-background"><X size={18} /></button>
            </div>

            <div ref={billCardRef} className="rounded-[1.75rem] p-5 space-y-4 border border-sky-200/80" style={{ background: 'linear-gradient(160deg,#eaf3ff,#ffffff 55%,#ecfdf5)' }}>
              <div className="text-center space-y-0.5">
                <p className="text-[11px] font-black tracking-widest text-primary/70">SMASHPANG · {format(billSessionDate, 'dd/MM/yyyy HH:mm น.')}</p>
                <h4 className="font-headline font-black text-2xl text-primary">{groupName || 'สรุปบิลก๊วนแบดมินตัน'}</h4>
                <p className="text-xs font-bold text-on-surface/50">{todayPlayers.length} ผู้เล่น · {totalGames} เกม</p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-white/90 border border-primary/10 py-2.5 px-2">
                  <p className="text-[10px] font-bold text-on-surface/45">ยอดรวม</p>
                  <p className="font-headline font-black text-lg text-primary">฿{totalRevenue.toLocaleString()}</p>
                </div>
                <div className="rounded-2xl bg-white/90 border border-emerald-200 py-2.5 px-2">
                  <p className="text-[10px] font-bold text-emerald-700/70">รับแล้ว</p>
                  <p className="font-headline font-black text-lg text-emerald-600">฿{totalPaid.toLocaleString()}</p>
                </div>
                <div className="rounded-2xl bg-white/90 border border-red-200 py-2.5 px-2">
                  <p className="text-[10px] font-bold text-error/70">ค้างชำระ</p>
                  <p className="font-headline font-black text-lg text-error">฿{totalPending.toLocaleString()}</p>
                </div>
              </div>

              {pendingBillMembers.length === 0 ? (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 py-4 text-center">
                  <p className="font-black text-sm text-emerald-700">✅ ทุกคนชำระครบแล้ว!</p>
                </div>
              ) : (
                <div className="rounded-2xl bg-white/95 border border-on-surface/8 p-3 space-y-1.5">
                  <p className="text-[11px] font-black text-error">⏳ รายการค้างชำระ ({pendingBillMembers.length} คน)</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {pendingBillMembers.map(m => (
                      <div key={m.id} className="flex items-center justify-between gap-2 rounded-xl bg-background px-2.5 py-1.5 text-xs font-bold">
                        <span className="truncate">{m.name} <span className="text-on-surface/40">({m.rank})</span></span>
                        <span className="font-black text-error shrink-0">฿{m.balance.toFixed(0)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {hasPromptPay && (
                <div className="flex flex-col items-center pt-1">
                  <PromptPayQR id={promptPay!.id} name={promptPay!.name} size={140} />
                </div>
              )}

              <p className="text-center text-[11px] font-bold text-primary/55 pt-1">🏸 จัดระบบโดย SmashPang · {appHostLabel()}</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button type="button" onClick={handleSaveBillPng} disabled={exportingBill}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-primary text-white font-black text-sm shadow-lg shadow-primary/20 disabled:opacity-50">
                <ImageDown size={16} /> {exportingBill ? 'กำลังสร้างรูป...' : 'บันทึกเป็นรูป (PNG)'}
              </button>
              <button type="button" onClick={handleCopyBill}
                className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#06C755]/10 text-[#059642] border border-[#06C755]/25 font-black text-sm">
                {copiedBill ? <><Check size={16} /> คัดลอกแล้ว!</> : <><Share2 size={16} /> คัดลอกลง LINE</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Checkout Modal ── */}
      <AnimatePresence>
        {activeCheckoutMember && (
          <CheckoutModal
            promptPay={promptPayOn ? promptPay : undefined}
            member={activeCheckoutMember}
            initialOthers={activeCheckoutOthers}
            gameHistory={currentGames}
            otherMembers={currentMembers}
            paymentHistory={currentPayments}
            onUpdateRank={onUpdateRank}
            onRemoveSnack={onRemoveSnack}
            onUpdateSnackPrice={onUpdateSnackPrice}
            isReadOnly={isReadOnly}
            onPay={(amount, otherIds) => {
              onProcessPayment(activeCheckoutMember.id, amount, 'Cash', otherIds);
              setSelectedMemberId(null);
              setBulkCheckoutInfo(null);
              setCheckedIds([]);
            }}
            onReOpen={onReOpen}
            onClose={() => {
              setSelectedMemberId(null);
              setBulkCheckoutInfo(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
