#!/usr/bin/env node
/**
 * วิดีโอสอนจากหน้าจอแอปจริง: รันแอปในเครื่อง (backend :3001 + vite :3000 + MySQL docker) แล้วสั่งเบราว์เซอร์กดตามขั้นตอนจริง
 * เก็บเฟรมหน้าจอ (CDP screencast) + ตำแหน่งเมาส์/คำบรรยาย แล้วให้ compose.mjs ประกอบเป็น MP4
 *   node scripts/tutorial-video/real.mjs --dry    # ซ้อมกดอย่างเดียว เก็บภาพเช็กจุดสำคัญ
 *   node scripts/tutorial-video/real.mjs          # เก็บเฟรมจริง → OUT_DIR/raw (frames/ + events.json)
 * ใช้ฐานข้อมูลในเครื่องเท่านั้น: สร้างบัญชี demovideo + ก๊วนใหม่ทุกครั้ง แล้วลบก๊วนทิ้งตอนจบ
 */
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const API = process.env.API || 'http://127.0.0.1:3001/api';
const APP = process.env.APP || 'http://127.0.0.1:3000';
const OUT = process.env.OUT_DIR || path.resolve('tmp-tutorial');
const DRY = process.argv.includes('--dry');
const RAW = path.join(OUT, 'raw');
const VW = 390, VH = 620, DSF = 1.846;
fs.rmSync(RAW, { recursive: true, force: true });
fs.mkdirSync(path.join(RAW, 'frames'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));
const j = async (url, method = 'GET', body, token) => {
  const r = await fetch(API + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
};

// ── บัญชีเดโม + ก๊วนใหม่ (ฐานข้อมูลในเครื่อง) ──
let ut = (await j('/auth/login', 'POST', { identifier: 'demovideo', password: 'demo1234' })).data.token;
if (!ut) ut = (await j('/auth/register', 'POST', { email: 'demovideo@example.com', username: 'demovideo', password: 'demo1234' })).data.token;
if (!ut) throw new Error('สร้าง/ล็อกอินบัญชีเดโมไม่สำเร็จ (backend รันอยู่ไหม?)');
const gid = 'dv' + Date.now().toString(36);
await j('/me/groups', 'POST', { id: gid }, ut);
const gt = (await j(`/me/groups/${gid}/enter`, 'POST', {}, ut)).data.token;

const browserPath = process.env.BROWSER_PATH || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const browser = await puppeteer.launch({ executablePath: browserPath, headless: true });
const p = await browser.newPage();
p.setDefaultTimeout(8000);
await p.setViewport({ width: VW, height: VH, deviceScaleFactor: DSF, isMobile: true, hasTouch: true });
await p.evaluateOnNewDocument((g, t) => {
  localStorage.setItem('sp_token_' + g, t);
  for (const k of ['_hide', '_seen', '_decided']) localStorage.setItem('sp_onboard_' + g + k, k === '_hide' ? 'true' : '1');
}, gid, gt);

const events = [];
let t0 = Date.now();
const now = () => (Date.now() - t0) / 1000;
const log = (e) => events.push({ t: now(), ...e });
let cx = VW / 2, cy = VH - 60;

const visibleText = (t, o = {}) => p.evaluate((t, o) => {
  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  const els = [...document.querySelectorAll(o.sel || 'button,a,[role=button]')].filter(e => e.offsetParent !== null && !e.disabled);
  const m = els.filter(e => o.exact ? norm(e.innerText) === t : norm(e.innerText).includes(t));
  const e = m[o.nth || 0];
  if (!e) return null;
  e.setAttribute('data-vt', '1');
  return true;
}, t, o);

async function rectOf(t, o = {}) {
  const ok = await visibleText(t, o);
  if (!ok) throw new Error('ไม่พบปุ่ม: ' + t);
  await p.evaluate(() => document.querySelector('[data-vt]').scrollIntoView({ behavior: 'smooth', block: 'center' }));
  await sleep(750);
  const r = await p.evaluate(() => { const e = document.querySelector('[data-vt]'); const b = e.getBoundingClientRect(); e.removeAttribute('data-vt'); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }; });
  return r;
}
async function move(x, y, dur = 0.8) { log({ type: 'cur', x, y, dur }); cx = x; cy = y; await sleep(dur * 1000); }
async function tap(t, o = {}) {
  const r = await rectOf(t, o);
  await move(r.x, r.y, 0.85);
  log({ type: 'tap' });
  await p.mouse.click(r.x, r.y);
  await sleep(o.wait ?? 900);
}
async function point(t, o = {}) { const r = await rectOf(t, o); await move(r.x, r.y, 0.85); await sleep(o.wait ?? 600); }
const cap = (ch, step, text) => log({ type: 'cap', ch, step, text });
const shot = async n => { if (DRY) await p.screenshot({ path: path.join(OUT, 'shots', n + '.png') }); };
const btns = () => p.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | '));

