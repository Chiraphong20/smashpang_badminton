#!/usr/bin/env node
/**
 * คู่มือแบบรูปภาพ ขั้นที่ 1: แคปหน้าจอมือถือจริง + เก็บตำแหน่งปุ่มที่ต้องกด (marks.json)
 * ต้องรัน backend (3001) และ vite (3000) ในเครื่องก่อน · ใช้ฐานข้อมูลในเครื่องเท่านั้น และลบก๊วนเดโมทิ้งตอนจบ
 *   node scripts/guide-shots/capture.mjs <โฟลเดอร์ทำงาน> [--device=mobile|tablet|desktop]   แล้วต่อด้วย  node scripts/guide-shots/pages.mjs <โฟลเดอร์ทำงาน> <โฟลเดอร์ผลลัพธ์>
 */
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const API = 'http://127.0.0.1:3001/api', APP = 'http://127.0.0.1:3000', LIVE = 'https://smashpang.duckdns.org';
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const DEVICE = (process.argv.find(a => a.startsWith('--device=')) || '--device=mobile').split('=')[1]; // mobile | tablet | desktop
const V = { mobile: { width: 390, height: 844, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true }, tablet: { width: 820, height: 1180, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, desktop: { width: 1440, height: 900, deviceScaleFactor: 2 } }[DEVICE];
const LOW = { mobile: 560, tablet: 800, desktop: 640 }[DEVICE], TOPGAP = { mobile: 24, tablet: 80, desktop: 24 }[DEVICE]; // ระยะเลื่อนจอ (แท็บเล็ตมีแถบเมนูด้านบน)
const OUT = path.resolve(args[0]); fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const j = async (u, m = 'GET', b, t) => { const r = await fetch(API + u, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, data: await r.json().catch(() => ({})) }; };
for (let i = 0; i < 25; i++) { try { await Promise.all([fetch(API + '/health'), fetch(APP)]); break; } catch { await sleep(1000); } }

const ut = (await j('/auth/login', 'POST', { identifier: 'demovideo', password: 'demo1234' })).data.token;
if (!ut) throw new Error('ล็อกอินบัญชีเดโมในเครื่องไม่สำเร็จ');
const browser = await puppeteer.launch({ executablePath: ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p)), headless: true });
const marks = {};
const UNPAID = '[class~="z-[550]"]'; // หน้าต่างค้างชำระ

// หาปุ่ม/ช่องที่มองเห็นและไม่ถูกบัง จากข้อความ (หรือ css:...)
const FIND = `window.__find = (t, o = {}) => {
  const norm = e => (e.innerText || e.getAttribute('aria-label') || e.placeholder || '').replace(/\\s+/g, ' ').trim();
  const sel = t.startsWith('css:') ? t.slice(4) : (o.sel || 'button,a,[role=button],textarea,input,select');
  const all = [...document.querySelectorAll((o.in ? o.in.split(',').map(x => sel.split(',').map(s => x + ' ' + s).join(',')).join(',') : sel))].filter(e => e.checkVisibility() && !e.disabled && e.getBoundingClientRect().width);
  const m = t.startsWith('css:') ? all : all.filter(e => o.exact ? norm(e) === t : o.start ? norm(e).startsWith(t) : norm(e).includes(t));
  return m[o.last ? m.length - 1 : (o.nth || 0)];
}`;

