import React, { useEffect, useMemo, useState } from 'react';
import { Check, GitMerge, Search, Sparkles, Users, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { GameRecord, Member, PlayerProfile, Rank, RANKS, SessionRecord } from '../types';
import { isRankActive, rankLabel } from '../lib/ranks';
import { PlayerBadge } from './Avatar';
import { findDuplicateClusters } from '../lib/mergeMembers';
import { useModalHotkeys } from '../hooks/useModalHotkeys';

interface Props {
  members: Member[];
  gameHistory: GameRecord[];
  sessionHistory: SessionRecord[];
  profiles: Record<string, PlayerProfile>;
  initialIds?: string[];
  onMerge: (targetId: string, sourceIds: string[], finalName: string, finalRank: Rank) => Promise<boolean>;
  onClose: () => void;
}

export function MergeMembersModal({
  members,
  gameHistory,
  sessionHistory,
  profiles,
  initialIds = [],
  onMerge,
  onClose,
}: Props) {
  const [pickedIds, setPickedIds] = useState<string[]>(() =>
    initialIds.filter(id => members.some(m => m.id === id))
  );
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  // นับเกมสะสมทั้งหมด (วันนี้ + ย้อนหลัง) ต่อสมาชิกแต่ละคน เพื่อช่วยเลือก "ตัวหลัก" ได้แม่นยำ
  const statsById = useMemo(() => {
    const map = new Map<string, { totalGames: number; days: number }>();
    const add = (id: string, dateKey: number) => {
      const cur = map.get(id) || { totalGames: 0, days: 0 };
      cur.totalGames += 1;
      map.set(id, cur);
    };
    const daySets = new Map<string, Set<number>>();
    for (const g of gameHistory) {
      const d = Math.floor(g.playedAt / 86400000);
      for (const p of g.players) {
        add(p.id, d);
        if (!daySets.has(p.id)) daySets.set(p.id, new Set());
        daySets.get(p.id)!.add(d);
      }
    }
    for (const s of sessionHistory) {
      const d = Math.floor(s.date / 86400000);
      for (const g of s.gameHistory || []) {
        for (const p of g.players) {
          add(p.id, d);
          if (!daySets.has(p.id)) daySets.set(p.id, new Set());
          daySets.get(p.id)!.add(d);
        }
      }
    }
    daySets.forEach((set, id) => {
      const cur = map.get(id);
      if (cur) cur.days = set.size;
    });
    return map;
  }, [gameHistory, sessionHistory]);

  const duplicateClusters = useMemo(() => findDuplicateClusters(members), [members]);

  const pickedMembers = useMemo(
    () => members.filter(m => pickedIds.includes(m.id)),
    [members, pickedIds]
  );

  // เลือกตัวหลักอัตโนมัติ: มีรูป > เกมสะสมเยอะสุด > มีระดับมือ > มาก่อน
  const pickBestTargetId = (list: Member[]) => {
    if (list.length === 0) return '';
    return [...list].sort((a, b) => {
      const score = (m: Member) =>
        (profiles[m.id]?.avatar ? 10000 : 0) +
        (statsById.get(m.id)?.totalGames || 0) * 10 +
        (m.rank !== '?' ? 5 : 0) +
        (m.gamesPlayed || 0);
      return score(b) - score(a);
    })[0].id;
  };

  const [targetId, setTargetId] = useState<string>(() => pickBestTargetId(pickedMembers));
  const [finalName, setFinalName] = useState<string>('');
  const [finalRank, setFinalRank] = useState<Rank>('?');

  // อัปเดต targetId / ชื่อ / ระดับมือ เมื่อชุดรายชื่อที่เลือกเปลี่ยน
  useEffect(() => {
    if (pickedMembers.length === 0) {
      setTargetId('');
      setFinalName('');
      setFinalRank('?');
      return;
    }
    const curTarget = pickedMembers.find(m => m.id === targetId) || pickedMembers.find(m => m.id === pickBestTargetId(pickedMembers))!;
    if (curTarget.id !== targetId) {
      setTargetId(curTarget.id);
    }
  }, [pickedMembers, targetId]);

  useEffect(() => {
    const t = pickedMembers.find(m => m.id === targetId);
    if (!t) return;
    setFinalName(t.name);
    const firstValidRank = pickedMembers.find(m => m.rank !== '?')?.rank || '?';
    setFinalRank(t.rank !== '?' ? t.rank : firstValidRank);
  }, [targetId, pickedIds.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  useModalHotkeys({ onClose: () => { if (!busy) onClose(); } });

  const togglePick = (id: string) => {
    setPickedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? members.filter(
          m =>
            m.name.toLowerCase().includes(q) ||
            (profiles[m.id]?.nickname || '').toLowerCase().includes(q)
        )
      : members;
    // คนที่ถูกเลือกอยู่ขึ้นบนสุด
    return [...list].sort((a, b) => {
      const pa = pickedIds.includes(a.id) ? 0 : 1;
      const pb = pickedIds.includes(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return a.name.localeCompare(b.name, 'th');
    });
  }, [members, profiles, query, pickedIds]);

  const sourceIds = pickedIds.filter(id => id !== targetId);
  const canSubmit = pickedMembers.length >= 2 && !!targetId && sourceIds.length > 0 && finalName.trim().length > 0 && !busy;

  const combinedTodayGames = pickedMembers.reduce((s, m) => s + (m.gamesPlayed || 0), 0);
  const combinedHistoryGames = pickedMembers.reduce((s, m) => s + (statsById.get(m.id)?.totalGames || 0), 0);
  const combinedBalance = pickedMembers.reduce((s, m) => s + (m.balance || 0), 0);

  const handleConfirm = async () => {
    if (!canSubmit) return;
    setBusy(true);
    const ok = await onMerge(targetId, sourceIds, finalName.trim(), finalRank);
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[260] bg-black/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
      onClick={() => { if (!busy) onClose(); }}
    >
      <div
        className="relative bg-white rounded-[2rem] w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-on-surface/8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <GitMerge size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="font-headline font-black text-lg leading-tight">รวมสมาชิกซ้ำเป็นคนเดียวกัน</h3>
              <p className="text-xs font-semibold text-on-surface/45">
                รวมประวัติเกม สถิติ ยอดเงิน และโปรไฟล์เข้าด้วยกันโดยไม่เสียข้อมูล
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="ปิด"
            className="p-2 rounded-full text-on-surface/40 hover:bg-background hover:text-on-surface transition-colors disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-5 custom-scrollbar">
          {/* 1. กลุ่มชื่อคล้ายที่แนะนำ */}
          {duplicateClusters.length > 0 && (
            <section className="rounded-2xl bg-amber-50/80 border border-amber-200 p-3.5 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-black text-amber-800">
                <Sparkles size={14} className="text-amber-600" />
                <span>พบรายชื่อที่คล้ายกัน ({duplicateClusters.length} กลุ่ม) — แตะเพื่อเลือกมารวมได้เลย</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {duplicateClusters.map((cluster, idx) => {
                  const isCurrent =
                    cluster.length === pickedIds.length &&
                    cluster.every(m => pickedIds.includes(m.id));
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setPickedIds(cluster.map(m => m.id))}
                      className={cn(
                        'px-3 py-1.5 rounded-xl text-xs font-bold border transition-all text-left',
                        isCurrent
                          ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                          : 'bg-white text-amber-900 border-amber-200 hover:border-amber-400'
                      )}
                    >
                      {cluster.map(m => `${m.name}${m.rank !== '?' ? ` (${rankLabel(m.rank)})` : ''}`).join(' + ')}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 2. เลือกรายชื่อที่จะรวม (อย่างน้อย 2 คน) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-black text-on-surface/65 flex items-center gap-1.5">
                <Users size={14} className="text-primary" />
                <span>1. เลือกรายชื่อที่ซ้ำกัน ({pickedIds.length} คนที่เลือก)</span>
              </p>
              {pickedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPickedIds([])}
                  className="text-xs font-bold text-on-surface/45 hover:text-error"
                >
                  ล้างที่เลือก
                </button>
              )}
            </div>

            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface/35" />
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อหรือชื่อเล่นเพื่อเลือกเพิ่ม..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-background border border-on-surface/10 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="max-h-48 overflow-y-auto rounded-2xl border border-on-surface/10 divide-y divide-on-surface/5 custom-scrollbar">
              {filteredList.length === 0 ? (
                <p className="py-6 text-center text-xs font-bold text-on-surface/35">ไม่พบรายชื่อ</p>
              ) : (
                filteredList.map(m => {
                  const on = pickedIds.includes(m.id);
                  const st = statsById.get(m.id);
                  const pr = profiles[m.id];
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => togglePick(m.id)}
                      className={cn(
                        'w-full flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors',
                        on ? 'bg-primary/8' : 'hover:bg-background'
                      )}
                    >
                      <span
                        className={cn(
                          'w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0',
                          on ? 'bg-primary border-primary text-white' : 'border-on-surface/20 bg-white'
                        )}
                      >
                        {on && <Check size={12} strokeWidth={4} />}
                      </span>
                      <PlayerBadge rank={m.rank} name={m.name} profile={pr} className="w-9 h-9 rounded-xl text-xs shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm truncate">
                          {m.name}
                          {pr?.nickname && <span className="ml-1.5 text-xs font-semibold text-on-surface/45">“{pr.nickname}”</span>}
                        </p>
                        <p className="text-[11px] font-semibold text-on-surface/45">
                          ระดับ {m.rank} · สถิติ {st?.totalGames || 0} เกม
                          {m.gamesPlayed > 0 && ` · วันนี้ ${m.gamesPlayed} เกม`}
                          {m.balance > 0 && <span className="text-error font-bold"> · ค้าง ฿{m.balance.toFixed(0)}</span>}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          {/* 3. เลือกตัวหลัก + แก้ชื่อ/ระดับมือสุดท้าย */}
          {pickedMembers.length >= 2 && (
            <section className="rounded-2xl border-2 border-primary/20 bg-primary/[0.03] p-4 space-y-3.5">
              <p className="text-xs font-black text-primary">2. เลือกว่าจะเก็บข้อมูลของใครเป็น "ตัวหลัก"</p>

              <div className="grid sm:grid-cols-2 gap-2">
                {pickedMembers.map(m => {
                  const isMain = m.id === targetId;
                  const st = statsById.get(m.id);
                  const pr = profiles[m.id];
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTargetId(m.id)}
                      className={cn(
                        'flex items-center gap-2.5 p-3 rounded-xl border-2 text-left transition-all',
                        isMain
                          ? 'bg-white border-primary shadow-sm'
                          : 'bg-white/60 border-on-surface/10 hover:border-primary/40'
                      )}
                    >
                      <span
                        className={cn(
                          'w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0',
                          isMain ? 'border-primary bg-primary' : 'border-on-surface/25'
                        )}
                      >
                        {isMain && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <PlayerBadge rank={m.rank} name={m.name} profile={pr} className="w-9 h-9 rounded-xl text-xs shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="font-black text-sm truncate">
                          {m.name} {isMain && <span className="text-[10px] text-primary">(หลัก)</span>}
                        </p>
                        <p className="text-[11px] font-semibold text-on-surface/50">
                          {m.rank} · {st?.totalGames || 0} เกมสะสม
                          {pr?.avatar ? ' · มีรูป' : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid sm:grid-cols-3 gap-2.5 pt-1">
                <label className="sm:col-span-2 space-y-1">
                  <span className="text-[11px] font-black text-on-surface/55">ชื่อหลังรวม</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={finalName}
                    onChange={e => setFinalName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-on-surface/10 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/25"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-black text-on-surface/55">ระดับมือหลังรวม</span>
                  <select
                    value={finalRank}
                    onChange={e => setFinalRank(e.target.value as Rank)}
                    className="w-full px-3 py-2.5 rounded-xl bg-white border border-on-surface/10 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-primary/25"
                  >
                    <option value="?">ยังไม่ระบุ (?)</option>
                    {RANKS.filter(r => isRankActive(r) || r === finalRank).map(r => (
                      <option key={r} value={r}>{rankLabel(r)}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="rounded-xl bg-white border border-primary/15 px-3.5 py-2.5 text-xs font-semibold text-on-surface/70 space-y-0.5">
                <p className="font-black text-primary">ผลลัพธ์หลังรวม ({pickedMembers.length} รายชื่อ → 1 คน):</p>
                <p>
                  • สถิติสะสมรวม: <strong>{combinedHistoryGames} เกม</strong>
                  {combinedTodayGames > 0 && <> · วันนี้ <strong>{combinedTodayGames} เกม</strong></>}
                  {combinedBalance > 0 && <> · ยอดค้างรวม <strong className="text-error">฿{combinedBalance.toFixed(0)}</strong></>}
                </p>
                <p>• รูปโปรไฟล์/เบอร์/LINE ที่ตัวหลักยังไม่มี จะถูกดึงจากรายชื่อที่ถูกรวมมาเติมให้อัตโนมัติ</p>
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2.5 px-5 py-3.5 border-t border-on-surface/8 bg-white shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="px-5 py-3 rounded-xl bg-background text-on-surface/65 font-black text-sm hover:bg-on-surface/10 disabled:opacity-40"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleConfirm}
            className="flex-1 py-3 px-4 rounded-xl bg-primary text-white font-black text-sm shadow-lg shadow-primary/20 hover:brightness-110 active:scale-[0.99] transition-all disabled:opacity-40 flex items-center justify-center gap-2"
          >
            <GitMerge size={16} />
            {busy ? 'กำลังรวมสมาชิก...' : `รวม ${pickedMembers.length >= 2 ? pickedMembers.length : ''} รายชื่อเป็นคนเดียวกัน`}
          </button>
        </div>
      </div>
    </div>
  );
}
