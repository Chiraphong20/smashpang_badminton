import React, { useMemo, useRef, useState } from 'react';
import { Clapperboard, Copy, Download, ImagePlus, Loader2, Wand2 } from 'lucide-react';
import { appHostLabel, copyText, downloadElementPng, renderElementDataUrl } from '../lib/share';
import { cn } from '../lib/utils';
import { promoDuration, renderPromoVideo, videoRecordingSupported, VIDEO_H, VIDEO_W, type PromoScene } from '../lib/promoVideo';

/**
 * ตัวช่วยสร้างคอนเทนต์: เลือกไอเดีย → ได้ภาพโพสต์ (โปสเตอร์ตามขนาดที่เลือก) + แคปชั่น + สคริปต์วิดีโอสั้นให้เลย
 * ภาพเรนเดอร์จากเทมเพลตมาสคอต SmashPang ในเบราว์เซอร์ ไม่ต้องใช้โปรแกรมตัดต่อ
 */

type Theme = 'blue' | 'amber' | 'emerald' | 'rose' | 'violet';
type Idea = {
  id: string;
  tag: string;
  emoji: string;
  theme: Theme;
  headline: string;
  sub: string;
  bullets: string[];
  mascot: 'racket' | 'blue' | 'peek';
  caption: string;
  tags: string[];
  video: string[]; // สคริปต์วิดีโอสั้น 10-20 วิ (ถ่ายหน้าจอ + ใส่ข้อความ)
};

const THEMES: Record<Theme, { bg: string; ink: string; accent: string; chip: string }> = {
  blue: { bg: 'linear-gradient(160deg,#eaf3ff,#cfe3ff 55%,#bfdbfe)', ink: '#0f2a6b', accent: '#2563eb', chip: '#ffffff' },
  amber: { bg: 'linear-gradient(160deg,#fffbeb,#fde68a 60%,#fcd34d)', ink: '#78350f', accent: '#d97706', chip: '#ffffff' },
  emerald: { bg: 'linear-gradient(160deg,#ecfdf5,#a7f3d0 60%,#6ee7b7)', ink: '#064e3b', accent: '#059669', chip: '#ffffff' },
  rose: { bg: 'linear-gradient(160deg,#fff1f2,#fecdd3 60%,#fda4af)', ink: '#881337', accent: '#e11d48', chip: '#ffffff' },
  violet: { bg: 'linear-gradient(160deg,#f5f3ff,#ddd6fe 60%,#c4b5fd)', ink: '#3b0764', accent: '#7c3aed', chip: '#ffffff' },
};

const VIDEO_BG: Record<Theme, [string, string]> = {
  blue: ['#eaf3ff', '#bfdbfe'], amber: ['#fffbeb', '#fcd34d'], emerald: ['#ecfdf5', '#6ee7b7'], rose: ['#fff1f2', '#fda4af'], violet: ['#f5f3ff', '#c4b5fd'],
};

const MASCOT = { racket: '/mascot-racket.webp', blue: '/mascot-blue-racket.webp', peek: '/mascot-peek.webp' } as const;

const HOST = 'smashpang.duckdns.org';

