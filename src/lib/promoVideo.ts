/**
 * สร้างวิดีโอโปรโมทสั้น (แนวตั้ง 9:16) ในเบราว์เซอร์: วาดแอนิเมชันลง canvas แล้วอัดด้วย MediaRecorder
 * - Chrome/Edge/Safari รุ่นใหม่อัดเป็น MP4 ได้ (ใช้โพสต์ผ่านระบบตั้งเวลาได้) ถ้าไม่รองรับจะเป็น WebM (ดาวน์โหลดได้อย่างเดียว)
 * - อัดแบบเรียลไทม์ ต้องเปิดแท็บนี้ค้างไว้ตลอด ~14 วินาที
 */

export type PromoScene = {
  tag: string;
  headline: string; // ขึ้นบรรทัดใหม่ด้วย \n
  sub: string;
  bullets: string[];
  mascotSrc: string;
  host: string;
  colors: { bg1: string; bg2: string; ink: string; accent: string };
};

export const VIDEO_W = 720;
export const VIDEO_H = 1280;
const FPS = 30;
const HOOK_S = 3;
const BULLET_S = 2;
const CTA_S = 4;

export const promoDuration = (s: PromoScene) => HOOK_S + s.bullets.length * BULLET_S + CTA_S;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const easeBack = (t: number) => { const c = 1.70158; const x = clamp(t) - 1; return 1 + (c + 1) * x * x * x + c * x * x; };

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    // ภาษาไทยไม่มีเว้นวรรค: ตัดทีละตัวอักษรเมื่อเกินความกว้าง
    let line = '';
    for (const ch of Array.from(para)) {
      if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch;
    }
    out.push(line);
  }
  return out;
}

function drawFrame(ctx: CanvasRenderingContext2D, s: PromoScene, mascot: HTMLImageElement | null, t: number) {
  const W = VIDEO_W, H = VIDEO_H;
  const c = s.colors;
  const total = promoDuration(s);

  // พื้นหลัง + วงกลมลอย
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, c.bg1); g.addColorStop(1, c.bg2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.32)';
  ctx.beginPath(); ctx.arc(W - 40 + Math.sin(t) * 14, 120 + Math.cos(t * 0.8) * 14, 190, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(60 + Math.cos(t * 0.7) * 14, H - 160, 230, 0, Math.PI * 2); ctx.fill();

  ctx.textBaseline = 'alphabetic';
  const head = '"Outfit","IBM Plex Sans Thai",sans-serif';
  const body = '"Plus Jakarta Sans","IBM Plex Sans Thai",sans-serif';

  // ป้ายบนสุด
  const chipA = easeOut(t / 0.5);
  ctx.save(); ctx.globalAlpha = chipA; ctx.translate(0, (1 - chipA) * -20);
  ctx.font = `900 24px ${head}`;
  const w1 = ctx.measureText('SMASHPANG').width + 44;
  ctx.fillStyle = c.accent; rr(ctx, 50, 90, w1, 52, 26); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText('SMASHPANG', 72, 126);
  ctx.font = `800 24px ${body}`;
  const tagTxt = s.tag;
  const w2 = ctx.measureText(tagTxt).width + 44;
  ctx.fillStyle = '#fff'; rr(ctx, 50 + w1 + 14, 90, w2, 52, 26); ctx.fill();
  ctx.fillStyle = c.ink; ctx.fillText(tagTxt, 50 + w1 + 36, 126);
  ctx.restore();

  // หัวข้อ (ป๊อปเข้าทีละบรรทัด)
  ctx.font = `900 64px ${head}`;
  const lines = wrapLines(ctx, s.headline, W - 100);
  lines.forEach((ln, i) => {
    const a = easeBack((t - 0.3 - i * 0.25) / 0.6);
    if (a <= 0) return;
    ctx.save();
    ctx.globalAlpha = clamp(a);
    ctx.translate(50, 250 + i * 84 + (1 - clamp(a)) * 40);
    ctx.fillStyle = c.ink; ctx.fillText(ln, 0, 0);
    ctx.restore();
  });

  // ข้อความรอง
  const subA = easeOut((t - 1.2) / 0.6);
  ctx.save(); ctx.globalAlpha = subA * 0.85;
  ctx.font = `700 30px ${body}`; ctx.fillStyle = c.ink;
  wrapLines(ctx, s.sub, W - 100).forEach((ln, i) => ctx.fillText(ln, 50, 250 + lines.length * 84 + 20 + i * 44 + (1 - subA) * 20));
  ctx.restore();

  // ข้อดีทีละข้อ
  const by0 = 250 + lines.length * 84 + 120 + 40;
  s.bullets.forEach((b, i) => {
    const st = HOOK_S + i * BULLET_S;
    const a = easeBack((t - st) / 0.5);
    if (a <= 0) return;
    const y = by0 + i * 112;
    ctx.save();
    ctx.globalAlpha = clamp(a);
    ctx.translate((1 - clamp(a)) * -120, 0);
    ctx.shadowColor = 'rgba(0,0,0,.08)'; ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#fff'; rr(ctx, 50, y, W - 220, 90, 26); ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = c.accent; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(78, y + 46); ctx.lineTo(90, y + 58); ctx.lineTo(112, y + 34); ctx.stroke();
    ctx.fillStyle = c.ink; ctx.font = `800 30px ${body}`;
    let txt = b;
    while (ctx.measureText(txt).width > W - 220 - 130 && txt.length > 1) txt = txt.slice(0, -1);
    ctx.fillText(txt === b ? txt : txt + '…', 130, y + 58);
    ctx.restore();
  });

  // มาสคอตเด้งๆ
  if (mascot && mascot.naturalWidth) {
    const mw = 300, mh = mw * (mascot.naturalHeight / mascot.naturalWidth);
    const pop = easeBack((t - 0.2) / 0.8);
    const bob = Math.sin(t * 3.2) * 10;
    ctx.save();
    ctx.translate(W - mw / 2 - 10, H - 190 - mh / 2 + bob);
    ctx.scale(clamp(pop, 0, 1.2), clamp(pop, 0, 1.2));
    ctx.rotate(Math.sin(t * 2.4) * 0.05);
    ctx.drawImage(mascot, -mw / 2, -mh / 2, mw, mh);
    ctx.restore();
  }

  // ท้ายคลิป: CTA กระพริบ
  const ctaStart = total - CTA_S;
  const ca = easeOut((t - ctaStart) / 0.6);
  if (ca > 0) {
    ctx.save(); ctx.globalAlpha = ca;
    const pulse = 1 + Math.sin(t * 6) * 0.03;
    ctx.translate(50 + 190, H - 110);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = c.accent; rr(ctx, -190, -40, 380, 80, 40); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `900 34px ${body}`; ctx.textAlign = 'center';
    ctx.fillText('เปิดก๊วนฟรี →', 0, 12);
    ctx.restore();
    ctx.save(); ctx.globalAlpha = ca; ctx.fillStyle = c.ink; ctx.font = `800 26px ${body}`;
    ctx.fillText(s.host, 50, H - 40);
    ctx.restore();
  }

  // แถบความคืบหน้า
  ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.fillRect(0, H - 8, W, 8);
  ctx.fillStyle = c.accent; ctx.fillRect(0, H - 8, W * clamp(t / total), 8);
}

