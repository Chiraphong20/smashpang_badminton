#!/usr/bin/env node
/**
 * แคปหน้าจอแอปจริงสำหรับคู่มือบนหน้าแรก (public/guide/shots/<device>-<step>.webp)
 * ต้องรันแอปในเครื่องก่อน: docker compose up -d · node backend/server.js · npx vite --port=3000
 *   npm i --no-save puppeteer-core
 *   node scripts/guide-shots/shots.mjs
 * ใช้ฐานข้อมูลในเครื่องเท่านั้น (สร้างก๊วนเดโมใหม่ทุกอุปกรณ์ แล้วลบทิ้งตอนจบ)
 */
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const API = process.env.API || 'http://127.0.0.1:3001/api';
const APP = process.env.APP || 'http://127.0.0.1:3000';
const OUT = process.env.OUT_DIR || path.resolve('public/guide/shots');
fs.mkdirSync(OUT, { recursive: true });

const DEVICES = {
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tablet: { width: 820, height: 1180, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true },
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
const j = async (url, method = 'GET', body, token) => {
  const r = await fetch(API + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(() => ({})) };
};

let ut = (await j('/auth/login', 'POST', { identifier: 'demovideo', password: 'demo1234' })).data.token;
if (!ut) ut = (await j('/auth/register', 'POST', { email: 'demovideo@example.com', username: 'demovideo', password: 'demo1234' })).data.token;
if (!ut) throw new Error('ล็อกอินบัญชีเดโมไม่สำเร็จ (backend รันอยู่ไหม?)');

const browserPath = process.env.BROWSER_PATH || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));
const browser = await puppeteer.launch({ executablePath: browserPath, headless: true });

const norm = s => (s || '').replace(/\s+/g, ' ').trim();

const ONLY = (process.env.DEVICES || '').split(',').filter(Boolean);
for (const [dev, vp] of Object.entries(DEVICES)) {
  if (ONLY.length && !ONLY.includes(dev)) continue;
  const gid = 'gs' + dev[0] + Date.now().toString(36);
  await j('/me/groups', 'POST', { id: gid }, ut);
  const gt = (await j(`/me/groups/${gid}/enter`, 'POST', {}, ut)).data.token;
  const p = await browser.newPage();
  p.setDefaultTimeout(8000);
  await p.setViewport(vp);
  const shot = async name => { await sleep(700); await p.screenshot({ path: path.join(OUT, `${dev}-${name}.webp`), type: 'webp', quality: 78 }); console.log(dev, name); };
  const click = async (t, o = {}) => {
    const ok = await p.evaluate((t, o) => {
      const els = [...document.querySelectorAll('button,a,[role=button]')].filter(e => e.offsetParent !== null && !e.disabled);
      const m = els.filter(e => { const s = (e.innerText || '').replace(/\s+/g, ' ').trim(); return o.exact ? s === t : o.start ? s.startsWith(t) : s.includes(t); });
      const e = m[o.nth || 0]; if (!e) return false; e.click(); return true;
    }, t, o);
    if (!ok) throw new Error(`${dev}: ไม่พบปุ่ม ${t}`);
    await sleep(o.wait ?? 900);
  };

  // 1) หน้าสมัคร/เข้าสู่ระบบ (ยังไม่ล็อกอิน)
  await p.goto(`${APP}/?account`, { waitUntil: 'networkidle2' });
  await sleep(800);
  await shot('login');

  // 2) เข้าก๊วนใหม่ → ตั้งชื่อ → เลือกโหมด
  await p.evaluateOnNewDocument((g, t) => {
    localStorage.setItem('sp_token_' + g, t);
    for (const k of ['_hide', '_seen', '_decided']) localStorage.setItem('sp_onboard_' + g + k, k === '_hide' ? 'true' : '1');
  }, gid, gt);
  await p.goto(`${APP}/?g=${gid}`, { waitUntil: 'networkidle2' });
  await sleep(1200);
  await p.type('input', 'ก๊วนตีแบดวันเสาร์');
  await click('บันทึกและเริ่มใช้งาน');
  await sleep(600);
  await shot('mode');
  await click('ยืนยันรูปแบบก๊วน', { wait: 1200 });

  // 3) เพิ่มสมาชิก
  await click('เพิ่มสมาชิก');
  await p.click('textarea');
  // คอม: Enter = ถัดไป จึงใช้ Shift+Enter ขึ้นบรรทัดใหม่ (มือถือ/แท็บเล็ตใช้ได้เหมือนกัน)
  const names = ['ก้อง', 'เบน', 'ฟ้า', 'แพรว', 'มิว', 'โอ๊ค', 'นุ่น', 'ต้น'];
  for (let i = 0; i < names.length; i++) {
    await p.keyboard.type(names[i], { delay: 15 });
    if (i < names.length - 1) { await p.keyboard.down('Shift'); await p.keyboard.press('Enter'); await p.keyboard.up('Shift'); }
  }
  await shot('add');
  await click('ถัดไป', { wait: 900 });
  await click('นำเข้า', { wait: 1500 });

  // 4) จัดลงคอร์ท → เริ่มเกม
  await click('จัดคอร์ท', { start: true, wait: 1300 });
  await click('จัดอัตโนมัติ', { wait: 1500 });
  await shot('start');
  await click('เริ่มเกม (Enter)', { wait: 1500 });

  // 5) จบเกม → ดูยอดค้างชำระ
  await click('จบเกม', { exact: true, wait: 1300 });
  await click('ทีม A ชนะ', { wait: 1800 });
  await click('หน้าหลัก', { start: true, wait: 1300 });
  await click('ค้างชำระ', { wait: 1500 });
  await p.evaluate(() => { const e = [...document.querySelectorAll('h2,h3,p,span')].find(x => (x.innerText || '').includes('ลูกค้าที่เล่นวันนี้')); e && e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -12); });
  await shot('bills');

  // 6) สถิติ
  await click('สถิติ', { start: true, wait: 1800 });
  await p.evaluate(() => window.scrollTo(0, 0));
  await shot('stats');

  await p.close();
  await j(`/me/groups/${gid}`, 'DELETE', { confirm: gid }, ut);
}
await browser.close();
