import React, { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Download, Images, Laptop, Mail, MessageCircle, Phone, Play, Smartphone, Tablet, Facebook, Instagram, Music2, X } from 'lucide-react';
import { CONTACT, hasContact } from '../lib/contact';
import { cn } from '../lib/utils';

// คู่มือการใช้งานบนหน้าแรก: รูปคู่มือทีละขั้น 3 ขนาดจอ (มือถือ / iPad / คอม) + แบบรวมแผ่นเดียว + ช่องทางติดต่อ
// รูปสร้างจาก scripts/guide-shots (capture → pages → web.py) → public/guide/pages/<device>-<ขั้น>.webp, <device>-all.jpg

type Device = 'mobile' | 'tablet' | 'desktop';
const DEVICES: { id: Device; label: string; Icon: React.ElementType; size: [number, number]; max: string }[] = [
  { id: 'mobile', label: 'มือถือ', Icon: Smartphone, size: [1080, 1350], max: 'max-w-[560px]' },
  { id: 'tablet', label: 'iPad', Icon: Tablet, size: [1280, 1707], max: 'max-w-[600px]' },
  { id: 'desktop', label: 'คอม', Icon: Laptop, size: [1920, 1080], max: 'max-w-[1040px]' },
];
const myDevice = (): Device => (window.innerWidth < 640 ? 'mobile' : window.innerWidth < 1024 ? 'tablet' : 'desktop');

const STEPS: { title: string; alt: string }[] = [
  { title: 'สมัครและเข้าสู่ระบบ', alt: 'เข้าด้วย LINE หรือสมัครด้วย Username และรหัสผ่าน ไม่ต้องรอ OTP' },
  { title: 'ตั้งค่าก๊วนครั้งแรก', alt: 'กรอกชื่อก๊วน วันและเวลาที่ตี ชื่อสนาม แล้วกดบันทึกและเริ่มใช้งาน' },
  { title: 'เลือกวิธีคิดเงิน', alt: 'เลือกนับเกม บุฟเฟต์ หารเท่า หรือสุ่มเพื่อน แล้วกดยืนยันรูปแบบก๊วน' },
  { title: 'เพิ่มสมาชิก', alt: 'วางรายชื่อจากไลน์หรือพิมพ์เองบรรทัดละ 1 คน กดถัดไป เลือกระดับมือ แล้วกดนำเข้า' },
  { title: 'เช็คอินคนที่มา', alt: 'ไปที่หน้าสมาชิก กดชื่อคนที่มาถึง ขึ้นเครื่องหมายถูกสีเขียว' },
  { title: 'จัดลงคอร์ทและเริ่มเกม', alt: 'ไปที่หน้าจัดคอร์ท เลือกผู้เล่นเองหรือกดจัดอัตโนมัติ ครบ 4 คนกดเริ่มเกม' },
  { title: 'จบเกมและบันทึกผล', alt: 'กดจบเกม เลือกทีมที่ชนะหรือเสมอ ค่าสนามและค่าลูกเข้าบิลให้เอง' },
  { title: 'เก็บเงิน', alt: 'ที่หน้าหลักกดกรองค้างชำระ กดชื่อคนที่จะจ่าย แล้วกดรับเงินและปิดยอด' },
  { title: 'ตามยอดค้างชำระ', alt: 'กรองตามวันที่ค้าง คัดลอกยอดไปทวงในไลน์ จ่ายแล้วกดชำระแล้ว' },
  { title: 'จบวันและสรุปยอด', alt: 'กดจบวันและสรุปยอดที่หน้าหลัก ถ้าลืมระบบจบวันให้เองช่วงตี 4' },
  { title: 'เมนูและตั้งค่า', alt: 'ดูสถิติ ตั้งราคาและพร้อมเพย์ เปิดลงชื่อและคิว ตั้งชื่อระดับมือ' },
  { title: 'เคล็ดลับเพิ่มเติม', alt: 'ติดตั้งเป็นแอป ส่งลิงก์คิวสด เปิดรับลงชื่อล่วงหน้า รับเงินด้วย QR พร้อมเพย์ ส่งบิลเข้ากลุ่ม' },
];
const pageSrc = (d: Device, i: number) => `/guide/pages/${d}-${String(i + 1).padStart(2, '0')}.webp`;

