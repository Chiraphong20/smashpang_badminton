import {
  Court,
  CourtQueueSlot,
  GameRecord,
  Member,
  ModeConfig,
  PaymentRecord,
  PlayerProfile,
  QueuePlayer,
  Rank,
  SessionRecord,
} from '../types';
import { nameSimilarity } from './nameMatch';

const STATUS_PRIORITY: Record<Member['status'], number> = {
  playing: 4,
  waiting: 3,
  away: 2,
  paid: 1,
  resting: 0,
};

/** หา "กลุ่มสมาชิกที่น่าจะเป็นคนเดียวกัน" ด้วยความคล้ายคลึงของชื่อ */
export function findDuplicateClusters(members: Member[]): Member[][] {
  const n = members.length;
  if (n < 2) return [];

  const adj: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = members[i].name.trim().toLowerCase();
      const b = members[j].name.trim().toLowerCase();
      if (a === b || nameSimilarity(members[i].name, members[j].name) >= 0.75) {
        adj[i].push(j);
        adj[j].push(i);
      }
    }
  }

  const visited = new Array<boolean>(n).fill(false);
  const clusters: Member[][] = [];

  for (let i = 0; i < n; i++) {
    if (visited[i] || adj[i].length === 0) continue;
    const queue = [i];
    visited[i] = true;
    const group: Member[] = [];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      group.push(members[cur]);
      for (const nxt of adj[cur]) {
        if (!visited[nxt]) {
          visited[nxt] = true;
          queue.push(nxt);
        }
      }
    }
    if (group.length >= 2) clusters.push(group);
  }

  return clusters;
}

function combineMemberPair(
  base: Member,
  extra: Member,
  targetId: string,
  finalName: string,
  finalRank: Rank
): Member {
  const balance = (base.balance || 0) + (extra.balance || 0);
  const bestStatus =
    STATUS_PRIORITY[base.status] >= STATUS_PRIORITY[extra.status] ? base.status : extra.status;
  const status: Member['status'] = balance > 0 && bestStatus === 'paid' ? 'resting' : bestStatus;
  const times = [base.checkInTime, extra.checkInTime].filter(t => typeof t === 'number' && t > 0);
  const checkInTime = times.length > 0 ? Math.min(...times) : Date.now();

  return {
    ...base,
    id: targetId,
    name: finalName,
    rank: finalRank,
    gamesPlayed: (base.gamesPlayed || 0) + (extra.gamesPlayed || 0),
    checkInTime,
    status,
    balance,
    courtBalance: (base.courtBalance || 0) + (extra.courtBalance || 0),
    shuttleBalance: (base.shuttleBalance || 0) + (extra.shuttleBalance || 0),
    shuttleCount: (base.shuttleCount || 0) + (extra.shuttleCount || 0),
    snackBalance: (base.snackBalance || 0) + (extra.snackBalance || 0),
    snackHistory: [...(base.snackHistory || []), ...(extra.snackHistory || [])].sort((a, b) => a.time - b.time),
    paidCourtFee: !!(base.paidCourtFee || extra.paidCourtFee),
    totalCourt: (base.totalCourt ?? base.courtBalance ?? 0) + (extra.totalCourt ?? extra.courtBalance ?? 0),
    totalShuttle: (base.totalShuttle ?? base.shuttleBalance ?? 0) + (extra.totalShuttle ?? extra.shuttleBalance ?? 0),
    totalSnack: (base.totalSnack ?? base.snackBalance ?? 0) + (extra.totalSnack ?? extra.snackBalance ?? 0),
    ...(balance === 0 && (base.paidBy || extra.paidBy)
      ? { paidBy: base.paidBy || extra.paidBy, paidByName: base.paidByName || extra.paidByName }
      : { paidBy: undefined, paidByName: undefined }),
  };
}

function rewriteGames(
  games: GameRecord[],
  targetId: string,
  sourceSet: Set<string>,
  finalName: string,
  finalRank: Rank
): GameRecord[] {
  return games.map(g => {
    const touched = g.players.some(p => p.id === targetId || sourceSet.has(p.id));
    if (!touched) return g;
    return {
      ...g,
      players: g.players.map(p =>
        p.id === targetId || sourceSet.has(p.id)
          ? { ...p, id: targetId, name: finalName, rank: p.rank === '?' ? finalRank : p.rank }
          : p
      ),
    };
  });
}

