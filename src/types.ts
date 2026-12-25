export type Rank =
  | 'VIP1' | 'VIP2' | 'VIP3'
  | 'BG1' | 'BG2' | 'BG3'
  | 'S-1' | 'S-2' | 'S-3'
  | 'S1' | 'S2' | 'S3'
  | 'N' | 'P-' | 'P' | 'P+'
  | '?'; // ยังไม่ได้ระบุระดับมือ

export interface Member {
  id: string;
  name: string;
  rank: Rank;
  gamesPlayed: number;
  checkInTime: number;
  status: 'waiting' | 'playing' | 'resting' | 'away' | 'paid';
  balance: number;       // รวมทั้งหมด
  courtBalance: number;  // ค่าสนาม
  shuttleBalance: number;// ค่าลูก
  shuttleCount: number;  // จำนวนลูก
  snackBalance: number;  // ค่าน้ำ/ขนมรวม
  snackHistory: Array<{ id: string; name: string; price: number; time: number }>; // ประวัติการซื้อสินค้า
  paidCourtFee: boolean;
  // Totals for the session (never decreased by payment)
  totalCourt?: number;
  totalShuttle?: number;
  totalSnack?: number;
  // Payment info
  paidBy?: string;
  paidByName?: string;
}

export interface Court {
  id: string;
  name: string;
  players: (string | null)[];
  status: 'empty' | 'active';
  startTime?: number;
  shuttlecocks: number;
}

export interface Snack {
  id: string;
  name: string;
  price: number;
  icon: string;
  image?: string; // URL path from public folder
}

export interface GameRecord {
  id: string;
  courtId: string;
  courtName: string;
  playedAt: number;
  players: Array<{ id: string; name: string; rank: Rank }>;
  shuttlesUsed: number;
  shuttleCostPerPerson: number;
  courtFeePerPerson: number; // 0 ถ้าเจ้าตัวเคยจ่ายแล้ว
  // ผลเกม (ทีม A = players[0..1], ทีม B = players[2..3]): A ชนะ = 1-0, B ชนะ = 0-1, เสมอ = 0-0, ไม่มี = ไม่ได้บันทึกผล (เกมเก่าอาจมีคะแนนจริง)
  scoreA?: number;
  scoreB?: number;
}

// รูปแบบการจัดก๊วน
//  perGame = คิดตามเกม (ค่าคอร์ดครั้งเดียว + ค่าลูกต่อเกม)
//  buffet  = บุฟเฟต์ ราคาเดียวตีกี่เกมก็ได้
//  split   = หารเท่า (ค่าสนาม + ค่าลูก รวมแล้วหารตามจำนวนคน)
//  fun     = ตีเฮฮา ไม่คิดเงิน นับแต้ม
export type SessionMode = 'perGame' | 'buffet' | 'split' | 'fun';

export interface ModeConfig {
  buffetPrice: number;        // ราคาบุฟเฟต์ต่อคน
  splitCourtTotal: number;    // ค่าเช่าสนามรวม (หารเท่า)
  splitShuttleTotal: number;  // ค่าลูกรวม (หารเท่า)
  trackScore: boolean;        // ถามคะแนนทุกครั้งที่จบเกม
  // ยอดที่เรียกเก็บแบบหารเท่าไปแล้วต่อคน (ไว้ย้อนก่อนคิดใหม่)
  splitApplied?: Record<string, { court: number; shuttle: number }>;
}

