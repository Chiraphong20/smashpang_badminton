import React, { useState } from 'react';
import { Ico } from './Ico';
import { ChevronDown, ChevronLeft, ChevronRight, Laptop, Mail, MessageCircle, Phone, Play, Smartphone, Tablet, Facebook, Instagram, Music2, Lightbulb } from 'lucide-react';
import { CONTACT, hasContact } from '../lib/contact';
import { cn } from '../lib/utils';

// คู่มือการใช้งานบนหน้าแรก: ภาพหน้าจอจริง 3 ขนาด (มือถือ / แท็บเล็ต / คอม) + วิธีใช้ + ช่องทางติดต่อ
// ภาพสร้างจาก scripts/guide-shots/shots.mjs → public/guide/shots/<device>-<step>.webp

type Device = 'mobile' | 'tablet' | 'desktop';
const DEVICES: { id: Device; label: string; hint: string; Icon: React.ElementType }[] = [
  { id: 'mobile', label: 'มือถือ', hint: 'เมนูอยู่แถบด้านล่าง', Icon: Smartphone },
  { id: 'tablet', label: 'แท็บเล็ต', hint: 'iPad / แท็บเล็ต Android', Icon: Tablet },
  { id: 'desktop', label: 'คอม / โน๊ตบุ๊ค', hint: 'เมนูอยู่แถบด้านซ้าย + คีย์ลัด F1–F4', Icon: Laptop },
];
const FRAME: Record<Device, { aspect: string; max: string }> = {
  mobile: { aspect: '390 / 844', max: 'max-w-[270px]' },
  tablet: { aspect: '820 / 1180', max: 'max-w-[360px]' },
  desktop: { aspect: '1440 / 900', max: 'max-w-[760px]' },
};

type Step = { id: string; title: string; body: string; tips: string[]; alt: string };
const STEPS: Step[] = [
  {
    id: 'login', title: 'สมัครและเข้าสู่ระบบ',
    body: 'กด “เข้าสู่ระบบ / สมัครใช้งาน” สมัครด้วย Username + รหัสผ่าน (ไม่ต้องยืนยัน OTP) หรือเข้าด้วย LINE / Facebook จากนั้นสร้างก๊วนด้วยรหัสก๊วน (ตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข หรือ - ยาว 3–30 ตัว)',
    tips: ['รหัสก๊วนใช้เป็นลิงก์ของก๊วน ตั้งแล้วจำง่ายๆ เช่น saturday-smash', 'ผู้ช่วยจัดก๊วนเข้าได้ด้วยบัญชีของตัวเอง เจ้าของเพิ่มผู้ช่วยได้ที่ ตั้งค่า'],
    alt: 'หน้าสมัครและเข้าสู่ระบบ',
  },
  {
    id: 'mode', title: 'ตั้งชื่อก๊วนและเลือกรูปแบบ',
    body: 'เข้าก๊วนครั้งแรกจะให้ตั้งชื่อก๊วน แล้วเลือกรูปแบบของวันนั้น: นับเกม, บุฟเฟต์, หารเท่า หรือสุ่มเพื่อน แล้วกด “ยืนยันรูปแบบก๊วน”',
    tips: ['เปลี่ยนรูปแบบได้ทุกวันที่เปิดก๊วน (ปุ่ม “เปลี่ยนโหมด” ที่หน้าหลัก)', 'ตั้งค่าราคาค่าสนามและค่าลูกได้ที่หน้าหลักหรือหน้าตั้งค่า'],
    alt: 'หน้าเลือกรูปแบบก๊วน',
  },
  {
    id: 'add', title: 'เพิ่มสมาชิกที่มาเล่นวันนี้',
    body: 'ที่หน้าหลักกด “เพิ่มสมาชิก” พิมพ์ชื่อบรรทัดละ 1 คน หรือกดปุ่มเขียว “ลงชื่อจากไลน์” แล้ววางรายชื่อที่ก๊อปจากกลุ่มไลน์ จากนั้นกด “ถัดไป” เลือกระดับมือ แล้วกด “นำเข้า”',
    tips: ['ในคอมพิวเตอร์ Enter = ถัดไป ใช้ Shift+Enter เพื่อขึ้นบรรทัดใหม่ (มือถือกด Enter ขึ้นบรรทัดใหม่ได้เลย)', 'ระบบจำระดับมือของแต่ละคนไว้ให้ครั้งหน้า'],
    alt: 'หน้าต่างเพิ่มสมาชิก',
  },
  {
    id: 'start', title: 'จัดลงคอร์ทและเริ่มเกม',
    body: 'ไปที่หน้า “จัดคอร์ท” กด “จัดอัตโนมัติ” ระบบเลือกคนที่รอนาน/เล่นน้อยสุดให้ครบ 4 คน พอครบจะถามว่า “เริ่มเกมเลยไหม?” กด “เริ่มเกม” เวลาจะเริ่มเดิน',
    tips: ['อยากเลือกเองให้กดช่อง “เลือกผู้เล่น” ในคอร์ท', 'จัดชุดถัดไปล่วงหน้าที่ “เพิ่มคิว” แล้วกด “ลงคอร์ท” เมื่อคอร์ทว่าง'],
    alt: 'หน้าจัดคอร์ทและป็อปอัพเริ่มเกม',
  },
  {
    id: 'bills', title: 'จบเกมและดูยอดที่ต้องเก็บ',
    body: 'ตีเสร็จกด “จบเกม” เลือกทีมที่ชนะ (หรือข้าม) ระบบคิดค่าสนามและค่าลูกเข้าบิลของแต่ละคนให้เอง กลับไปที่ “หน้าหลัก” กดกรอง “ค้างชำระ” เพื่อดูว่าใครต้องจ่ายเท่าไหร่',
    tips: ['ใส่จำนวนลูกที่ใช้ได้ที่ตัวนับก่อนกดจบเกม · แก้ย้อนหลังได้ที่ “เกมที่ผ่านมา”', 'รับชำระด้วยเงินสดหรือสแกนจ่าย (พร้อมเพย์) หรือกด “คัดลอกบิล (LINE)” ส่งเข้ากลุ่มไลน์'],
    alt: 'หน้าหลักแสดงยอดค้างชำระ',
  },
  {
    id: 'stats', title: 'ดูสถิติและจบวัน',
    body: 'หน้า “สถิติ” แสดงอันดับ แพ้-ชนะ และ Tier ของสมาชิก แชร์รูป Podium ลงไลน์ได้ เก็บเงินครบแล้วกด “จบวันและสรุปยอด” ที่หน้าหลัก ข้อมูลจะเก็บไว้ที่ “ประวัติ”',
    tips: ['ถ้าลืมกดจบวัน ระบบจบวันให้อัตโนมัติช่วงตี 4 (เวลาไทย)', 'ดูสถิติย้อนหลังตามช่วงเวลาและตามโหมดได้'],
    alt: 'หน้าสถิติและอันดับ',
  },
];

