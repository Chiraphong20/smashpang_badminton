import { Rank, RANKS, RANK_GROUPS, RANK_WEIGHTS } from '../types';

// ระดับมือที่แต่ละก๊วนตั้งเอง: เลือกว่าจะใช้ระดับไหนบ้าง + ตั้งชื่อที่แสดง
// ข้อมูลสมาชิก/ประวัติยังเก็บด้วยรหัสมาตรฐาน (P+ … VIP1) เสมอ เปลี่ยนชื่อหรือปิดระดับเมื่อไหร่ก็ไม่กระทบข้อมูลเดิม
export interface RankConfig { hidden: Rank[]; labels: Partial<Record<Rank, string>> }
export const DEFAULT_RANK_CONFIG: RankConfig = { hidden: [], labels: {} };
/** ยาวได้ 4 ตัวอักษรที่มองเห็น (ไม่นับสระบน/ล่าง วรรณยุกต์) = เท่า "VIP1" เพื่อไม่ให้ล้นป้ายระดับมือ */
export const RANK_LABEL_MAX = 4;
export function clampRankLabel(text: string): string {
  let out = '', n = 0;
  for (const ch of text) {
    if (!/\p{M}/u.test(ch) && ++n > RANK_LABEL_MAX) break;
    out += ch;
  }
  return out;
}

let cfg: RankConfig = DEFAULT_RANK_CONFIG;
/** เรียกก่อนวาดหน้าจอ (App / จอคิว) เพื่อให้ทุกหน้าที่แสดงระดับมือใช้ชุดเดียวกัน */
export const applyRankConfig = (c: RankConfig) => { cfg = c; };

/** ตรวจข้อมูลที่โหลดมาให้ใช้ได้เสมอ (ต้องเหลืออย่างน้อย 1 ระดับ) */
export function normalizeRankConfig(raw: unknown): RankConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { hidden?: unknown; labels?: unknown };
  const hidden = Array.isArray(r.hidden) ? RANKS.filter(x => (r.hidden as unknown[]).includes(x)) : [];
  const src = (r.labels && typeof r.labels === 'object' ? r.labels : {}) as Record<string, unknown>;
  const labels: RankConfig['labels'] = {};
  for (const x of RANKS) {
    const v = src[x];
    if (typeof v === 'string' && v.trim() && v.trim() !== x) labels[x] = clampRankLabel(v.trim());
  }
  return { hidden: hidden.length >= RANKS.length ? [] : hidden, labels };
}

export const rankLabel = (r: Rank): string => cfg.labels[r] || r;
export const isRankActive = (r: Rank) => !cfg.hidden.includes(r);
/** ระดับที่เปิดใช้ เรียงมือสูง → ต่ำ */
export const activeRanks = (): Rank[] => RANKS.filter(isRankActive);
/** ค่าที่จำไว้ในเครื่องอาจเป็นระดับที่ปิดไปแล้ว → ถือว่ายังไม่ระบุ */
export const usableRank = (r: Rank | null | undefined): Rank => (r && RANKS.includes(r) && isRankActive(r) ? r : '?');

/** น้ำหนักระดับมือ (มาก = มือสูง) — ปิดบางระดับแล้วจะนับห่างกันตามระดับที่เปิดใช้จริง ไม่ใช่ตาม 16 ระดับเดิม */
export function rankWeight(r: Rank): number {
  if (cfg.hidden.length === 0) return RANK_WEIGHTS[r] || 0;
  const act = activeRanks();
  if (r === '?') return (act.length + 1) / 2;
  const weaker = act.filter(x => RANK_WEIGHTS[x] < RANK_WEIGHTS[r]).length;
  return isRankActive(r) ? weaker + 1 : weaker + 0.5; // ระดับที่ปิดแล้วแต่ยังมีคนอยู่ = อยู่ระหว่างระดับข้างเคียง
}

/** กลุ่มสำหรับตัวกรอง — ถ้าเปลี่ยนชื่อระดับในกลุ่ม ใช้ชื่อที่ตั้งเองแทน */
export function rankGroups(members: { rank: Rank }[]) {
  return RANK_GROUPS.map(g => {
    if (g.id === '?') return g;
    const act = g.ranks.filter(isRankActive);
    const custom = act.some(r => cfg.labels[r]) || (act.length > 0 && act.length < g.ranks.length);
    return custom ? { ...g, label: act.map(rankLabel).join(' / ') } : g;
  }).filter(g => g.id === '?' || g.ranks.some(isRankActive) || members.some(m => g.ranks.includes(m.rank)));
}

/** อ่านระดับมือจากข้อความที่ผู้ใช้พิมพ์ ตามชื่อที่ก๊วนตั้งเอง */
export function rankFromCustomLabel(text: string): Rank | undefined {
  const t = text.trim().toLowerCase();
  return RANKS.find(r => isRankActive(r) && cfg.labels[r]?.toLowerCase() === t);
}

const family = (r: Rank) => RANK_GROUPS.find(g => g.ranks.includes(r))?.id;
/** ระดับที่เปิดใช้ซึ่งใกล้ที่สุด (เลือกในกลุ่มเดียวกันก่อน) */
export function nearestActive(r: Rank): Rank {
  return [...activeRanks()].sort((a, b) =>
    Number(family(b) === family(r)) - Number(family(a) === family(r))
    || Math.abs(RANK_WEIGHTS[a] - RANK_WEIGHTS[r]) - Math.abs(RANK_WEIGHTS[b] - RANK_WEIGHTS[r]))[0];
}

const only = (labels: Partial<Record<Rank, string>>): RankConfig => ({ hidden: RANKS.filter(r => !(r in labels)), labels: normalizeRankConfig({ labels }).labels });
export const RANK_PRESETS: { id: string; name: string; desc: string; config: RankConfig }[] = [
  { id: 'full', name: 'มาตรฐาน 16 ระดับ', desc: 'P+ ถึง VIP1', config: DEFAULT_RANK_CONFIG },
  { id: 'short', name: 'แบบย่อ 7 ระดับ', desc: 'P+ P P- N S S- BG', config: only({ 'P+': 'P+', 'P': 'P', 'P-': 'P-', 'N': 'N', 'S2': 'S', 'S-2': 'S-', 'BG2': 'BG' }) },
  { id: 'abcd', name: 'A B C D', desc: '4 ระดับ', config: only({ 'P': 'A', 'S2': 'B', 'S-2': 'C', 'BG2': 'D' }) },
  { id: 'simple', name: 'เก่ง กลาง ใหม่', desc: '3 ระดับ', config: only({ 'P': 'เก่ง', 'S2': 'กลาง', 'BG2': 'ใหม่' }) },
];