const IDEAS: Idea[] = [
  {
    id: 'pain-queue', tag: 'ปัญหาที่เจอ', emoji: '😵', theme: 'rose', mascot: 'peek',
    headline: 'ก๊วนแบดคิวมั่ว\nใครตีไปกี่เกมก็จำไม่ได้?',
    sub: 'ให้ SmashPang จัดคิว จับคู่ และนับเกมให้อัตโนมัติ',
    bullets: ['จัดคนลงคอร์ทใน 1 คลิก', 'คิวที่ 2-3 จัดไว้ล่วงหน้าได้', 'ทุกคนได้ตีเท่าๆ กัน'],
    caption: 'ก๊วนแบดเคยเจอไหม? คิวมั่ว ไม่รู้ว่าใครตีไปกี่เกม คนมาก่อนได้ตีน้อย 😵\nลอง SmashPang จัดคิว-จับคู่-นับเกมให้อัตโนมัติ ใช้ฟรี ไม่ต้องโหลดแอป',
    tags: ['แบดมินตัน', 'ก๊วนแบด', 'จัดก๊วนแบด', 'SmashPang'],
    video: ['0-3 วิ: ข้อความใหญ่ "ก๊วนแบดคิวมั่ว?" + ภาพคนยืนรอหน้าสนาม', '3-10 วิ: อัดหน้าจอหน้า "จัดคอร์ท" กดจัดอัตโนมัติ → เริ่มเกม', '10-15 วิ: โชว์คิวถัดไป + เกมที่ผ่านมา', '15-18 วิ: โลโก้ + "เปิดก๊วนฟรี ' + HOST + '"'],
  },
  {
    id: 'pain-money', tag: 'ปัญหาที่เจอ', emoji: '💸', theme: 'amber', mascot: 'racket',
    headline: 'จบก๊วนแล้วต้องนั่งคิดเงิน\nทีละคนให้ปวดหัว?',
    sub: 'คิดค่าสนาม+ค่าลูกให้เองตามเกมที่ตีจริง',
    bullets: ['ค่าสนามคิดต่อคนหรือหารเท่า', 'ค่าลูกตามเกมที่เล่นจริง', 'สร้างบิลส่งเข้าไลน์ได้เลย'],
    caption: 'จบก๊วนแล้วนั่งคิดเงินทีละคนเหนื่อยไหม 💸\nSmashPang คิดค่าสนาม+ค่าลูกให้เองตามเกมที่ตีจริง พร้อมบิล QR พร้อมเพย์ส่งเข้าไลน์ได้ในคลิกเดียว',
    tags: ['แบดมินตัน', 'ก๊วนแบด', 'คิดเงินก๊วน', 'PromptPay'],
    video: ['0-3 วิ: "คิดเงินก๊วนทีละคน..." ภาพเครื่องคิดเลข/สมุดจด', '3-10 วิ: อัดหน้าจอหน้าหลัก ยอดของแต่ละคนขึ้นเอง', '10-15 วิ: กดสร้างบิล → โปสเตอร์บิลมีมาสคอต + QR', '15-18 วิ: "ส่งเข้าไลน์ก๊วนจบ" + ลิงก์'],
  },
  {
    id: 'feat-promptpay', tag: 'ฟีเจอร์', emoji: '📱', theme: 'blue', mascot: 'blue',
    headline: 'สแกนจ่ายพร้อมเพย์\nเงินเข้าบัญชีผู้จัดตรงๆ',
    sub: 'ผู้เล่นสแกน QR จ่ายเองได้ ไม่ต้องทวงเงิน',
    bullets: ['QR ยอดตรงกับบิลแต่ละคน', 'ติ๊กจ่ายรวมหลายคนได้', 'เห็นใครค้างชำระชัดเจน'],
    caption: 'เลิกทวงเงินในก๊วน! 📱 ให้ผู้เล่นสแกน QR พร้อมเพย์ยอดตรงกับบิลตัวเอง เห็นทันทีว่าใครจ่ายแล้ว ใครยังค้าง\nSmashPang ใช้ฟรี',
    tags: ['พร้อมเพย์', 'ก๊วนแบด', 'แบดมินตัน', 'SmashPang'],
    video: ['0-3 วิ: "ทวงเงินในก๊วนเกรงใจจัง"', '3-9 วิ: อัดหน้าจอกดชำระเงิน → QR พร้อมเพย์ขึ้น', '9-14 วิ: สถานะเปลี่ยนเป็น "ชำระแล้ว"', '14-18 วิ: ลิงก์เปิดก๊วนฟรี'],
  },
  {
    id: 'feat-stats', tag: 'ฟีเจอร์', emoji: '🏆', theme: 'amber', mascot: 'racket',
    headline: 'ใครตีเก่งสุดในก๊วน?\nดูอันดับ Podium ได้เลย',
    sub: 'สถิติแพ้-ชนะ อัตราชนะ จัด Tier S/A/B/C ให้อัตโนมัติ',
    bullets: ['Podium Top 3 ของก๊วน', 'ตาราง Tier แชร์ลงไลน์ได้', 'ดูย้อนหลังรายเดือน'],
    caption: 'ใครคือเจ้าแห่งสนามของก๊วน? 🏆 SmashPang สรุปสถิติ แพ้-ชนะ อัตราชนะ และจัด Tier S/A/B/C ให้เอง กดแชร์เป็นรูปลงกลุ่มไลน์ได้เลย',
    tags: ['แบดมินตัน', 'อันดับ', 'ก๊วนแบด', 'SmashPang'],
    video: ['0-3 วิ: "ใครเก่งสุดในก๊วน?" + เสียงกลอง', '3-9 วิ: หน้าสถิติ → Podium 3 อันดับขึ้นมา', '9-14 วิ: สลับเป็นตาราง Tier', '14-18 วิ: "แชร์ลงไลน์ก๊วนเลย" + ลิงก์'],
  },
  {
    id: 'feat-signup', tag: 'ฟีเจอร์', emoji: '📝', theme: 'emerald', mascot: 'peek',
    headline: 'ให้เพื่อนลงชื่อเองผ่านลิงก์\nไม่ต้องนับในไลน์อีกต่อไป',
    sub: 'แชร์ลิงก์ลงชื่อ แล้วนำรายชื่อเข้าก๊วนได้ทันที',
    bullets: ['เปิด-ปิดรับลงชื่อได้', 'เลือกระดับมือตอนเพิ่มสมาชิก', 'วางรายชื่อจากไลน์ได้ในคลิกเดียว'],
    caption: 'ลงชื่อก๊วนในไลน์ข้อความเด้งเป็นร้อย 😅 ลองให้เพื่อนกดลิงก์ลงชื่อเอง หรือก๊อปรายชื่อจากไลน์มาวางให้ SmashPang แยกชื่อให้ทีเดียว',
    tags: ['ลงชื่อก๊วน', 'ก๊วนแบด', 'แบดมินตัน', 'LINE'],
    video: ['0-3 วิ: ภาพแชตไลน์ที่ยาวเหยียด', '3-9 วิ: ก๊อปรายชื่อ → กด "ลงชื่อจากไลน์" (ปุ่มเขียว)', '9-14 วิ: เลือกระดับมือ → เพิ่มเข้าก๊วน', '14-18 วิ: ลิงก์'],
  },
  {
    id: 'cta-free', tag: 'ชวนใช้งาน', emoji: '🎁', theme: 'violet', mascot: 'blue',
    headline: 'เปิดก๊วนแบดของคุณ\nฟรี ใช้ได้ทันที',
    sub: 'ไม่ต้องโหลดแอป เปิดบนมือถือได้เลย',
    bullets: ['จัดคิว-คิดเงิน-สถิติ ครบ', 'ติดตั้งเป็นแอปบนหน้าจอได้', 'ผู้ช่วยหลายคนใช้พร้อมกัน'],
    caption: 'ผู้จัดก๊วนแบดมินตัน ลองเปิดก๊วนฟรีกับ SmashPang 🎁 จัดคิว คิดเงิน ดูสถิติ ครบในที่เดียว ใช้ได้เลยบนมือถือ ไม่ต้องโหลดแอป',
    tags: ['แบดมินตัน', 'ก๊วนแบด', 'เปิดก๊วน', 'SmashPang'],
    video: ['0-3 วิ: "เปิดก๊วนแบดใน 1 นาที"', '3-12 วิ: ตั้งชื่อก๊วน → เพิ่มสมาชิก → จัดคอร์ท (อัดหน้าจอเร็ว)', '12-18 วิ: "ฟรี ไม่ต้องโหลดแอป" + ลิงก์'],
  },
  {
    id: 'tip-organizer', tag: 'เคล็ดลับ', emoji: '💡', theme: 'blue', mascot: 'racket',
    headline: '3 เคล็ดลับ\nผู้จัดก๊วนมือใหม่',
    sub: 'ทำให้ก๊วนสนุก คนมาซ้ำ และเก็บเงินไม่ปวดหัว',
    bullets: ['ประกาศวัน-เวลา-ราคาให้ชัด', 'จัดคู่ให้ระดับมือใกล้เคียงกัน', 'สรุปยอดและเก็บเงินทันทีหลังจบ'],
    caption: '3 เคล็ดลับผู้จัดก๊วนแบดมือใหม่ 💡\n1) ประกาศวัน-เวลา-ราคาให้ชัด\n2) จัดคู่ให้ระดับมือใกล้เคียงกัน\n3) สรุปยอดและเก็บเงินทันทีหลังจบ\nให้ SmashPang ช่วยเรื่องคิวและบิลได้',
    tags: ['เคล็ดลับ', 'ก๊วนแบด', 'แบดมินตัน', 'มือใหม่'],
    video: ['0-3 วิ: "3 เคล็ดลับผู้จัดก๊วนมือใหม่"', '3-15 วิ: ข้อความขึ้นทีละข้อ (ข้อละ 4 วิ) พื้นหลังภาพสนาม', '15-18 วิ: "ลอง SmashPang ฟรี" + ลิงก์'],
  },
  {
    id: 'recap', tag: 'สรุปหลังเล่น', emoji: '🎉', theme: 'emerald', mascot: 'blue',
    headline: 'สรุปก๊วนวันนี้\nสนุกกันสุดๆ!',
    sub: 'ขอบคุณทุกคนที่มาตีด้วยกัน แล้วเจอกันครั้งหน้า',
    bullets: ['กี่เกม กี่คน กี่ลูก', 'ผู้เล่นเด่นของวัน', 'นัดครั้งหน้าลงชื่อผ่านลิงก์'],
    caption: 'สรุปก๊วนวันนี้ สนุกกันสุดๆ 🎉 ขอบคุณทุกคนที่มาตีด้วยกัน แล้วเจอกันครั้งหน้า!\n(แก้ตัวเลขสรุปในรูปก่อนโพสต์ได้เลย)',
    tags: ['ก๊วนแบด', 'แบดมินตัน', 'สรุปก๊วน'],
    video: ['0-3 วิ: ภาพถ่ายหมู่ตอนจบก๊วน', '3-12 วิ: คลิปไฮไลต์การตีสั้นๆ 3 ช็อต', '12-18 วิ: "เจอกันครั้งหน้า" + ลิงก์ลงชื่อ'],
  },
];