const FAQ: { q: string; a: string }[] = [
  { q: 'ให้เพื่อนลงชื่อล่วงหน้าเองได้ไหม?', a: 'ได้ ไปที่ ตั้งค่า → ลงชื่อและคิว เปิดรับลงชื่อแล้วแชร์ลิงก์หรือ QR ให้เพื่อน รายชื่อนำเข้าก๊วนได้ในคลิกเดียว' },
  { q: 'จะให้ผู้เล่นดูคิวสดได้อย่างไร?', a: 'ที่หน้า “จัดคอร์ท” กด “คัดลอกลิงก์คิวสด” หรือใช้ QR ที่ ตั้งค่า → ลงชื่อและคิว ผู้เล่นเปิดดูบนมือถือได้โดยไม่ต้องล็อกอิน' },
  { q: 'เก็บเงินอย่างไร?', a: 'กดสแกนจ่ายเพื่อแสดง QR พร้อมเพย์ (ตั้งเลขพร้อมเพย์ครั้งเดียว) หรือรับเงินสด ส่งสรุปบิลเข้ากลุ่มไลน์ได้ที่ปุ่ม “คัดลอกบิล (LINE)” หรือ “แชร์รูปบิล”' },
  { q: 'ติดตั้งเป็นแอปบนมือถือหรือคอมได้ไหม?', a: 'ได้ ไม่ต้องโหลดจากสโตร์ กดปุ่ม “ติดตั้งแอป” ที่หน้าแรกของเว็บ หรือใช้ “เพิ่มไปยังหน้าจอโฮม” ของเบราว์เซอร์' },
  { q: 'อยากให้คนอื่นหาก๊วนเราเจอ?', a: 'ไปที่ ตั้งค่า → หาสมาชิก ใส่วัน เวลา สนาม ระดับมือ และช่องทางติดต่อ ก๊วนจะขึ้นในหน้า “หาก๊วน”' },
  { q: 'ใช้บนแท็บเล็ตหรือคอมข้างสนามได้ไหม?', a: 'ได้ หน้าจอใหญ่ใช้สะดวก คอมมีคีย์ลัด F1 หน้าหลัก · F2 จัดคอร์ท · F3 ประวัติ · F4 สมาชิก' },
];

