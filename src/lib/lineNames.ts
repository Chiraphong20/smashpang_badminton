import type { Rank } from '../types';
import { isRankActive, rankFromCustomLabel, rankLabel } from './ranks';

// แยก "ชื่อ" ออกจากข้อความลงชื่อใน LINE (รายการเลขข้อ เช่น "1.พี่ออต 18:00", "11.ป่องขอแจมด้วยคนครับ")
// - ใช้เฉพาะบรรทัดที่ขึ้นต้นด้วยเลขข้อ ส่วนหัวข้อ/วันที่/เลขสนาม/ข้อความประกาศไม่เอา
// - ตัดเวลา อีโมจิ คำลงท้าย (ค่ะ ครับ นะ) และ "ขอแจม..." ออก
// - บรรทัดเลขข้อที่ยังว่างข้ามไป · ชื่อซ้ำเก็บอันแรก · รายชื่อ "สำรอง" ไม่นับ (เป็นคิวรอ ไม่ใช่ผู้เล่น)
// - ถ้าไม่มีเลขข้อเลย (วางเป็นรายชื่อบรรทัดละชื่อ) จะใช้ทุกบรรทัดที่ดูเป็นชื่อ

export interface ParsedName { name: string; rank?: Rank }

const RANK_RE = /^(VIP[1-3]|BG[1-3]|S-?[1-3]|P[+-]?|N)$/i;

const cleanName = (raw: string): ParsedName | null => {
  let c = raw
    .replace(/[\p{Extended_Pictographic}‍️‼❗❕✌🏻-🏿]/gu, ' ')
    .replace(/[‼!！]+/g, ' ')
    .trim();

  let rank: Rank | undefined;
  const rm = c.match(/[(\[]\s*(VIP[1-3]|BG[1-3]|S-?[1-3]|P[+-]?)\s*[)\]]/i) || c.match(/\s+(VIP[1-3]|BG[1-3]|S-?[1-3]|P[+-]?)$/i);
  // ชื่อระดับที่ก๊วนตั้งเอง: ในวงเล็บใช้ได้ทุกแบบ · ต่อท้ายชื่อเฉยๆ รับเฉพาะตัวอังกฤษ/ตัวเลข (กันชื่อคนอย่าง "พี่ เก่ง" ถูกอ่านเป็นระดับมือ)
  const cm = c.match(/[(\[]\s*([^)\]]{1,6}?)\s*[)\]]/) || c.match(/\s+([A-Za-z0-9+\-]{1,6})$/);
  const custom = cm ? rankFromCustomLabel(cm[1]) : undefined;
  if (cm && custom) { rank = custom; c = c.replace(cm[0], ' '); }
  else if (rm && RANK_RE.test(rm[1])) {
    const r = rm[1].toUpperCase() as Rank;
    if (isRankActive(r) && rankLabel(r) === r) rank = r; // ระดับที่ปิดหรือเปลี่ยนชื่อไปแล้ว: ตัดออกจากชื่อ แต่ไม่ตั้งให้
    c = c.replace(rm[0], ' ');
  }

  c = c
    .replace(/\s*[(（]?\s*\d{1,2}\s*[:.]\s*\d{2}\s*(น\.?|นาฬิกา)?\s*[)）]?.*$/u, '') // เวลา 18:00 / 18.30 / 17.30น. และคำที่ตามหลัง
    .replace(/\s*[(（].*?[)）].*$/u, '')                                              // หมายเหตุในวงเล็บ
    .replace(/ขอแจม.*$/u, '')                                                         // "ป่องขอแจมด้วยคนครับ" → "ป่อง"
    .replace(/\s+(?:ไป)?(?:ถ้า|หาก).*$/u, '')                                        // เงื่อนไขท้ายชื่อ "น้อย ไปถ้าฝนไม่ตก" → "น้อย"                                                         // "ป่องขอแจมด้วยคนครับ" → "ป่อง"
    .replace(/\s+(ค่ะ|คะ|ครับ|นะ|เจ้า|จ้า).*$/u, '')                                  // คำลงท้ายที่แยกด้วยช่องว่าง
    .replace(/(ค่ะ|ครับ)$/u, '')
    .replace(/[\s.,:;\-–—_~*]+$/u, '')
    .replace(/^[\s.,:;\-–—_~*]+/u, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!c || /^\d+$/.test(c) || c.length > 30) return null;
  return { name: c, rank };
};

export function parseLineNames(text: string): ParsedName[] {
  const lines = text.split(/\r?\n/);
  // เลขข้อตามด้วยตัวคั่น (. ) : - หรือช่องว่าง) หรือติดกับชื่อเลย เช่น "14มายด์" · "ๅ" คือคนพิมพ์เลข 1 ผิดแป้น (พบบ่อยในไลน์)
  const numbered = /^\s*(?:\d{1,3}|ๅ)\s*(?:[.):\-]\s*|\s+|(?=[\p{L}]))(.*)$/u;
  const hasNumbers = lines.some(l => numbered.test(l) && (numbered.exec(l)![1] || '').trim());

  const out: ParsedName[] = [];
  let reserve = false;

  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    if (/สำรอง/.test(t) && !numbered.test(t)) { reserve = true; continue; }
    if (reserve) continue;

    let body: string | null = null;
    const m = numbered.exec(t);
    if (m) body = m[1];
    else if (!hasNumbers) {
      // รายชื่อบรรทัดละชื่อ: ตัดส่วนหัวข้อที่ยาวหรือมีเครื่องหมายบอกว่าเป็นประโยค
      if (/[:：]/.test(t) || t.length > 30 || /\s{2,}/.test(t)) continue;
      body = t.replace(/^[-•*]\s+/, '');
    }
    if (body == null) continue;

    const n = cleanName(body);
    if (!n) continue;
    out.push(n); // ชื่อซ้ำไม่ตัดทิ้ง: ให้หน้านำเข้าตัดสินตามชื่อ+ระดับมือ (คนละคนชื่อเดียวกันมีจริง)
  }
  return out;
}
