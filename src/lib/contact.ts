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
  facebook: '',
  /** เวลาตอบกลับ (ข้อความสั้นๆ) */
  hours: '',
};

export const hasContact = () => !!(CONTACT.line || CONTACT.email || CONTACT.phone || CONTACT.facebook);
