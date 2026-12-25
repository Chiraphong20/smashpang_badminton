import React, { useEffect, useRef, useState } from 'react';
import { Ico } from './Ico';
import { ShuttleIcon } from './ShuttleIcon';
import { format } from 'date-fns';
import { Check, ImageDown, Share2, SlidersHorizontal, X, CalendarDays, CheckCircle2, Clock, Plus, Users } from 'lucide-react';
import { cn } from '../lib/utils';
import { Member, MODE_LABELS, SessionMode } from '../types';
import { rankLabel } from '../lib/ranks';
import { PromptPayQR } from './PromptPayQR';
import { parsePromptPayId } from '../lib/promptpay';
import { appHostLabel, copyText, downloadElementPng, formatBillText } from '../lib/share';
import { useModalHotkeys } from '../hooks/useModalHotkeys';

interface CardVisibility {
  showTotal: boolean;
  showPaid: boolean;
  showPendingTotal: boolean;
  showPendingList: boolean;
  showQr: boolean;
  showMascot: boolean;
}

const DEFAULT_VISIBILITY: CardVisibility = {
  showTotal: true,
  showPaid: true,
  showPendingTotal: true,
  showPendingList: true,
  showQr: true,
  showMascot: true,
};

const STORAGE_KEY = 'sp_bill_card_opts';

function loadVisibility(): CardVisibility {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        showTotal: raw.showTotal !== false,
        showPaid: raw.showPaid !== false,
        showPendingTotal: raw.showPendingTotal !== false,
        showPendingList: raw.showPendingList !== false,
        showQr: raw.showQr !== false,
        showMascot: raw.showMascot !== false,
      };
    }
  } catch { /* ignore storage errors */ }
  return DEFAULT_VISIBILITY;
}

interface Props {
  groupName?: string;
  sessionDate: Date;
  mode?: SessionMode;
  members: Member[];
  todayPlayerCount: number;
  totalGames: number;
  totalRevenue: number;
  totalPaid: number;
  totalPending: number;
  pendingMembers: Member[];
  promptPay?: { id: string; name: string };
  promptPayOn: boolean;
  canEditPromptPay: boolean;
  onChangePromptPay?: (v: { id: string; name: string }) => void;
  onClose: () => void;
}