function pickMime(): string {
  const cands = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return cands.find(m => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
}

export const videoRecordingSupported = () =>
  typeof MediaRecorder !== 'undefined' && !!pickMime() && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(res => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}

export async function renderPromoVideo(
  scene: PromoScene,
  onProgress?: (p: number) => void,
  previewCanvas?: HTMLCanvasElement | null,
): Promise<{ blob: Blob; mime: string; isMp4: boolean }> {
  const mime = pickMime();
  if (!mime) throw new Error('เบราว์เซอร์นี้ยังอัดวิดีโอไม่ได้ ลองใช้ Chrome หรือ Edge');
  if (document.fonts?.ready) await document.fonts.ready;
  const mascot = await loadImage(scene.mascotSrc);

  const canvas = previewCanvas || document.createElement('canvas');
  canvas.width = VIDEO_W; canvas.height = VIDEO_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('สร้าง canvas ไม่สำเร็จ');

  const stream = canvas.captureStream(FPS);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<void>(res => { rec.onstop = () => res(); });

  const total = promoDuration(scene);
  drawFrame(ctx, scene, mascot, 0);
  rec.start(250);
  const t0 = performance.now();
  await new Promise<void>(resolve => {
    const tick = () => {
      const t = (performance.now() - t0) / 1000;
      drawFrame(ctx, scene, mascot, Math.min(t, total));
      onProgress?.(clamp(t / total));
      if (t >= total + 0.3) resolve(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  rec.stop();
  stream.getTracks().forEach(tr => tr.stop());
  await done;
  const blob = new Blob(chunks, { type: mime.split(';')[0] });
  return { blob, mime, isMp4: mime.startsWith('video/mp4') };
}