type Format = { id: string; label: string; w: number; h: number };
const FORMATS: Format[] = [
  { id: '45', label: '4:5 โพสต์ฟีด', w: 1080, h: 1350 },
  { id: '11', label: '1:1 จัตุรัส', w: 1080, h: 1080 },
  { id: '916', label: '9:16 สตอรี่/Reels', w: 1080, h: 1920 },
];

function Poster({ idea, fmt, refEl }: { idea: Idea; fmt: Format; refEl: React.Ref<HTMLDivElement> }) {
  const t = THEMES[idea.theme];
  const tall = fmt.h > 1500;
  return (
    <div
      ref={refEl}
      style={{
        width: fmt.w, height: fmt.h, background: t.bg, color: t.ink, position: 'relative', overflow: 'hidden',
        padding: tall ? '120px 84px 100px' : '84px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column',
      }}
    >
      <div style={{ position: 'absolute', right: -140, top: -140, width: 520, height: 520, borderRadius: '50%', background: 'rgba(255,255,255,.35)' }} />
      <div style={{ position: 'absolute', left: -180, bottom: -180, width: 560, height: 560, borderRadius: '50%', background: 'rgba(255,255,255,.28)' }} />
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 16 }}>
        <span style={{ background: t.accent, color: '#fff', fontWeight: 900, fontSize: 30, letterSpacing: 4, padding: '10px 26px', borderRadius: 999 }}>SMASHPANG</span>
        <span style={{ background: t.chip, fontWeight: 800, fontSize: 30, padding: '10px 26px', borderRadius: 999 }}>{idea.emoji} {idea.tag}</span>
      </div>
      <h2 className="font-headline" style={{ position: 'relative', margin: tall ? '70px 0 0' : '48px 0 0', fontWeight: 900, fontSize: tall ? 104 : 92, lineHeight: 1.18, whiteSpace: 'pre-line' }}>{idea.headline}</h2>
      <p style={{ position: 'relative', margin: '28px 0 0', fontWeight: 700, fontSize: 40, lineHeight: 1.4, opacity: 0.8 }}>{idea.sub}</p>
      <div style={{ position: 'relative', margin: tall ? '60px 0 0' : '40px 0 0', display: 'flex', flexDirection: 'column', gap: 18, maxWidth: fmt.w - 168 - 300 }}>
        {idea.bullets.map(b => (
          <div key={b} style={{ background: t.chip, borderRadius: 28, padding: '20px 30px', fontWeight: 800, fontSize: 38, display: 'flex', alignItems: 'center', gap: 16, boxShadow: '0 6px 0 rgba(0,0,0,.06)' }}>
            <span style={{ color: t.accent, fontSize: 44 }}>✓</span>{b}
          </div>
        ))}
      </div>
      <img src={MASCOT[idea.mascot]} alt="" crossOrigin="anonymous"
        style={{ position: 'absolute', right: 20, bottom: tall ? 190 : 110, width: tall ? 460 : 400, height: 'auto' }} />
      <div style={{ marginTop: 'auto', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ background: t.accent, color: '#fff', fontWeight: 900, fontSize: 38, padding: '18px 40px', borderRadius: 999 }}>เปิดก๊วนฟรี →</span>
        <span style={{ fontWeight: 800, fontSize: 32, opacity: 0.75 }}>{HOST || appHostLabel()}</span>
      </div>
    </div>
  );
}

