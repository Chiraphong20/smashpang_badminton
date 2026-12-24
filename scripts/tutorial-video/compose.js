/* ประกอบวิดีโอสอนจากเฟรมหน้าจอจริง (raw/frames + events.json) → canvas 720x1280 → MediaRecorder
 * ทำงานในหน้าเว็บที่เปิดโดย compose.mjs */
(function () {
  const W = 720, H = 1280, TOPH = 135;
  const FONT = '"Leelawadee UI","Tahoma","IBM Plex Sans Thai",sans-serif';
  const INK = '#0f2a6b', BLUE = '#2563eb';
  const CH = { 1: ['เพิ่มสมาชิก', '#2563eb'], 2: ['จัดลงคอร์ท', '#059669'], 3: ['จบเกม', '#e11d48'], 4: ['ปิดท้ายวัน', '#7c3aed'] };
  const INTRO = 3.5, OUTRO = 4.5;

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const eo = t => 1 - Math.pow(1 - clamp(t), 3);
  const eio = t => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const lerp = (a, b, t) => a + (b - a) * t;
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function txt(ctx, s, x, y, size, color, weight = 700, align = 'left') { ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(s, x, y); ctx.textAlign = 'left'; }
  function bg(ctx, t) {
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, '#eaf3ff'); g.addColorStop(1, '#bfdbfe');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.3)';
    ctx.beginPath(); ctx.arc(W - 30 + Math.sin(t) * 12, 90, 170, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(40, H - 120 + Math.cos(t * .8) * 12, 200, 0, 7); ctx.fill();
  }
  function cursorShape(ctx, x, y, press) {
    ctx.save(); ctx.translate(x, y); const s = press ? 0.86 : 1; ctx.scale(s * 1.25, s * 1.25);
    ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 38); ctx.lineTo(10, 29); ctx.lineTo(18, 46); ctx.lineTo(26, 42); ctx.lineTo(18, 26); ctx.lineTo(31, 26); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }

  const imgs = {};
  const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });

  let D = null, frames = [], curs = [], taps = [], caps = [], dur = 0, scale = 1;
  const cache = new Map();
  function getFrame(i) {
    if (cache.has(i)) return cache.get(i);
    const im = new Image(); im.src = 'raw/frames/' + frames[i].file; cache.set(i, im); return im;
  }
  function evictFrames(cur) {
    for (const k of cache.keys()) if (k < cur - 2) cache.delete(k);
  }
  let lastGood = null;

  async function prep(data) {
    D = data;
    const ev = D.events;
    const start = ev.find(e => e.type === 'start').t, end = ev.find(e => e.type === 'end').t;
    dur = end - start;
    frames = ev.filter(e => e.type === 'frame').map(e => ({ ...e, t: e.t - start })).filter(f => f.t > -0.5).sort((a, b) => a.t - b.t);
    // ให้เฟรมแรกเริ่มที่ 0
    if (frames.length) frames[0].t = Math.min(frames[0].t, 0);
    curs = ev.filter(e => e.type === 'cur').map(e => ({ ...e, t: e.t - start }));
    taps = ev.filter(e => e.type === 'tap').map(e => e.t - start);
    caps = ev.filter(e => e.type === 'cap').map(e => ({ ...e, t: e.t - start }));
    scale = W / D.w;
    imgs.blue = await load('/mascot-blue-racket.webp'); imgs.racket = await load('/mascot-racket.webp'); imgs.peek = await load('/mascot-peek.webp');
    return INTRO + dur + OUTRO;
  }

  function cursorAt(t) {
    // ตำแหน่ง (หน่วย CSS px ของวิวพอร์ต)
    let px = D.vw / 2, py = D.vh - 60;
    for (const c of curs) {
      if (t >= c.t) {
        const k = eio((t - c.t) / c.dur);
        if (k >= 1) { px = c.x; py = c.y; continue; }
        return { x: lerp(px, c.x, k), y: lerp(py, c.y, k), moving: true };
      } else break;
    }
    return { x: px, y: py, moving: false };
  }

  let frameIdx = 0;
  function drawIntro(ctx, lt, T) {
    bg(ctx, T);
    const a = eo(lt / 0.6);
    txt(ctx, 'SMASHPANG', W / 2, 230, 34, BLUE, 900, 'center');
    ctx.save(); ctx.globalAlpha = a; ctx.translate(0, (1 - a) * 40);
    txt(ctx, 'สอนใช้งานจากหน้าจอจริง', W / 2, 340, 56, INK, 900, 'center');
    txt(ctx, 'เพิ่มสมาชิก → จัดลงคอร์ท → จบเกม', W / 2, 410, 32, INK, 800, 'center');
    ctx.restore();
    [1, 2, 3].forEach((n, i) => {
      const k = eo((lt - 0.6 - i * 0.3) / 0.4); ctx.save(); ctx.globalAlpha = k; ctx.translate((1 - k) * -50, 0);
      ctx.fillStyle = '#fff'; rr(ctx, 130, 470 + i * 100, 460, 80, 40); ctx.fill();
      ctx.fillStyle = CH[n][1]; ctx.beginPath(); ctx.arc(180, 510 + i * 100, 28, 0, 7); ctx.fill();
      txt(ctx, String(n), 180, 522 + i * 100, 32, '#fff', 900, 'center'); txt(ctx, CH[n][0], 235, 522 + i * 100, 34, INK, 800);
      ctx.restore();
    });
    mascot(ctx, 'blue', W / 2, 1020, 400, T);
  }
  function mascot(ctx, k, cx, cy, w, t) {
    const im = imgs[k]; if (!im) return; const h = w * im.naturalHeight / im.naturalWidth;
    ctx.save(); ctx.translate(cx, cy + Math.sin(t * 3.2) * 8); ctx.rotate(Math.sin(t * 2.2) * 0.04); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
  }
  function drawOutro(ctx, lt, T) {
    bg(ctx, T);
    const a = eo(lt / 0.6);
    ctx.save(); ctx.globalAlpha = a;
    txt(ctx, 'ง่ายแค่นี้เอง!', W / 2, 270, 64, INK, 900, 'center');
    txt(ctx, 'จัดคิว · คิดเงิน · สถิติ ครบในที่เดียว', W / 2, 340, 32, INK, 800, 'center');
    ctx.restore();
    mascot(ctx, 'racket', W / 2, 700, 420, T);
    const pulse = 1 + Math.sin(T * 6) * 0.03;
    ctx.save(); ctx.translate(W / 2, 1050); ctx.scale(pulse, pulse); ctx.fillStyle = BLUE; rr(ctx, -250, -50, 500, 100, 50); ctx.fill();
    txt(ctx, 'เปิดก๊วนฟรี →', 0, 14, 40, '#fff', 900, 'center'); ctx.restore();
    txt(ctx, 'smashpang.duckdns.org', W / 2, 1160, 34, INK, 800, 'center');
  }
  function drawMain(ctx, t, T) {
    bg(ctx, T);
    // เฟรมหน้าจอจริง
    while (frameIdx + 1 < frames.length && frames[frameIdx + 1].t <= t) frameIdx++;
    const im = getFrame(frameIdx);
    for (let k = 1; k <= 90; k++) if (frameIdx + k < frames.length) getFrame(frameIdx + k);
    evictFrames(frameIdx);
    const fh = Math.round(D.h * scale);
    ctx.save(); ctx.shadowColor = 'rgba(15,42,107,.25)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = -4;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, TOPH, W, H - TOPH); ctx.restore();
    if (im && im.complete && im.naturalWidth) lastGood = im;
    if (lastGood) ctx.drawImage(lastGood, 0, TOPH, W, fh);
    // เมาส์ + วงกด
    const c = cursorAt(t);
    const X = c.x * D.w / D.vw * scale, Y = TOPH + c.y * D.h / D.vh * scale;
    const lastTap = taps.filter(x => x <= t).pop();
    const since = lastTap == null ? 9 : t - lastTap;
    if (since < 0.6) {
      ctx.save(); ctx.globalAlpha = 1 - since / 0.6; ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(X, Y, 16 + since / 0.6 * 52, 0, 7); ctx.stroke(); ctx.restore();
    }
    cursorShape(ctx, X, Y, since < 0.18);
    // แถบคำบรรยายด้านบน
    ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillRect(0, 0, W, TOPH);
    const cp = caps.filter(x => x.t <= t).pop();
    if (cp) {
      const col = CH[cp.ch][1], a = eo((t - cp.t) / 0.35);
      ctx.save(); ctx.globalAlpha = a; ctx.translate(0, (1 - a) * 10);
      ctx.font = `900 24px ${FONT}`; const pw = 70 + ctx.measureText(CH[cp.ch][0]).width + 22;
      ctx.fillStyle = col; rr(ctx, 24, 14, pw, 44, 22); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(46, 36, 15, 0, 7); ctx.fill();
      txt(ctx, String(cp.ch), 46, 43, 20, col, 900, 'center'); txt(ctx, CH[cp.ch][0], 70, 45, 24, '#fff', 900);
      txt(ctx, `ขั้น ${cp.step}`, 24 + pw + 14, 46, 24, col, 900, 'left');
      cp.text.split('\n').forEach((ln, i) => txt(ctx, ln, 24, 92 + i * 33, 25, INK, 800));
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.fillRect(0, TOPH - 2, W, 2);
  }
  function draw(ctx, T) {
    ctx.textBaseline = 'alphabetic';
    if (T < INTRO) return drawIntro(ctx, T, T);
    if (T >= INTRO + dur) return drawOutro(ctx, T - INTRO - dur, T);
    drawMain(ctx, T - INTRO, T);
  }

  window.Compose = {
    W, H, prep,
    async record(canvas, total) {
      const mime = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
      const ctx = canvas.getContext('2d');
      frameIdx = 0; lastGood = null; draw(ctx, 0);
      const stream = canvas.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4000000 });
      const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
      const stopped = new Promise(r => (rec.onstop = r));
      // รอให้เฟรมแรกโหลด
      for (let i = 0; i < Math.min(80, frames.length); i++) { try { await getFrame(i).decode(); } catch (e) { /* ignore */ } }
      await new Promise(r => setTimeout(r, 500));
      rec.start(250);
      const t0 = performance.now();
      await new Promise(res => { const tick = () => { const t = (performance.now() - t0) / 1000; draw(ctx, Math.min(t, total - 0.001)); if (t >= total + 0.3) res(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      rec.stop(); await stopped;
      const blob = new Blob(chunks, { type: mime.split(';')[0] });
      return { mime, size: blob.size, url: await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); }) };
    },
    async frame(canvas, T) {
      const ctx = canvas.getContext('2d');
      frameIdx = 0;
      const t = T - INTRO;
      if (t >= 0 && t < dur) {
        while (frameIdx + 1 < frames.length && frames[frameIdx + 1].t <= t) frameIdx++;
        const im = getFrame(frameIdx);
        try { await im.decode(); } catch (e) { /* ignore */ }
      }
      draw(ctx, T);
      return canvas.toDataURL('image/png');
    },
  };
})();