async function open(gid, gt, onboard) {
  const p = await (await browser.createBrowserContext()).newPage();
  p.setDefaultTimeout(20000);
  p.on('dialog', d => d.accept());
  await p.setViewport(V);
  await p.evaluateOnNewDocument(FIND);
  await p.evaluateOnNewDocument(() => document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '*{scrollbar-width:none!important}::-webkit-scrollbar{display:none!important}'; document.head.append(s); }));
  if (gid) await p.evaluateOnNewDocument((g, t, u, ob) => { localStorage.setItem('sp_token_' + g, t); localStorage.setItem('sp_user_token', u); if (ob) for (const k of ['_hide', '_seen', '_decided']) localStorage.setItem('sp_onboard_' + g + k, k === '_hide' ? 'true' : '1'); }, gid, gt, ut, onboard);
  const click = async (t, o = {}) => { const ok = await p.evaluate((t, o) => { const e = window.__find(t, o); e?.click(); return !!e; }, t, o); if (!ok) throw new Error('ไม่พบปุ่ม ' + t); await sleep(o.wait ?? 700); };
  const shot = async (name, targets) => {
    await sleep(500);
    const r = await p.evaluate(ts => ts.map(([t, o]) => { let e = window.__find(t, o || {}); if (!e) return { miss: t }; if (o?.up) e = e.parentElement; /* up = กรอบทั้งกลุ่ม */ const b = e.getBoundingClientRect(); const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return { x: b.x, y: b.y, w: b.width, h: b.height, covered: !(top && (e.contains(top) || top.contains(e))) }; }), targets);
    r.forEach((m, i) => { if (m.miss || m.covered || m.y < 0 || m.y + m.h > V.height) console.log('!!', name, i + 1, JSON.stringify(m)); });
    marks[name] = r; await p.screenshot({ path: path.join(OUT, name + '.png') }); console.log(name);
  };
  const scrollTo = (t, o, dy) => p.evaluate((t, o, dy) => { const e = window.__find(t, o || {}); let s = e.parentElement; while (s && !(s.scrollHeight > s.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; (s || window).scrollBy(0, e.getBoundingClientRect().y - dy); }, t, o, dy);
  return { p, click, shot, scrollTo };
}
const mk = (i, name, rank, o = {}) => ({ id: 'u' + i, name, rank, gamesPlayed: 0, checkInTime: Date.now() + i, status: 'resting', balance: 0, courtBalance: 0, shuttleBalance: 0, shuttleCount: 0, snackBalance: 0, snackHistory: [], paidCourtFee: false, totalCourt: 0, totalShuttle: 0, totalSnack: 0, ...o });
const newGroup = async tag => { const gid = 'gi' + tag + Date.now().toString(36); await j('/me/groups', 'POST', { id: gid }, ut); return { gid, gt: (await j(`/me/groups/${gid}/enter`, 'POST', {}, ut)).data.token }; };

// 1) สมัคร/เข้าสู่ระบบ — แคปจากเว็บจริง (หน้าสาธารณะ มีปุ่ม LINE ครบ)
async function login() {
  const { p, shot } = await open();
  await p.goto(LIVE + '/?account', { waitUntil: 'networkidle2' }); await sleep(1200);
  await shot('login', [['LINE'], ['สมัครสมาชิก']]);
}
// 2) ก๊วนใหม่: เลือกรูปแบบ → เพิ่มสมาชิก
async function fresh() {
  const { gid, gt } = await newGroup('a');
  try {
    const { p, click, shot, scrollTo } = await open(gid, gt, true);
    await p.goto(`${APP}/?g=${gid}`, { waitUntil: 'networkidle2' }); await sleep(1500);
    await p.type('input', 'ก๊วนตีแบดวันเสาร์'); await p.select('select', '6'); await p.type('input[placeholder*="สนาม"]', 'สนามแบดใกล้บ้าน'); await sleep(300);
    await scrollTo('บันทึกและเริ่มใช้งาน', {}, V.height - 144);
    await shot('setup', [['เช่น ก๊วนวันอังคาร'], ['css:select'], ['เช่น สนาม ABC'], ['บันทึกและเริ่มใช้งาน']]);
    await click('บันทึกและเริ่มใช้งาน', { wait: 1200 });
    await shot('mode', [['นับเกม'], ['ยืนยันรูปแบบก๊วน']]);
    await click('ยืนยันรูปแบบก๊วน', { wait: 1500 });
    await click('เพิ่มสมาชิก'); await p.click('textarea');
    for (const n of ['ก้อง', 'เบน', 'ฟ้า S1', 'แพรว', 'มิว P', 'โอ๊ค']) { await p.keyboard.type(n); if (V.hasTouch) await p.keyboard.press('Enter'); else { await p.keyboard.down('Shift'); await p.keyboard.press('Enter'); await p.keyboard.up('Shift'); } }
    await shot('add', [['ลงชื่อจากไลน์'], ['css:textarea'], ['ถัดไป']]);
    await click('ถัดไป', { wait: 1000 });
    await shot('add2', [['P-', { exact: true, up: true }], ['นำเข้า']]);
  } finally { await j(`/me/groups/${gid}`, 'DELETE', { confirm: gid }, ut); }
}
// 3) ก๊วนที่ใช้มาแล้ว: เช็คอิน → จัดคอร์ท → จบเกม → เก็บเงิน → ค้างชำระ → สถิติ → ตั้งค่า
async function played() {
  const { gid, gt } = await newGroup('b');
  try {
    const N = [['ก้อง', 'S1'], ['เบน', 'P-'], ['ฟ้า', 'S2'], ['แพรว', 'N'], ['มิว', 'P'], ['โอ๊ค', 'S1'], ['นุ่น', 'BG2'], ['ต้น', 'S-2'], ['บอส', 'P'], ['จอย', 'N']];
    const day = 864e5, now = Date.now();
    const sess = (id, d, owe) => { const date = now - d * day; const gs = Array.from({ length: 9 }, (_, k) => { const s = [0, 1, 2, 3].map(x => (k * 3 + x * (k % 3 + 1)) % 10); const ids = [...new Set(s)]; for (let q = 0; ids.length < 4; q++) if (!ids.includes(q)) ids.push(q); return { id: id + 'g' + k, courtId: 'c1', courtName: 'คอร์ด 1', playedAt: date + k * 9e5, shuttlesUsed: 1, shuttleCostPerPerson: 25, courtFeePerPerson: 40, scoreA: k % 3 ? 1 : 0, scoreB: k % 3 ? 0 : 1, players: ids.map(x => ({ id: 'u' + x, name: N[x][0], rank: N[x][1] })) }; });
      return { id, date, mode: 'perGame', gameHistory: gs, paymentHistory: [], membersSnapshot: N.map(([n, r], x) => { const o = owe[x] || 0; return mk(x, n, r, { gamesPlayed: gs.filter(g => g.players.some(q => q.id === 'u' + x)).length, balance: o, courtBalance: o ? 40 : 0, shuttleBalance: o ? o - 40 : 0, status: o ? 'resting' : 'paid', totalCourt: 40, totalShuttle: 50 }); }) }; };
    await j(`/g/${gid}/name`, 'PUT', { name: 'ก๊วนตีแบดวันเสาร์' }, gt);
    const v = (await j(`/g/${gid}/state`, 'GET', null, gt)).data._version;
    await j(`/g/${gid}/state`, 'POST', { _version: v, sessionMode: 'perGame', members: N.map(([n, r], i) => mk(i, n, r)), sessionHistory: [sess('s1', 7, { 0: 90, 5: 115 }), sess('s2', 35, { 5: 90, 8: 65 })] }, gt);
    const { p, click, shot, scrollTo } = await open(gid, gt, true);
    await p.goto(`${APP}/?g=${gid}`, { waitUntil: 'networkidle2' }); await sleep(2500);
    const nav = (t, o = {}) => click(t, { in: 'nav', start: true, wait: 900, ...o });
    const top = () => p.evaluate(() => document.querySelectorAll('main,main *').forEach(e => { if (e.scrollTop) e.scrollTop = 0; }));

    await nav('สมาชิก');
    for (const n of ['ก้อง', 'เบน', 'ฟ้า']) await click(n, { in: 'main', wait: 250 });
    await scrollTo('เช็คอิน', { exact: true }, TOPGAP);
    await shot('checkin', [['สมาชิก', { in: 'nav' }], ['จอย', { in: 'main' }], ['ยังไม่มา', { start: true }]]);
    for (const n of ['แพรว', 'มิว', 'โอ๊ค', 'นุ่น', 'ต้น']) await click(n, { in: 'main', wait: 250 });

    await nav('จัดคอร์ท'); await top();
    await scrollTo('จัดอัตโนมัติ', {}, LOW);
    await shot('court', [['จัดคอร์ท', { in: 'nav' }], ['เลือกผู้เล่น', { sel: 'div,span', exact: true }], ['จัดอัตโนมัติ']]);
    await click('จัดอัตโนมัติ', { wait: 1500 });
    await shot('start', [['เริ่มเกม']]);
    await click('เริ่มเกม', { start: true, last: true, wait: 1500 }); await scrollTo('จบเกม', { exact: true }, LOW);
    await shot('playing', [['จบเกม', { exact: true }]]);
    await click('จบเกม', { exact: true, wait: 1300 });
    await shot('result', [['ทีม A ชนะ', { up: true }], ['เสมอ']]);
    await click('ทีม A ชนะ', { wait: 1800 });

    await nav('หน้าหลัก'); await top();
    const who = 'ก้อง'; // ได้ลงเกมแรกแน่นอน (เช็คอินคนแรก)
    await click('ค้างชำระ', { exact: true, in: 'main', last: true });
    await p.evaluate(g => { [...document.querySelectorAll('h2,h3')].find(x => x.innerText.includes('ลูกค้าที่เล่นวันนี้')).scrollIntoView({ block: 'start' }); if (g > 24) window.scrollBy(0, -g); }, TOPGAP);
    await shot('bills', [['หน้าหลัก', { in: 'nav' }], [who, { sel: 'p' }]]);
    await p.evaluate(n => { const e = [...document.querySelectorAll('p')].find(x => x.checkVisibility() && x.innerText.trim().startsWith(n)); e.click(); }, who); await sleep(900);
    await shot('pay', [['รับเงิน']]);
    await p.keyboard.press('Escape'); await sleep(600); await top(); await p.evaluate(() => window.scrollTo(0, 0));
    await click('ค้างชำระ', { start: true, wait: 900 }); await click('โอ๊ค', { start: true, in: UNPAID });
    await shot('unpaid', [['ทั้งหมด', { in: UNPAID }], ['คัดลอกยอดค้าง'], ['ชำระแล้ว', { exact: true, in: UNPAID }]]);
    await p.evaluate(s => document.querySelector(s + ' [aria-label="ปิด"]').click(), UNPAID); await sleep(500);
    await top(); await p.evaluate(() => window.scrollTo(0, 0));
    await shot('endday', [['จบวันและสรุปยอด']]);
    const up = async () => { await top(); await p.evaluate(() => window.scrollTo(0, 0)); };
    const SET = [['ราคาและรับเงิน'], ['ลงชื่อและคิว'], ['ระดับมือ']];
    if (DEVICE === 'desktop') { // คอม: เมนูอยู่แถบซ้ายครบอยู่แล้ว
      await nav('สถิติ', { wait: 1800 }); await up(); await shot('stats', []);
      await nav('ตั้งค่า'); await click('ราคาและรับเงิน'); await up(); await shot('settings', [['สถิติ', { in: 'nav', start: true }], ['ตั้งค่า', { in: 'nav', start: true }], ...SET]);
    } else {
      await click('เมนู', { in: 'nav', last: true }); await shot('menu', [['สถิติ', { exact: true }], ['ตั้งค่า', { exact: true }]]);
      await click('สถิติ', { exact: true, wait: 1800 }); await up(); await shot('stats', []);
      await click('สถิติ', { in: 'nav', last: true }); await click('ตั้งค่า', { exact: true, wait: 900 }); await click('ราคาและรับเงิน'); await up();
      await shot('settings', SET);
    }
  } finally { await j(`/me/groups/${gid}`, 'DELETE', { confirm: gid }, ut); }
}
const parts = { login, fresh, played }, only = args.slice(1); // ระบุชื่อส่วนท้ายคำสั่งเพื่อแคปซ้ำเฉพาะส่วน
const res = await Promise.allSettled(Object.entries(parts).filter(([k]) => !only.length || only.includes(k)).map(([, f]) => f()));
res.forEach(r => { if (r.reason) console.log('FAIL', r.reason.message); });
const MF = path.join(OUT, 'marks.json');
fs.writeFileSync(MF, JSON.stringify({ ...(fs.existsSync(MF) ? JSON.parse(fs.readFileSync(MF, 'utf8')) : {}), ...marks }, null, 1));
await browser.close();
