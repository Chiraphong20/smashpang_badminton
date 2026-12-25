// ช่องทางติดต่อผู้ดูแลระบบ — แสดงในส่วน "ติดต่อสอบถาม" ของหน้าแรก
// ใส่เฉพาะช่องทางที่ต้องการให้ผู้ใช้เห็น (เว้นว่างไว้ = ไม่แสดงช่องทางนั้น · ว่างทั้งหมด = ซ่อนทั้งส่วน)
export const CONTACT = {
  /** LINE ID หรือลิงก์ LINE Official เช่น "@smashpang" หรือ "https://lin.ee/xxxx" */
  line: '',
  /** อีเมลติดต่อ เช่น "support@example.com" */
  email: '',
  /** เบอร์โทร เช่น "08x-xxx-xxxx" */
  phone: '',
  /** ลิงก์เพจ Facebook เช่น "https://facebook.com/smashpang" */
  facebook: 'https://www.facebook.com/profile.php?id=61596039005225',
  /** ลิงก์ Instagram */
  instagram: 'https://www.instagram.com/smashpang/',
  /** ลิงก์ TikTok */
  tiktok: 'https://www.tiktok.com/@.by.smash.pang',
  /** เวลาตอบกลับ (ข้อความสั้นๆ) */
  hours: '',
};

export const hasContact = () => !!(CONTACT.line || CONTACT.email || CONTACT.phone || CONTACT.facebook || CONTACT.instagram || CONTACT.tiktok);

/** ลิงก์ติดต่อแอดมินช่องทางแรกที่ตั้งไว้ (LINE > Facebook > โทร > อีเมล) — ไม่มีเลย = null (ซ่อนปุ่ม) */
export function contactLink(): { href: string; label: string } | null {
  const line = CONTACT.line.trim();
  if (line) return { label: 'LINE', href: /^https?:\/\//i.test(line) ? line : `https://line.me/R/ti/p/${encodeURIComponent(line.startsWith('@') ? line : '@' + line.replace(/^@/, ''))}` };
  if (CONTACT.facebook.trim()) return { label: 'Facebook', href: CONTACT.facebook.trim() };
  if (CONTACT.instagram.trim()) return { label: 'Instagram', href: CONTACT.instagram.trim() };
  if (CONTACT.tiktok.trim()) return { label: 'TikTok', href: CONTACT.tiktok.trim() };
  if (CONTACT.phone.trim()) return { label: 'โทร', href: `tel:${CONTACT.phone.replace(/[^\d+]/g, '')}` };
  if (CONTACT.email.trim()) return { label: 'อีเมล', href: `mailto:${CONTACT.email.trim()}` };
  return null;
}