function rewritePayments(
  payments: PaymentRecord[],
  targetId: string,
  sourceSet: Set<string>,
  finalName: string,
  finalRank: Rank
): PaymentRecord[] {
  return payments.map(p => {
    const isMemberMatch = p.memberId === targetId || sourceSet.has(p.memberId);
    const hasCoverMatch = p.covers?.some(c => c.id === targetId || sourceSet.has(c.id));
    if (!isMemberMatch && !hasCoverMatch) return p;

    let nextCovers = p.covers;
    if (p.covers && hasCoverMatch) {
      const mergedMap = new Map<string, { id: string; name: string; amount: number }>();
      for (const c of p.covers) {
        const id = c.id === targetId || sourceSet.has(c.id) ? targetId : c.id;
        const name = id === targetId ? finalName : c.name;
        const prev = mergedMap.get(id);
        mergedMap.set(id, prev ? { id, name, amount: prev.amount + c.amount } : { id, name, amount: c.amount });
      }
      nextCovers = Array.from(mergedMap.values());
    }

    return {
      ...p,
      ...(isMemberMatch ? { memberId: targetId, memberName: finalName, memberRank: finalRank } : {}),
      ...(nextCovers ? { covers: nextCovers } : {}),
    };
  });
}

export interface MergeMembersInput {
  members: Member[];
  courts: Court[];
  courtQueues: Record<string, CourtQueueSlot[]>;
  gameHistory: GameRecord[];
  paymentHistory: PaymentRecord[];
  sessionHistory: SessionRecord[];
  playerProfiles: Record<string, PlayerProfile>;
  rankMemory: Record<string, Rank>;
  modeConfig: ModeConfig;
  targetId: string;
  sourceIds: string[];
  finalName: string;
  finalRank: Rank;
}