const FAQ: { q: string; a: string }[] = [
  { q: 'ให้เพื่อนลงชื่อล่วงหน้าเองได้ไหม?', a: 'ได้ ไปที่ ตั้งค่า → ลงชื่อและคิว เปิดรับลงชื่อแล้วแชร์ลิงก์หรือ QR ให้เพื่อน รายชื่อนำเข้าก๊วนได้ในคลิกเดียว' },
  { q: 'จะให้ผู้เล่นดูคิวสดได้อย่างไร?', a: 'ที่หน้า “จัดคอร์ท” กด “คัดลอกลิงก์คิวสด” หรือใช้ QR ที่ ตั้งค่า → ลงชื่อและคิว ผู้เล่นเปิดดูบนมือถือได้โดยไม่ต้องล็อกอิน' },
  { q: 'เก็บเงินอย่างไร?', a: 'กดสแกนจ่ายเพื่อแสดง QR พร้อมเพย์ (ตั้งเลขพร้อมเพย์ครั้งเดียว) หรือรับเงินสด ส่งสรุปบิลเข้ากลุ่มไลน์ได้ที่ปุ่ม “คัดลอกบิล (LINE)” หรือ “แชร์รูปบิล”' },
  { q: 'ติดตั้งเป็นแอปบนมือถือหรือคอมได้ไหม?', a: 'ได้ ไม่ต้องโหลดจากสโตร์ กด “ติดตั้งแอปบนเครื่อง” ในเมนู หรือใช้ “เพิ่มไปยังหน้าจอโฮม” ของเบราว์เซอร์' },
  { q: 'อยากให้คนอื่นหาก๊วนเราเจอ?', a: 'ไปที่ ตั้งค่า → ประกาศหาสมาชิก ใส่วัน เวลา สนาม ระดับมือ และช่องทางติดต่อ ก๊วนจะขึ้นในหน้า “หาก๊วน”' },
  { q: 'ใช้บนแท็บเล็ตหรือคอมข้างสนามได้ไหม?', a: 'ได้ หน้าจอใหญ่ใช้สะดวก คอมมีคีย์ลัด F1 หน้าหลัก · F2 จัดคอร์ท · F3 ประวัติ · F4 สมาชิก' },
];