// ── ก่อนอัด: ตั้งชื่อก๊วน + เลือกโหมด ──
await p.goto(`${APP}/?g=${gid}`, { waitUntil: 'networkidle2' });
await sleep(1200);
await p.type('input', 'ก๊วนตัวอย่าง');
await visibleText('บันทึกและเริ่มใช้งาน'); await p.evaluate(() => document.querySelector('[data-vt]').click());
await sleep(900);
await visibleText('ยืนยันรูปแบบก๊วน'); await p.evaluate(() => document.querySelector('[data-vt]').click());
await sleep(1200);
await p.evaluate(() => window.scrollTo(0, 0));

// ── เริ่มอัด ──
const client = await p.createCDPSession();
let n = 0;
if (!DRY) {
  client.on('Page.screencastFrame', async ev => {
    const f = `${String(n++).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(RAW, 'frames', f), Buffer.from(ev.data, 'base64'));
    events.push({ type: 'frame', t: (ev.metadata.timestamp * 1000 - t0) / 1000, file: f });
    client.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {});
  });
  t0 = Date.now();
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: Math.round(VW * DSF), maxHeight: Math.round(VH * DSF), everyNthFrame: 1 });
}
log({ type: 'start' });
await sleep(1500);
const steps = [];
const S = (name, fn) => steps.push([name, fn]);

S('1.1 เปิดหน้าเพิ่มสมาชิก', async () => {
  cap(1, 1, 'กดปุ่ม “เพิ่มสมาชิก” ที่หน้าหลัก');
  await tap('เพิ่มสมาชิก', { exact: false, wait: 1200 });
  await shot('s1');
});
S('1.2 พิมพ์รายชื่อ', async () => {
  cap(1, 2, 'พิมพ์ชื่อบรรทัดละ 1 คน\nหรือกดปุ่มเขียว “ลงชื่อจากไลน์” แล้ววางรายชื่อ');
  await point('ลงชื่อจากไลน์', { wait: 900 });
  const r = await rectOf('', { sel: 'textarea' }).catch(() => null);
  await p.evaluate(() => { const t = document.querySelector('textarea'); t.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  await sleep(700);
  const box = await p.evaluate(() => { const b = document.querySelector('textarea').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + 40 }; });
  await move(box.x, box.y, 0.8); log({ type: 'tap' }); await p.mouse.click(box.x, box.y); await sleep(400);
  await p.keyboard.type('ก้อง\nเบน\nฟ้า\nแพรว\nมิว\nโอ๊ค\nนุ่น\nต้น', { delay: 70 });
  await sleep(900);
  await shot('s2');
});
S('1.3 เลือกระดับมือ', async () => {
  cap(1, 3, 'กด “ถัดไป” แล้วเลือกระดับมือของแต่ละคน\nระบบจำระดับมือไว้ให้ครั้งหน้า');
  await tap('ถัดไป', { wait: 1200 });
  await shot('s3a');
  await tap('N', { exact: true, wait: 500 }).catch(() => {});
  await tap('S1', { exact: true, wait: 500, nth: 1 }).catch(() => {});
  await sleep(600);
  await shot('s3b');
});
S('1.4 นำเข้า', async () => {
  cap(1, 4, 'กด “นำเข้า” คนจะขึ้นในรายการวันนี้');
  await tap('นำเข้า', { wait: 1500 });
  await shot('s4');
});
S('2.1 จัดอัตโนมัติ', async () => {
  cap(2, 1, 'ไปที่ “จัดคอร์ท” แล้วกด “จัดอัตโนมัติ”\nระบบเลือกคนให้ครบ 4 คน');
  await tap('จัดคอร์ท', { exact: true, wait: 1400 });
  await tap('จัดอัตโนมัติ', { wait: 1500 });
  await shot('s5');
});
S('2.2 เริ่มเกม', async () => {
  cap(2, 2, 'ครบ 4 คนแล้ว กด “▶ เริ่มเกม”\nเวลาจะเริ่มเดิน');
  await sleep(1200);
  await tap('เริ่มเกม (Enter)', { wait: 2800 });
  await shot('s6');
});
S('2.3 เพิ่มคิว', async () => {
  cap(2, 3, 'จัดคิวชุดต่อไปล่วงหน้าได้ที่ “เพิ่มคิว”');
  await tap('เพิ่มคิว', { exact: false, wait: 1300 });
  await shot('s7');
  console.log('QUEUE MODAL BUTTONS:', await btns());
});

S('2.3b จัดคิวอัตโนมัติ+บันทึก', async () => {
  await tap('จัดอัตโนมัติ', { wait: 1300 });
  await shot('s8');
  await tap('บันทึก', { exact: true, wait: 1500 });
  await shot('s9');
});
S('3.1 กดจบเกม', async () => {
  cap(3, 1, 'ตีเสร็จแล้ว กดปุ่ม “จบเกม” ที่คอร์ทนั้น');
  await tap('จบเกม', { exact: true, wait: 1500 });
  await shot('s10');
});
S('3.2 เลือกทีมชนะ', async () => {
  cap(3, 2, 'เลือกทีมที่ชนะ (หรือกดข้ามก็ได้)\nระบบคิดค่าสนามและค่าลูกเข้าบิลให้เอง');
  await sleep(1300);
  await tap('ทีม A ชนะ', { wait: 2000 });
  await shot('s11');
});
S('3.3 คิวถัดไป', async () => {
  cap(3, 3, 'ถ้ามีคิวรออยู่ ระบบจะเด้งถามเอง\nกด “เริ่มตีที่คอร์ท 1 เลย” เกมถัดไปเริ่มทันที');
  await sleep(1800);
  await tap('เริ่มตีที่', { wait: 2200 });
  await shot('s11b');
});
S('4.1 ดูยอดหน้าหลัก', async () => {
  cap(4, 1, 'กลับที่ “หน้าหลัก” กด “ค้างชำระ”\nดูว่าใครต้องจ่ายเท่าไหร่ (ตัวอย่าง ฿65 ต่อคน)');
  await tap('หน้าหลัก', { exact: true, wait: 1400 });
  await tap('ค้างชำระ', { wait: 1500 });
  await p.evaluate(() => window.scrollBy({ top: 260, behavior: 'smooth' }));
  await sleep(2600);
  await shot('s12');
});
S('4.2 จบวัน', async () => {
  cap(4, 2, 'เก็บเงินครบแล้ว กด “จบวันและสรุปยอด”\nระบบเก็บสรุปไว้ดูใน “ประวัติ” และ “สถิติ”');
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
  await sleep(900);
  await point('จบวันและสรุปยอด', { wait: 2600 });
  await shot('s13');
});
for (const [name, fn] of steps) {
  try { await fn(); } catch (e) { console.log('FAILED STEP', name, e.message); await shot('fail-' + name.slice(0, 3)); if (DRY) break; }
}
if (DRY) { console.log('events', events.length); }
else {
  await sleep(1500);
  log({ type: 'end' });
  await client.send('Page.stopScreencast');
  fs.writeFileSync(path.join(RAW, 'events.json'), JSON.stringify({ w: Math.round(VW * DSF), h: Math.round(VH * DSF), vw: VW, vh: VH, events }, null, 1));
  console.log('frames', n, 'events', events.length);
}
await browser.close();
await j(`/me/groups/${gid}`, 'DELETE', { confirm: gid }, ut);