// ธีมสีประจำโหมด — ใช้ทั้งหน้าเลือกโหมด และเปลี่ยนสีหลักของทั้งแอป (ดู [data-mode] ใน index.css)
export const MODE_THEME: Record<SessionMode, { emoji: string; desc: string; color: string; soft: string; colorName: string }> = {
  perGame: { emoji: '🏸', desc: 'ค่าคอร์ดครั้งเดียว + ค่าลูกตามเกมที่ตี', color: '#1b2a6b', soft: '#e8ebf8', colorName: 'กรมท่า' },
  buffet: { emoji: '🎟️', desc: 'ราคาเดียว ตีกี่เกมก็ได้ ดูจำนวนเกมเพื่อเฉลี่ยให้เท่ากัน', color: '#ea580c', soft: '#fff1e6', colorName: 'ส้ม' },
  split: { emoji: '➗', desc: 'รวมค่าสนาม + ค่าลูก แล้วหารเท่ากันทุกคน', color: '#5b21b6', soft: '#f1eafc', colorName: 'ม่วง' },
  fun: { emoji: '🔀', desc: 'สุ่มจับคู่เพื่อนตีเฮฮา ไม่คิดเงิน บันทึกแพ้/ชนะ/เสมอ ดูอันดับ', color: '#0f766e', soft: '#e3f6f3', colorName: 'เขียวเทอร์ควอยซ์' },
};

export const DEFAULT_MODE_CONFIG: ModeConfig = {
  buffetPrice: 150,
  splitCourtTotal: 0,
  splitShuttleTotal: 0,
  trackScore: true,
};

export const MODE_LABELS: Record<SessionMode, string> = {
  perGame: 'นับเกม',
  buffet: 'บุฟเฟต์',
  split: 'หารเท่า',
  fun: 'สุ่มเพื่อน',
};

export interface PaymentRecord {
  id: string;
  memberId: string;
  memberName: string;
  memberRank: Rank;
  amount: number;
  timestamp: number;
  method: string;
  note?: string;
  /** จ่ายพร้อมกันหลายคน: ใครถูกปิดยอดด้วยเงินก้อนนี้ และเท่าไหร่ (ผู้จ่ายเป็นรายการแรก) */
  covers?: Array<{ id: string; name: string; amount: number }>;
  details?: {
    courtBalance: number;
    shuttleBalance: number;
    snackHistory: Array<{ id: string; name: string; price: number; time: number }>;
  };
}

export interface QueuePlayer {
  memberId?: string;
  name: string;
  rank: Rank;
}

export interface CourtQueueSlot {
  id: string;
  teamA: QueuePlayer[];
  teamB: QueuePlayer[];
  note?: string;
}

export interface SessionRecord {
  id: string;
  date: number;
  gameHistory: GameRecord[];
  paymentHistory: PaymentRecord[];
  membersSnapshot: Member[];
  mode?: SessionMode;
  modeConfig?: ModeConfig;
}

export const RANKS: Rank[] = [
  'P+', 'P', 'P-', 'N',
  'S3', 'S2', 'S1',
  'S-3', 'S-2', 'S-1',
  'BG3', 'BG2', 'BG1',
  'VIP3', 'VIP2', 'VIP1'
];

export const RANK_LEVEL_LABELS: Record<Rank, string> = {
  'P+': '', 'P': '', 'P-': '', 'N': '',
  'S3': '', 'S2': '', 'S1': '',
  'S-3': '', 'S-2': '', 'S-1': '',
  'BG3': '', 'BG2': '', 'BG1': '',
  'VIP3': '', 'VIP2': '', 'VIP1': '',
  '?': ''
};

export const RANK_COLORS: Record<Rank, string> = {
  'P+': 'bg-tertiary text-white',
  'P': 'bg-tertiary text-white',
  'P-': 'bg-tertiary text-white',
  'N': 'bg-tertiary text-white',
  'S3': 'bg-secondary text-white',
  'S2': 'bg-secondary text-white',
  'S1': 'bg-secondary text-white',
  'S-3': 'bg-secondary text-white',
  'S-2': 'bg-secondary text-white',
  'S-1': 'bg-secondary text-white',
  'BG3': 'bg-error text-white',
  'BG2': 'bg-error text-white',
  'BG1': 'bg-error text-white',
  'VIP3': 'bg-error text-white',
  'VIP2': 'bg-error text-white',
  'VIP1': 'bg-error text-white',
  '?': 'bg-on-surface/15 text-on-surface/50',
};