function Frame({ device, step, onZoom }: { device: Device; step: Step; onZoom: () => void }) {
  const f = FRAME[device];
  const src = `/guide/shots/${device}-${step.id}.webp`;
  return (
    <div className={cn('mx-auto w-full', f.max)}>
      <div className={cn('bg-gray-900 shadow-2xl', device === 'desktop' ? 'rounded-2xl p-1.5 pt-0' : device === 'tablet' ? 'rounded-[2rem] p-2.5' : 'rounded-[2.2rem] p-2')}>
        {device === 'desktop' && (
          <div className="flex items-center gap-1.5 h-6 px-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-400" /><span className="w-2.5 h-2.5 rounded-full bg-amber-400" /><span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            <span className="ml-3 flex-1 max-w-xs h-4 rounded-md bg-white/10 text-[9px] leading-4 text-white/50 px-2 truncate">smashpang.duckdns.org</span>
          </div>
        )}
        <button type="button" onClick={onZoom} aria-label="ขยายภาพ"
          className={cn('block w-full overflow-hidden bg-white cursor-zoom-in', device === 'desktop' ? 'rounded-b-lg rounded-t-sm' : device === 'tablet' ? 'rounded-[1.4rem]' : 'rounded-[1.6rem]')}
          style={{ aspectRatio: f.aspect }}>
          <img key={src} src={src} alt={step.alt} draggable={false} className="w-full h-full object-cover object-top" />
        </button>
      </div>
    </div>
  );
}

export function UserGuide() {
  const [device, setDevice] = useState<Device>('mobile');
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [video, setVideo] = useState(false);
  const [open, setOpen] = useState<number | null>(0);
  const step = STEPS[i];
  const dev = DEVICES.find(d => d.id === device)!;

  return (
    <>
      <section id="guide" className="py-16 bg-white">
        <div className="max-w-6xl mx-auto px-6 space-y-10">
          <div className="text-center space-y-2">
            <span className="inline-block px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-black">คู่มือการใช้งาน</span>
            <h2 className="font-headline font-black text-3xl md:text-4xl">ใช้งานง่ายใน 6 ขั้นตอน</h2>
            <p className="text-gray-500">ภาพหน้าจอจริงของระบบ เลือกดูตามอุปกรณ์ที่คุณใช้</p>
          </div>

          {/* เลือกอุปกรณ์ */}
          <div className="flex flex-wrap justify-center gap-2">
            {DEVICES.map(d => (
              <button key={d.id} onClick={() => setDevice(d.id)} aria-pressed={device === d.id}
                className={cn('inline-flex items-center gap-2 px-5 py-3 rounded-2xl font-black text-sm border-2 transition-colors', device === d.id ? 'bg-primary text-white border-primary' : 'bg-white text-gray-600 border-gray-200 hover:border-primary/40')}>
                <d.Icon size={18} /> {d.label}
              </button>
            ))}
          </div>
          <p className="text-center text-xs font-bold text-gray-400 -mt-6">{dev.hint}</p>

          <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-8 lg:gap-12 items-start">
            {/* รายการขั้นตอน */}
            <div className="space-y-3 order-2 lg:order-1">
              {STEPS.map((s, n) => (
                <button key={s.id} onClick={() => setI(n)} aria-current={i === n}
                  className={cn('w-full text-left flex gap-4 rounded-2xl border-2 p-4 transition-all', i === n ? 'border-primary bg-primary/5 shadow-sm' : 'border-gray-100 hover:border-primary/30')}>
                  <span className={cn('w-9 h-9 shrink-0 rounded-full flex items-center justify-center font-black', i === n ? 'bg-primary text-white' : 'bg-gray-100 text-gray-500')}>{n + 1}</span>
                  <span className="min-w-0">
                    <span className="block font-black text-lg leading-snug">{s.title}</span>
                    {i === n && (
                      <span className="block mt-2 space-y-2">
                        <span className="block text-sm text-gray-600 leading-relaxed">{s.body}</span>
                        <span className="block space-y-1">
                          {s.tips.map(t => <span key={t} className="block text-xs font-bold text-primary/80"><Ico i={Lightbulb} /> {t}</span>)}
                        </span>
                      </span>
                    )}
                  </span>
                </button>
              ))}
              <div className="flex items-center justify-between pt-1">
                <button onClick={() => setI(v => Math.max(0, v - 1))} disabled={i === 0}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl border-2 border-gray-200 font-black text-sm text-gray-600 disabled:opacity-30"><ChevronLeft size={16} /> ก่อนหน้า</button>
                <span className="text-xs font-bold text-gray-400">ขั้น {i + 1} / {STEPS.length}</span>
                <button onClick={() => setI(v => Math.min(STEPS.length - 1, v + 1))} disabled={i === STEPS.length - 1}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-primary text-white font-black text-sm disabled:opacity-30">ถัดไป <ChevronRight size={16} /></button>
              </div>
            </div>

            {/* ภาพหน้าจอ */}
            <div className="order-1 lg:order-2 lg:sticky lg:top-24 rounded-3xl bg-gradient-to-br from-primary/10 to-primary/5 p-5 sm:p-8">
              <Frame device={device} step={step} onZoom={() => setZoom(true)} />
              <p className="mt-4 text-center text-xs font-bold text-primary/70">ขั้น {i + 1}: {step.title} · แตะรูปเพื่อขยาย</p>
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
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 cursor-zoom-out" onClick={() => setZoom(false)} role="dialog" aria-label="ภาพขยาย">
          <img src={`/guide/shots/${device}-${step.id}.webp`} alt={step.alt} className="max-h-full max-w-full rounded-2xl bg-white object-contain" />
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