export function BillShareModal({
  groupName,
  sessionDate,
  mode,
  members,
  todayPlayerCount,
  totalGames,
  totalRevenue,
  totalPaid,
  totalPending,
  pendingMembers,
  promptPay,
  promptPayOn,
  canEditPromptPay,
  onChangePromptPay,
  onClose,
}: Props) {
  const billCardRef = useRef<HTMLDivElement>(null);
  const [vis, setVis] = useState<CardVisibility>(loadVisibility);
  const [accountName, setAccountName] = useState(promptPay?.name || '');
  const [savedNameFlash, setSavedNameFlash] = useState(false);
  const [copiedBill, setCopiedBill] = useState(false);
  const [exportingBill, setExportingBill] = useState(false);

  useModalHotkeys({ onClose });

  useEffect(() => {
    setAccountName(promptPay?.name || '');
  }, [promptPay?.name]);

  const toggle = (key: keyof CardVisibility) => {
    setVis(prev => {
      const next = { ...prev, [key]: !prev[key] };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const hasPromptPay = !!(promptPayOn && promptPay?.id && parsePromptPayId(promptPay.id));
  const paidCount = members.filter(m => m.status === 'paid').length;
  const trimmedAccountName = accountName.trim();
  const canSaveAccountName =
    hasPromptPay &&
    canEditPromptPay &&
    !!onChangePromptPay &&
    trimmedAccountName !== (promptPay?.name || '').trim();

  const handleSaveAccountName = () => {
    if (!hasPromptPay || !onChangePromptPay) return;
    onChangePromptPay({ id: promptPay!.id, name: trimmedAccountName });
    setSavedNameFlash(true);
    setTimeout(() => setSavedNameFlash(false), 1800);
  };

  const handleCopyBill = async () => {
    const text = formatBillText({
      groupName,
      members,
      promptPay: hasPromptPay ? { id: promptPay!.id, name: trimmedAccountName } : undefined,
      totalPaid,
      date: sessionDate,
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
      await downloadElementPng(
        billCardRef.current,
        `smashpang-bill-${groupName || 'session'}.png`,
        '#eef4ff'
      );
    } catch {
      alert('บันทึกรูปไม่สำเร็จ ลองใหม่อีกครั้ง');
    }
    setExportingBill(false);
  };

  const statCards = [
    vis.showTotal && {
      key: 'total',
      label: 'ยอดรวมทั้งหมด',
      value: `฿${totalRevenue.toLocaleString()}`,
      sub: `${todayPlayerCount} คน`,
      box: 'bg-white border-indigo-100',
      labelCls: 'text-[#1b2a6b]/60',
      valueCls: 'text-[#1b2a6b]',
      bar: 'bg-[#1b2a6b]',
    },
    vis.showPaid && {
      key: 'paid',
      label: 'ยอดจ่ายแล้ว',
      value: `฿${totalPaid.toLocaleString()}`,
      sub: `${paidCount} คน`,
      box: 'bg-white border-emerald-200',
      labelCls: 'text-emerald-700/75',
      valueCls: 'text-emerald-600',
      bar: 'bg-emerald-500',
    },
    vis.showPendingTotal && {
      key: 'pending',
      label: 'ยอดค้างชำระ',
      value: `฿${totalPending.toLocaleString()}`,
      sub: `${pendingMembers.length} คน`,
      box: 'bg-white border-rose-200',
      labelCls: 'text-rose-700/75',
      valueCls: 'text-rose-600',
      bar: 'bg-rose-500',
    },
  ].filter(Boolean) as {
    key: string;
    label: string;
    value: string;
    sub: string;
    box: string;
    labelCls: string;
    valueCls: string;
    bar: string;
  }[];

  const toggleItems: { key: keyof CardVisibility; label: string; show?: boolean }[] = [
    { key: 'showTotal', label: 'ยอดรวมทั้งหมด' },
    { key: 'showPaid', label: 'ยอดจ่ายแล้ว' },
    { key: 'showPendingTotal', label: 'ยอดค้าง' },
    { key: 'showPendingList', label: 'ลูกค้าที่ค้าง' },
    { key: 'showQr', label: 'QR พร้อมเพย์', show: hasPromptPay },
    { key: 'showMascot', label: 'มาสคอต' },
  ];

  return (
    <div
      className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative bg-white rounded-[2rem] w-full max-w-xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-on-surface/8 shrink-0">
          <div>
            <h3 className="font-headline font-black text-lg leading-tight">การ์ดสรุปบิลเซสชัน</h3>
            <p className="text-xs font-semibold text-on-surface/45">ปรับการ์ดที่ต้องการแสดงก่อนบันทึกรูปส่งเข้า LINE</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="p-2 rounded-full text-on-surface/40 hover:bg-background hover:text-on-surface transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Controls + Card Preview */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar bg-slate-50/70">
          {/* Card Customization Controls */}
          <div className="bg-white rounded-2xl border border-on-surface/8 p-3.5 space-y-3 shadow-sm">
            <div className="flex items-center gap-1.5 text-xs font-black text-on-surface/65">
              <SlidersHorizontal size={14} className="text-primary" />
              <span>เลือกส่วนที่แสดงในการ์ด</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {toggleItems
                .filter(t => t.show !== false)
                .map(t => {
                  const active = vis[t.key];
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => toggle(t.key)}
                      aria-pressed={active}
                      className={cn(
                        'px-3 py-1.5 rounded-full text-xs font-black border transition-all flex items-center gap-1.5',
                        active
                          ? 'bg-primary text-white border-primary shadow-sm'
                          : 'bg-background text-on-surface/50 border-on-surface/10 hover:border-primary/30'
                      )}
                    >
                      <span>{active ? <Ico i={Check} /> : <Ico i={Plus} />}</span>
                      <span>{t.label}</span>
                    </button>
                  );
                })}
            </div>

            {hasPromptPay && (
              <div className="pt-2 border-t border-on-surface/8 space-y-1.5">
                <label className="block text-[11px] font-black text-on-surface/55">
                  ชื่อบัญชีที่แสดงใต้ QR พร้อมเพย์
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={40}
                    value={accountName}
                    onChange={e => setAccountName(e.target.value)}
                    placeholder="เช่น บัญชี ก๊วนแบดวันอังคาร"
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-background border border-on-surface/10 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/25"
                  />
                  {canSaveAccountName && (
                    <button
                      type="button"
                      onClick={handleSaveAccountName}
                      className="shrink-0 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black hover:bg-emerald-500 active:scale-95 transition-all"
                    >
                      บันทึกถาวร
                    </button>
                  )}
                  {savedNameFlash && (
                    <span className="shrink-0 text-xs font-black text-emerald-600"><Ico i={Check} /> บันทึกแล้ว</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Exportable PNG Card */}
          <div
            ref={billCardRef}
            className="rounded-[1.75rem] overflow-hidden shadow-lg border border-sky-200/80"
            style={{ background: 'linear-gradient(180deg, #eef4ff 0%, #f8fafc 55%, #ecfdf5 100%)' }}
          >
            {/* Hero Banner with Mascot */}
            <div
              className="relative px-5 pt-5 pb-4 text-white overflow-hidden"
              style={{ background: 'linear-gradient(135deg, #1b2a6b 0%, #243b94 60%, #0f4c81 100%)' }}
            >
              {/* Subtle decorative court circles */}
              <div
                className="absolute -right-8 -top-8 w-36 h-36 rounded-full opacity-15 pointer-events-none"
                style={{ background: 'radial-gradient(circle, #7ac70c 0%, transparent 70%)' }}
              />
              <div
                className="absolute left-1/3 -bottom-10 w-44 h-20 rounded-full opacity-10 pointer-events-none"
                style={{ background: '#38bdf8' }}
              />

              <div className="relative flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#7ac70c] text-[#111c4e] text-[10px] font-black tracking-wide">
                      <Ico i={ShuttleIcon} /> SMASHPANG
                    </span>
                    {mode && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/15 text-white/90 text-[10px] font-bold">
                        โหมด{MODE_LABELS[mode]}
                      </span>
                    )}
                  </div>

                  <h4 className="font-headline font-black text-xl sm:text-2xl leading-snug break-words">
                    {groupName || 'สรุปบิลก๊วนแบดมินตัน'}
                  </h4>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-semibold text-white/75">
                    <span><Ico i={CalendarDays} /> {format(sessionDate, 'dd/MM/yyyy · HH:mm น.')}</span>
                    <span>•</span>
                    <span><Ico i={Users} /> {todayPlayerCount} คน · {totalGames} เกม</span>
                  </div>
                </div>

                {vis.showMascot && (
                  <div className="shrink-0 relative">
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white/12 border border-white/20 flex items-center justify-center p-1 shadow-inner">
                      <img
                        src="/mascot-racket.webp"
                        alt="SmashPang Mascot"
                        draggable={false}
                        className="w-full h-full object-contain drop-shadow-md"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Card Content Body */}
            <div className="p-4 sm:p-5 space-y-3.5">
              {/* Toggleable Stat Cards */}
              {statCards.length > 0 && (
                <div
                  className={cn(
                    'grid gap-2.5',
                    statCards.length === 1
                      ? 'grid-cols-1'
                      : statCards.length === 2
                        ? 'grid-cols-2'
                        : 'grid-cols-3'
                  )}
                >
                  {statCards.map(s => (
                    <div
                      key={s.key}
                      className={cn('rounded-2xl border p-3 text-center shadow-sm relative overflow-hidden', s.box)}
                    >
                      <div className={cn('absolute top-0 inset-x-0 h-1', s.bar)} />
                      <p className={cn('text-[11px] font-bold pt-0.5', s.labelCls)}>{s.label}</p>
                      <p className={cn('font-headline font-black text-xl sm:text-2xl tabular-nums leading-tight mt-0.5', s.valueCls)}>
                        {s.value}
                      </p>
                      <p className="text-[10px] font-bold text-on-surface/40 mt-0.5">{s.sub}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Toggleable Pending Members Card */}
              {vis.showPendingList && (
                pendingMembers.length === 0 ? (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 py-3.5 px-4 flex items-center justify-center gap-2 shadow-sm">
                    <CheckCircle2 size={20} className="text-emerald-600" />
                    <p className="font-black text-sm text-emerald-700">ทุกคนชำระครบเรียบร้อยแล้ว!</p>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white border border-rose-100 p-3.5 space-y-2.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-black text-rose-600 flex items-center gap-1.5">
                        <Clock size={14} />
                        <span>ลูกค้าที่ค้างชำระ ({pendingMembers.length} คน)</span>
                      </p>
                      <span className="text-[11px] font-black text-rose-600/80 tabular-nums">
                        รวม ฿{totalPending.toLocaleString()}
                      </span>
                    </div>
                    <div
                      className={cn(
                        'grid gap-1.5',
                        pendingMembers.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                      )}
                    >
                      {pendingMembers.map(m => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-rose-50/50 border border-rose-100/80 px-3 py-2 text-xs font-bold"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="px-1.5 py-0.5 rounded-md bg-white border border-on-surface/10 text-[10px] font-black text-on-surface/65 shrink-0">
                              {rankLabel(m.rank)}
                            </span>
                            <span className="truncate text-on-surface/85">{m.name}</span>
                          </div>
                          <span className="font-headline font-black text-sm text-rose-600 shrink-0 tabular-nums">
                            ฿{m.balance.toFixed(0)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              )}

              {/* Toggleable PromptPay QR Section */}
              {vis.showQr && hasPromptPay && (
                <div className="rounded-2xl bg-white border border-sky-100 p-4 shadow-sm flex flex-col items-center gap-2">
                  <PromptPayQR id={promptPay!.id} name={trimmedAccountName} size={145} />
                  <p className="text-[11px] font-bold text-on-surface/45 text-center">
                    สแกนโอนแล้วส่งสลิปในแชทกลุ่มได้เลย
                  </p>
                </div>
              )}

              {/* Card Footer Branding */}
              <div className="flex items-center justify-between gap-2 pt-1 text-[11px] font-bold text-[#1b2a6b]/55">
                <span><Ico i={ShuttleIcon} /> จัดระบบก๊วนโดย SmashPang</span>
                <span>{appHostLabel()}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Modal Footer Actions */}
        <div className="grid grid-cols-2 gap-2.5 px-4 sm:px-5 py-3.5 border-t border-on-surface/8 bg-white shrink-0">
          <button
            type="button"
            onClick={handleSaveBillPng}
            disabled={exportingBill}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-primary text-white font-black text-sm shadow-lg shadow-primary/20 hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-50"
          >
            <ImageDown size={16} />
            {exportingBill ? 'กำลังสร้างรูป...' : 'บันทึกเป็นรูป (PNG)'}
          </button>
          <button
            type="button"
            onClick={handleCopyBill}
            className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#06C755]/10 text-[#059642] border border-[#06C755]/25 font-black text-sm hover:bg-[#06C755]/15 active:scale-[0.99] transition-all"
          >
            {copiedBill ? <><Check size={16} /> คัดลอกแล้ว!</> : <><Share2 size={16} /> คัดลอกลง LINE</>}
          </button>
        </div>
      </div>
    </div>
  );
}