export function mergeMembersState(input: MergeMembersInput) {
  const {
    members,
    courts,
    courtQueues,
    gameHistory,
    paymentHistory,
    sessionHistory,
    playerProfiles,
    rankMemory,
    modeConfig,
    targetId,
    sourceIds,
    finalName,
    finalRank,
  } = input;

  const cleanName = finalName.trim();
  const sourceSet = new Set(sourceIds.filter(id => id && id !== targetId));
  const target = members.find(m => m.id === targetId);
  if (!target || sourceSet.size === 0 || !cleanName) {
    return null;
  }

  // 1. รวมสมาชิกในรายการหลัก (คงตำแหน่งของ target ไว้)
  const sources = members.filter(m => sourceSet.has(m.id));
  let mergedTarget: Member = { ...target, name: cleanName, rank: finalRank };
  for (const s of sources) {
    mergedTarget = combineMemberPair(mergedTarget, s, targetId, cleanName, finalRank);
  }
  const nextMembers = members
    .filter(m => !sourceSet.has(m.id))
    .map(m => (m.id === targetId ? mergedTarget : m));

  // 2. ย้ายผู้เล่นในคอร์ทปัจจุบัน (ไม่ให้ซ้ำ 2 ช่องในคอร์ทเดียว)
  const nextCourts = courts.map(c => {
    const seen = new Set<string>();
    const nextPlayers = c.players.map(pid => {
      if (!pid) return null;
      const mapped = sourceSet.has(pid) ? targetId : pid;
      if (seen.has(mapped)) return null;
      seen.add(mapped);
      return mapped;
    });
    return { ...c, players: nextPlayers };
  });

  // 3. ย้ายผู้เล่นในคิวล่วงหน้าของทุกคอร์ท
  const nextCourtQueues: Record<string, CourtQueueSlot[]> = {};
  for (const [cid, slots] of Object.entries(courtQueues)) {
    nextCourtQueues[cid] = (slots || []).map(slot => {
      const seen = new Set<string>();
      const mapTeam = (team: QueuePlayer[]) =>
        team
          .map(p =>
            p.memberId && (p.memberId === targetId || sourceSet.has(p.memberId))
              ? { ...p, memberId: targetId, name: cleanName, rank: finalRank }
              : p
          )
          .filter(p => {
            if (!p.memberId) return true;
            if (seen.has(p.memberId)) return false;
            seen.add(p.memberId);
            return true;
          });
      return {
        ...slot,
        teamA: mapTeam(slot.teamA),
        teamB: mapTeam(slot.teamB),
      };
    });
  }

  // 4. ย้ายประวัติเกมและประวัติชำระเงินวันนี้
  const nextGameHistory = rewriteGames(gameHistory, targetId, sourceSet, cleanName, finalRank);
  const nextPaymentHistory = rewritePayments(paymentHistory, targetId, sourceSet, cleanName, finalRank);

  // 5. ย้ายประวัติเซสชันย้อนหลังทั้งหมด
  const nextSessionHistory = sessionHistory.map(s => {
    const snap = s.membersSnapshot || [];
    const hasMatch = snap.some(m => m.id === targetId || sourceSet.has(m.id));
    let nextSnap = snap;
    if (hasMatch) {
      let acc = snap.find(m => m.id === targetId);
      const out: Member[] = [];
      for (const m of snap) {
        if (m.id === targetId) continue;
        if (!sourceSet.has(m.id)) {
          out.push(m);
          continue;
        }
        acc = acc
          ? combineMemberPair(acc, m, targetId, cleanName, acc.rank === '?' ? finalRank : acc.rank)
          : { ...m, id: targetId, name: cleanName, rank: m.rank === '?' ? finalRank : m.rank };
      }
      if (acc) {
        out.unshift({ ...acc, id: targetId, name: cleanName });
      }
      nextSnap = out;
    }

    return {
      ...s,
      membersSnapshot: nextSnap,
      gameHistory: rewriteGames(s.gameHistory || [], targetId, sourceSet, cleanName, finalRank),
      paymentHistory: rewritePayments(s.paymentHistory || [], targetId, sourceSet, cleanName, finalRank),
    };
  });

  // 6. รวมโปรไฟล์ (เก็บค่าของตัวหลักก่อน ถ้าว่างค่อยดึงจากตัวที่ถูกยุบรวม)
  const nextProfiles: Record<string, PlayerProfile> = { ...playerProfiles };
  const mergedProfile: PlayerProfile = { ...(playerProfiles[targetId] || {}) };
  for (const sid of sourceIds) {
    const sp = playerProfiles[sid];
    if (sp) {
      if (!mergedProfile.avatar && sp.avatar) mergedProfile.avatar = sp.avatar;
      if (!mergedProfile.nickname && sp.nickname) mergedProfile.nickname = sp.nickname;
      if (!mergedProfile.phone && sp.phone) mergedProfile.phone = sp.phone;
      if (!mergedProfile.lineId && sp.lineId) mergedProfile.lineId = sp.lineId;
      if (!mergedProfile.note && sp.note) mergedProfile.note = sp.note;
    }
    delete nextProfiles[sid];
  }
  if (Object.keys(mergedProfile).length > 0) {
    nextProfiles[targetId] = mergedProfile;
  }

  // 7. อัปเดต rankMemory และ splitApplied (ถ้ามี)
  const nextRankMemory = { ...rankMemory };
  if (finalRank !== '?') nextRankMemory[cleanName] = finalRank;

  let nextModeConfig = modeConfig;
  if (modeConfig.splitApplied) {
    const nextSplit = { ...modeConfig.splitApplied };
    let hasSplitChange = false;
    let courtSum = nextSplit[targetId]?.court || 0;
    let shuttleSum = nextSplit[targetId]?.shuttle || 0;
    for (const sid of sourceIds) {
      if (nextSplit[sid]) {
        courtSum += nextSplit[sid].court || 0;
        shuttleSum += nextSplit[sid].shuttle || 0;
        delete nextSplit[sid];
        hasSplitChange = true;
      }
    }
    if (hasSplitChange || nextSplit[targetId]) {
      nextSplit[targetId] = { court: courtSum, shuttle: shuttleSum };
      nextModeConfig = { ...modeConfig, splitApplied: nextSplit };
    }
  }

  return {
    members: nextMembers,
    courts: nextCourts,
    courtQueues: nextCourtQueues,
    gameHistory: nextGameHistory,
    paymentHistory: nextPaymentHistory,
    sessionHistory: nextSessionHistory,
    playerProfiles: nextProfiles,
    rankMemory: nextRankMemory,
    modeConfig: nextModeConfig,
  };
}