export const RANK_WEIGHTS: Record<Rank, number> = {
  'P+': 16,
  'P': 15,
  'P-': 14,
  'N': 13,
  'S3': 12, 'S2': 11, 'S1': 10,
  'S-3': 9, 'S-2': 8, 'S-1': 7,
  'BG3': 6, 'BG2': 5, 'BG1': 4,
  'VIP3': 3, 'VIP2': 2, 'VIP1': 1,
  '?': 8, // ยังไม่ระบุ: นับเป็นกลางๆ ตอนจัดทีม
};

/** ยังไม่ได้ระบุระดับมือ (ไม่อยู่ใน RANKS ที่เลือกได้) */
export const UNSET_RANK: Rank = '?';

// กลุ่มระดับมือสำหรับตัวกรอง
export const RANK_GROUPS: { id: string; label: string; ranks: Rank[] }[] = [
  { id: 'P', label: 'P / N', ranks: RANKS.slice(0, 4) },
  { id: 'S', label: 'S', ranks: RANKS.slice(4, 7) },
  { id: 'S-', label: 'S-', ranks: RANKS.slice(7, 10) },
  { id: 'BG', label: 'BG', ranks: RANKS.slice(10, 13) },
  { id: 'VIP', label: 'VIP', ranks: RANKS.slice(13) },
  { id: '?', label: 'ยังไม่ระบุ', ranks: ['?'] },
];


// โปรไฟล์ผู้เล่น (เพิ่มเอง) — เก็บแยกจากรายชื่อสมาชิก คีย์ด้วย member.id
export interface PlayerProfile {
  nickname?: string;
  phone?: string;
  lineId?: string;
  note?: string;
  avatar?: string; // data URL (jpeg ย่อเป็นสี่เหลี่ยมจัตุรัสเล็ก ๆ)
}

// ตัวเลือกการจัดผู้เล่นอัตโนมัติ
//  mode: games = เลือกคนที่เล่นน้อยสุด · rank = เอาระดับมือใกล้กัน/เท่ากันลงด้วยกัน · both = ผสม (ค่าเริ่มต้น)
//  rankMode: near = ต่างกันได้ไม่เกิน 2 ระดับ · same = ระดับมือเดียวกัน (ใช้กับ rank/both)
//  ranks: จำกัดเฉพาะระดับมือที่เลือก (ว่าง = ทุกระดับ)
export interface AutoMatchOpts { mode: 'games' | 'rank' | 'both'; rankMode: 'near' | 'same'; ranks: Rank[] }
export const DEFAULT_AUTO_OPTS: AutoMatchOpts = { mode: 'both', rankMode: 'near', ranks: [] };

// ── Wallet: เครดิตล่วงหน้า / ยอดค้างจ่าย (PayLater) ต่อผู้เล่น — คีย์ด้วยชื่อ (ตัวพิมพ์เล็ก) เพื่อให้ข้ามวันได้ ──
export interface WalletEntry {
  id: string;
  ts: number;
  /** topup เติมเครดิต · spend หักเครดิตจ่ายบิล · debt ค้างจ่าย (PayLater) · settle ชำระหนี้ · adjust ปรับยอด */
  type: 'topup' | 'spend' | 'debt' | 'settle' | 'adjust';
  /** บวก = เครดิตเพิ่ม/หนี้ลด · ลบ = เครดิตลด/หนี้เพิ่ม */
  amount: number;
  note?: string;
  /** รายละเอียดยอดค้าง (type = debt): ค่าสนาม / ค่าลูก / ค่าน้ำ-ขนม และจำนวนเกม */
  parts?: { court: number; shuttle: number; snack: number; games: number };
}
export interface WalletAccount {
  name: string;
  /** บวก = มีเครดิต · ลบ = ค้างจ่าย */
  balance: number;
  entries: WalletEntry[];
}
export type WalletState = Record<string, WalletAccount>;
export const walletKey = (name: string) => name.trim().toLowerCase();