export function ContentStudio({
  onUse,
  onUseVideo,
}: {
  /** ส่งภาพ (JPEG data URL) + แคปชั่น กลับไปใส่ในกล่องสร้างโพสต์ */
  onUse: (p: { title: string; caption: string; jpegDataUrl: string }) => Promise<void> | void;
  /** ส่งวิดีโอ MP4 + แคปชั่น กลับไปใส่ในกล่องสร้างโพสต์ */
  onUseVideo: (p: { title: string; caption: string; blob: Blob }) => Promise<void> | void;
}) {
  const [ideaId, setIdeaId] = useState(IDEAS[0].id);
  const [fmtId, setFmtId] = useState('45');
  const [overrides, setOverrides] = useState<Record<string, Partial<Pick<Idea, 'headline' | 'sub' | 'caption'>>>>({});
  const [busy, setBusy] = useState<null | 'dl' | 'use'>(null);
  const [copied, setCopied] = useState('');
  const posterRef = useRef<HTMLDivElement>(null);
  const vidCanvasRef = useRef<HTMLCanvasElement>(null);
  const [vidProgress, setVidProgress] = useState<number | null>(null);
  const [vid, setVid] = useState<{ url: string; blob: Blob; isMp4: boolean; ideaId: string } | null>(null);
  const [vidErr, setVidErr] = useState('');
  const canRecord = useMemo(() => videoRecordingSupported(), []);

  const base = IDEAS.find(i => i.id === ideaId)!;
  const idea = useMemo(() => ({ ...base, ...(overrides[base.id] || {}) }), [base, overrides]);
  const fmt = FORMATS.find(f => f.id === fmtId)!;
  const set = (k: 'headline' | 'sub' | 'caption', v: string) =>
    setOverrides(o => ({ ...o, [base.id]: { ...o[base.id], [k]: v } }));

  const fullCaption = `${idea.caption}\n\n🔗 https://${HOST}\n${idea.tags.map(t => '#' + t).join(' ')}`;
  const scale = Math.min(1, 360 / fmt.w);

  const flash = (k: string) => { setCopied(k); setTimeout(() => setCopied(''), 1500); };

  const download = async () => {
    if (!posterRef.current) return;
    setBusy('dl');
    try {
      await downloadElementPng(posterRef.current, `smashpang-${base.id}-${fmt.id}.png`, '#ffffff', { width: fmt.w, pixelRatio: 1 });
    } catch { alert('สร้างรูปไม่สำเร็จ ลองใหม่อีกครั้ง'); }
    setBusy(null);
  };

  const use = async () => {
    if (!posterRef.current) return;
    setBusy('use');
    try {
      const jpegDataUrl = await renderElementDataUrl(posterRef.current, '#ffffff', { width: fmt.w, pixelRatio: 1, type: 'jpeg' });
      await onUse({ title: `${base.tag}: ${idea.headline.replace(/\n/g, ' ')}`.slice(0, 150), caption: fullCaption, jpegDataUrl });
    } catch { alert('ส่งรูปเข้าโพสต์ไม่สำเร็จ ลองใหม่อีกครั้ง'); }
    setBusy(null);
  };

  const makeVideo = async () => {
    setVidErr(''); setVidProgress(0);
    if (vid) URL.revokeObjectURL(vid.url);
    setVid(null);
    const th = THEMES[idea.theme];
    const scene: PromoScene = {
      emoji: idea.emoji, tag: idea.tag, headline: idea.headline, sub: idea.sub, bullets: idea.bullets,
      mascotSrc: MASCOT[idea.mascot], host: HOST,
      colors: { bg1: VIDEO_BG[idea.theme][0], bg2: VIDEO_BG[idea.theme][1], ink: th.ink, accent: th.accent },
    };
    try {
      const r = await renderPromoVideo(scene, setVidProgress, vidCanvasRef.current);
      setVid({ url: URL.createObjectURL(r.blob), blob: r.blob, isMp4: r.isMp4, ideaId: base.id });
    } catch (e: any) { setVidErr(e?.message || 'สร้างวิดีโอไม่สำเร็จ'); }
    setVidProgress(null);
  };

  const useVideo = async () => {
    if (!vid) return;
    setBusy('use');
    try { await onUseVideo({ title: `${base.tag}: ${idea.headline.replace(/\n/g, ' ')}`.slice(0, 150), caption: fullCaption, blob: vid.blob }); }
    catch { alert('ส่งวิดีโอเข้าโพสต์ไม่สำเร็จ ลองใหม่อีกครั้ง'); }
    setBusy(null);
  };

  const field = 'w-full px-3 py-2 rounded-xl bg-white border border-on-surface/10 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {IDEAS.map(i => (
          <button key={i.id} onClick={() => setIdeaId(i.id)}
            className={cn('px-3 py-2 rounded-xl text-xs font-black text-left', ideaId === i.id ? 'bg-primary text-white' : 'bg-white text-on-surface/70 border border-on-surface/10')}>
            {i.emoji} <span className="opacity-70">{i.tag}</span> · {i.headline.split('\n')[0]}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] gap-5 items-start">
        <div className="space-y-3">
          <div className="flex gap-2 flex-wrap">
            {FORMATS.map(f => (
              <button key={f.id} onClick={() => setFmtId(f.id)}
                className={cn('px-3 py-1.5 rounded-lg text-xs font-bold', fmtId === f.id ? 'bg-on-surface text-white' : 'bg-white border border-on-surface/10 text-on-surface/60')}>{f.label}</button>
            ))}
          </div>
          <div className="rounded-2xl border border-on-surface/10 bg-white p-2 overflow-hidden" style={{ width: fmt.w * scale + 16 }}>
            <div style={{ width: fmt.w * scale, height: fmt.h * scale, overflow: 'hidden' }}>
              <div style={{ width: fmt.w, height: fmt.h, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                <Poster idea={idea} fmt={fmt} refEl={posterRef} />
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3 min-w-0">
          <label className="block space-y-1">
            <span className="text-xs font-black text-on-surface/45">หัวข้อบนรูป (ขึ้นบรรทัดใหม่ได้)</span>
            <textarea rows={2} className={field} value={idea.headline} onChange={e => set('headline', e.target.value)} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-black text-on-surface/45">ข้อความรอง</span>
            <input className={field} value={idea.sub} onChange={e => set('sub', e.target.value)} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-black text-on-surface/45">แคปชั่น (ลิงก์และแฮชแท็กต่อท้ายให้อัตโนมัติ)</span>
            <textarea rows={5} className={field} value={idea.caption} onChange={e => set('caption', e.target.value)} />
          </label>

          <div className="flex flex-wrap gap-2">
            <button onClick={download} disabled={!!busy}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-sm font-bold disabled:opacity-50">
              {busy === 'dl' ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} ดาวน์โหลดรูป
            </button>
            <button onClick={use} disabled={!!busy}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold disabled:opacity-50">
              {busy === 'use' ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />} ใช้รูปและแคปชั่นนี้สร้างโพสต์
            </button>
            <button onClick={async () => { await copyText(fullCaption); flash('cap'); }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-on-surface/10 text-sm font-bold">
              <Copy size={16} /> {copied === 'cap' ? 'คัดลอกแล้ว' : 'คัดลอกแคปชั่น'}
            </button>
          </div>

          <div className="rounded-2xl bg-sky-50 border border-sky-200 p-4 space-y-3">
            <p className="text-sm font-black text-sky-800 flex items-center gap-2"><Clapperboard size={16} /> สร้างวิดีโอให้เลย (แนวตั้ง 9:16 · ~{promoDuration({ bullets: idea.bullets } as PromoScene)} วินาที)</p>
            {!canRecord ? (
              <p className="text-xs font-bold text-sky-800/80">เบราว์เซอร์นี้ยังอัดวิดีโอไม่ได้ ลองใช้ Chrome หรือ Edge บนคอมพิวเตอร์</p>
            ) : (
              <>
                <p className="text-xs font-bold text-sky-800/70">ระบบจะเล่นแอนิเมชันแล้วอัดเป็นไฟล์ให้ ระหว่างอัดต้องเปิดแท็บนี้ค้างไว้ ห้ามสลับแท็บ</p>
                <button onClick={makeVideo} disabled={vidProgress !== null || !!busy}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 text-white text-sm font-bold disabled:opacity-50">
                  {vidProgress !== null ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
                  {vidProgress !== null ? `กำลังอัด ${Math.round(vidProgress * 100)}%` : vid ? 'สร้างวิดีโอใหม่' : 'สร้างวิดีโอจากไอเดียนี้'}
                </button>
              </>
            )}
            {vidErr && <p className="text-xs font-bold text-red-600">{vidErr}</p>}
            <div className={cn('flex gap-3 items-start flex-wrap', vidProgress === null && !vid && 'hidden')}>
              <canvas ref={vidCanvasRef} width={VIDEO_W} height={VIDEO_H} className={cn('rounded-xl border border-sky-200 bg-white', vid ? 'hidden' : '')} style={{ width: 180, height: 320 }} />
              {vid && (
                <div className="space-y-2">
                  <video src={vid.url} controls playsInline className="rounded-xl border border-sky-200 bg-black" style={{ width: 180, height: 320 }} />
                  <div className="flex flex-wrap gap-2">
                    <a href={vid.url} download={`smashpang-${vid.ideaId}.${vid.isMp4 ? 'mp4' : 'webm'}`}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-white text-xs font-bold"><Download size={14} /> ดาวน์โหลด {vid.isMp4 ? 'MP4' : 'WebM'}</a>
                    {vid.isMp4 ? (
                      <button onClick={useVideo} disabled={!!busy}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-50">
                        {busy === 'use' ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} ใช้วิดีโอนี้สร้างโพสต์
                      </button>
                    ) : (
                      <p className="text-[11px] font-bold text-amber-700 max-w-[14rem]">เบราว์เซอร์นี้อัดได้เป็น WebM ซึ่ง Facebook/Instagram ไม่รับผ่านระบบตั้งเวลา ใช้ Chrome/Edge รุ่นใหม่เพื่อได้ MP4 หรือแปลงไฟล์ก่อนอัปโหลด</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-violet-50 border border-violet-200 p-4 space-y-2">
            <p className="text-sm font-black text-violet-800 flex items-center gap-2"><Clapperboard size={16} /> สคริปต์วิดีโอสั้น (Reels / TikTok ยาว ~18 วินาที)</p>
            <ol className="text-sm font-semibold text-violet-900/85 space-y-1 list-decimal pl-5">
              {idea.video.map(v => <li key={v}>{v}</li>)}
            </ol>
            <p className="text-xs font-bold text-violet-700/70">วิธีทำเร็วๆ: อัดหน้าจอมือถือตามข้อ → ตัดต่อใน CapCut → วางรูปโปสเตอร์นี้เป็นภาพเปิด/ปิดท้าย</p>
            <button onClick={async () => { await copyText(idea.video.join('\n')); flash('vid'); }}
              className="text-xs font-black text-violet-700 flex items-center gap-1"><Copy size={13} /> {copied === 'vid' ? 'คัดลอกแล้ว' : 'คัดลอกสคริปต์'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export const ContentStudioHeader = () => (
  <span className="flex items-center gap-2"><Wand2 size={18} className="text-primary" /> ตัวช่วยสร้างคอนเทนต์ (ภาพโพสต์ · แคปชั่น · สคริปต์วิดีโอ)</span>
);