export function UserGuide() {
  const [device, setDevice] = useState<Device>(myDevice);
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [video, setVideo] = useState(false);
  const [open, setOpen] = useState<number | null>(0);
  const step = STEPS[i];
  const dev = DEVICES.find(d => d.id === device)!;

  const [w, h] = dev.size;
  const go = (n: number) => setI(Math.min(STEPS.length - 1, Math.max(0, n)));
  const arrow = 'absolute top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white text-primary shadow-lg flex items-center justify-center disabled:opacity-0 transition-opacity';

  return (
    <>
      <section id="guide" className="py-16 bg-white scroll-mt-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
          {/* ระบบทำอะไรได้บ้าง */}
          <picture>
            <source media="(min-width: 768px)" srcSet="/guide/pages/features-wide.webp" width={2200} height={1238} />
            <img src="/guide/pages/features-tall.webp" width={1200} height={1500} loading="lazy" draggable={false} className="w-full h-auto rounded-3xl border-2 border-gray-100"
              alt="SmashPang ทำอะไรได้บ้าง: ลงชื่อและเช็คอิน จัดคอร์ทอัตโนมัติ เลือกเล่นได้ 4 แบบ คิดเงินและออกบิล ตามยอดค้างชำระ คิวสดให้ผู้เล่นดู สถิติและอันดับ ประกาศหาสมาชิก ใช้ฟรี" />
          </picture>

          <div className="text-center space-y-2 pt-4">
            <span className="inline-block px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-black">คู่มือการใช้งาน</span>
            <h2 className="font-headline font-black text-3xl md:text-4xl">ทำตามรูปได้เลย ทีละขั้น</h2>
            <p className="text-gray-500">ภาพจากหน้าจอจริง เลือกดูตามเครื่องที่คุณใช้</p>
          </div>

          {/* เลือกอุปกรณ์ */}
          <div className="flex justify-center gap-2">
            {DEVICES.map(d => (
              <button key={d.id} onClick={() => setDevice(d.id)} aria-pressed={device === d.id}
                className={cn('inline-flex items-center gap-2 px-4 sm:px-6 py-3 rounded-2xl font-black text-sm border-2 transition-colors', device === d.id ? 'bg-primary text-white border-primary' : 'bg-white text-gray-600 border-gray-200 hover:border-primary/40')}>
                <d.Icon size={18} /> {d.label}
              </button>
            ))}
          </div>

          {/* รายการขั้นตอน */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {STEPS.map((s, n) => (
              <button key={s.title} onClick={() => setI(n)} aria-current={i === n ? 'step' : undefined}
                className={cn('flex items-center gap-2.5 text-left rounded-xl border-2 px-2.5 py-2 text-sm font-bold leading-snug transition-colors', i === n ? 'border-primary bg-primary/5 text-primary' : 'border-gray-100 text-gray-600 hover:border-primary/30')}>
                <span className={cn('w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-xs font-black', i === n ? 'bg-primary text-white' : 'bg-gray-100 text-gray-500')}>{n < 11 ? n + 1 : '+'}</span>
                {s.title}
              </button>
            ))}
          </div>

          {/* รูปคู่มือ */}
          <div className={cn('mx-auto space-y-4', dev.max)}>
            <div className="relative">
              <button type="button" onClick={() => setZoom(true)} aria-label="ขยายรูป" className="block w-full cursor-zoom-in">
                <img key={pageSrc(device, i)} src={pageSrc(device, i)} width={w} height={h} loading="lazy" draggable={false} alt={`${step.title}: ${step.alt}`}
                  className="w-full h-auto rounded-2xl sm:rounded-3xl border-2 border-gray-100 shadow-xl bg-gray-50" />
              </button>
              <button onClick={() => go(i - 1)} disabled={i === 0} aria-label="ขั้นก่อนหน้า" className={cn(arrow, '-left-2 sm:-left-5')}><ChevronLeft size={24} /></button>
              <button onClick={() => go(i + 1)} disabled={i === STEPS.length - 1} aria-label="ขั้นถัดไป" className={cn(arrow, '-right-2 sm:-right-5')}><ChevronRight size={24} /></button>
            </div>
            <p className="text-center text-xs font-bold text-gray-400">{i + 1} / {STEPS.length} · กดที่รูปเพื่อขยาย</p>
            <div className="flex flex-wrap justify-center gap-2">
              <a href={`/guide/pages/${device}-all.jpg`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-primary text-white font-black text-sm hover:brightness-110"><Images size={18} /> ดูแบบรวมแผ่นเดียว</a>
              <a href={`/guide/pages/${device}-all.jpg`} download={`คู่มือ-SmashPang-${dev.label}.jpg`} className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border-2 border-gray-200 text-gray-700 font-black text-sm hover:border-primary/40"><Download size={18} /> บันทึกรูปไว้ดู</a>
            </div>
          </div>

          {/* วิดีโอสอน */}
          <div className="rounded-3xl border-2 border-gray-100 p-5 sm:p-6 flex flex-wrap items-center gap-5">
            <div className="flex-1 min-w-[14rem]">
              <h3 className="font-headline font-black text-xl">ดูวิดีโอสอน (ประมาณ 1.5 นาที)</h3>
              <p className="text-sm text-gray-500">เพิ่มสมาชิก → จัดลงคอร์ท → จบเกม → ดูยอด จากหน้าจอมือถือจริง</p>
            </div>
            {!video ? (
              <button onClick={() => setVideo(true)} className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-white font-black hover:brightness-110"><Play size={18} /> เล่นวิดีโอ</button>
            ) : (
              <video src="/guide/tutorial.mp4" controls autoPlay playsInline preload="auto" className="w-full max-w-[260px] mx-auto rounded-2xl bg-black" />
            )}
          </div>

          {/* คำถามที่พบบ่อย */}
          <div className="max-w-3xl mx-auto space-y-3">
            <h3 className="font-headline font-black text-2xl text-center">วิธีใช้งานอื่นๆ / คำถามที่พบบ่อย</h3>
            {FAQ.map((f, n) => (
              <div key={f.q} className="rounded-2xl border-2 border-gray-100 overflow-hidden">
                <button onClick={() => setOpen(open === n ? null : n)} aria-expanded={open === n} className="w-full flex items-center justify-between gap-3 text-left px-5 py-4 font-black">
                  {f.q}<ChevronDown size={18} className={cn('shrink-0 transition-transform text-gray-400', open === n && 'rotate-180')} />
                </button>
                {open === n && <p className="px-5 pb-4 text-sm text-gray-600 leading-relaxed">{f.a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      {hasContact() && (
        <section id="contact" className="py-16 bg-background">
          <div className="max-w-4xl mx-auto px-6 space-y-8 text-center">
            <div className="space-y-2">
              <h2 className="font-headline font-black text-3xl md:text-4xl">ติดต่อสอบถาม</h2>
              <p className="text-gray-500">มีคำถามเรื่องการใช้งาน หรืออยากแจ้งปัญหา ติดต่อทีมงานได้เลย{CONTACT.hours ? ` · ${CONTACT.hours}` : ''}</p>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-left">
              {CONTACT.line && <ContactCard Icon={MessageCircle} color="#06C755" label="LINE" value={CONTACT.line} href={/^https?:/.test(CONTACT.line) ? CONTACT.line : `https://line.me/R/ti/p/${encodeURIComponent(CONTACT.line.startsWith('@') ? CONTACT.line : '@' + CONTACT.line.replace(/^@/, ''))}`} />}
              {CONTACT.phone && <ContactCard Icon={Phone} color="#2563eb" label="โทร" value={CONTACT.phone} href={`tel:${CONTACT.phone.replace(/[^\d+]/g, '')}`} />}
              {CONTACT.email && <ContactCard Icon={Mail} color="#e11d48" label="อีเมล" value={CONTACT.email} href={`mailto:${CONTACT.email}`} />}
              {CONTACT.facebook && <ContactCard Icon={Facebook} color="#1877f2" label="Facebook" value="เพจ จัดก๊วนตีแบด By Smash Pang" href={CONTACT.facebook} />}
              {CONTACT.instagram && <ContactCard Icon={Instagram} color="#e1306c" label="Instagram" value="@smashpang" href={CONTACT.instagram} />}
              {CONTACT.tiktok && <ContactCard Icon={Music2} color="#111827" label="TikTok" value="@.by.smash.pang" href={CONTACT.tiktok} />}
            </div>
          </div>
        </section>
      )}

      {zoom && (
        <div className="fixed inset-0 z-[200] bg-black/85 overflow-auto cursor-zoom-out flex" onClick={() => setZoom(false)} role="dialog" aria-label="รูปขยาย">
          {/* มือถือ: ขยายใหญ่กว่าจอ เลื่อนดูได้ · จอใหญ่: พอดีจอ */}
          <img src={pageSrc(device, i)} alt={`${step.title}: ${step.alt}`} className={cn('m-auto max-w-none sm:max-w-full sm:max-h-full sm:w-auto sm:p-4 object-contain', device === 'desktop' ? 'w-[260vw]' : 'w-[170vw]')} />
          <button aria-label="ปิด" className="fixed top-4 right-4 w-11 h-11 rounded-full bg-white text-gray-800 shadow-lg flex items-center justify-center"><X size={22} /></button>
        </div>
      )}
    </>
  );
}

function ContactCard({ Icon, color, label, value, href }: { Icon: React.ElementType; color: string; label: string; value: string; href: string }) {
  return (
    <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer"
      className="flex items-center gap-3 rounded-2xl bg-white border-2 border-gray-100 p-4 hover:-translate-y-0.5 hover:shadow-md transition-all">
      <span className="w-11 h-11 shrink-0 rounded-xl flex items-center justify-center text-white" style={{ backgroundColor: color }}><Icon size={20} /></span>
      <span className="min-w-0">
        <span className="block text-xs font-black text-gray-400">{label}</span>
        <span className="block font-black truncate">{value}</span>
      </span>
    </a>
  );
}
