#!/usr/bin/env node
/**
 * ภาพ "SmashPang ทำอะไรได้บ้าง" (การ์ดฟีเจอร์ + มาสคอต) แนวตั้ง 1080×1350 และแนวนอน 1920×1080 (คมชัด 2 เท่า)
 *   node scripts/guide-shots/features.mjs <โฟลเดอร์ผลลัพธ์>
 */
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ClipboardCheck, Shuffle, Ticket, QrCode, Clock, MonitorSmartphone, Trophy, Megaphone } from 'lucide-react';

const OUT = path.resolve(process.argv[2]); fs.mkdirSync(OUT, { recursive: true });
const pub = f => `data:image/${path.extname(f).slice(1)};base64,${fs.readFileSync(path.resolve('public', f)).toString('base64')}`;
const icon = I => renderToStaticMarkup(createElement(I, { size: 34, strokeWidth: 2.4 }));
// [หัวข้อ, คำอธิบาย, ไอคอน, สีไอคอน, พื้นการ์ด, มาสคอต, สไตล์มาสคอต]
const CARDS = [
  ['ลงชื่อและเช็คอิน', 'วางรายชื่อจากกลุ่มไลน์ หรือส่งลิงก์ให้เพื่อนลงเอง', ClipboardCheck, '#0d9488', '#e3f8f3', 'modes/fun-mascot.webp', 'width:205px;right:-14px;bottom:-6px'],
  ['จัดคอร์ทอัตโนมัติ', 'คนรอนาน เล่นน้อย ได้ลงก่อน จะจัดเองก็ได้', Shuffle, '#2563eb', '#e8f0ff', 'mascot-racket.webp', 'width:172px;right:2px;bottom:-6px'],
  ['เลือกเล่นได้ 4 แบบ', 'นับเกม บุฟเฟต์ หารเท่า สุ่มเพื่อน', Ticket, '#ea580c', '#fff1e4', 'modes/buffet-mascot.webp', 'width:212px;right:-12px;bottom:-6px'],
  ['คิดเงินและออกบิล', 'รวมค่าสนาม ค่าลูก น้ำ ขนม มี QR พร้อมเพย์', QrCode, '#7c3aed', '#f2ebff', 'modes/split-mascot.webp', 'width:212px;right:-10px;bottom:-4px'],
  ['ตามยอดค้างชำระ', 'รู้ว่าใครค้างเท่าไร กี่วัน คัดลอกไปทวงได้เลย', Clock, '#dc2626', '#ffebeb', 'mascot-peek.webp', 'width:214px;right:-10px;bottom:-14px'],
  ['คิวสดให้ผู้เล่นดู', 'ส่งลิงก์ให้เปิดดูในมือถือ ไม่ต้องสมัคร', MonitorSmartphone, '#0284c7', '#e4f5ff', 'mascot-blue-racket.webp', 'width:208px;right:-8px;bottom:-4px'],
  ['สถิติและอันดับ', 'ดูแพ้-ชนะ Hall of Fame แชร์รูปลงกลุ่มได้', Trophy, '#ca8a04', '#fff7d6', 'modes/perGame-mascot.webp', 'width:262px;right:-42px;bottom:-14px'],
  ['ประกาศหาสมาชิก', 'ลงประกาศในหน้า “หาก๊วน” ให้คนใหม่เจอก๊วนคุณ', Megaphone, '#c026d3', '#fdebff', 'splash-mascot.webp', 'width:180px;right:2px;bottom:-6px'],
];
const card = ([t, d, I, c, bg, m, st]) => `<div class="card" style="background:${bg}"><span class="ic" style="background:${c}">${icon(I)}</span><h3>${t}</h3><p>${d.replace(/ก๊วนคุณ|“[^”]+”|พร้อมเพย์|สุ่มเพื่อน|ไม่ต้องสมัคร|คัดลอก|กลุ่มไลน์|หารเท่า|กี่วัน|ในมือถือ|ได้เลย|จะจัดเองก็ได้|Hall of Fame|ลงกลุ่มได้|ให้เพื่อนลงเอง/g, '<nobr>$&</nobr>')}</p><img src="${pub(m)}" style="${st}"></div>`;
const html = wide => `<!doctype html><meta charset="utf-8"><style>
@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@500;600;700&family=Outfit:wght@800&display=block');
*{box-sizing:border-box;margin:0;padding:0}body{width:${wide ? 1920 : 1080}px;height:${wide ? 1080 : 1350}px;overflow:hidden;font-family:'IBM Plex Sans Thai',sans-serif;font-weight:500;color:#1b2340;background:#fff;display:flex;flex-direction:column}
header{position:relative;flex:none;height:${wide ? 300 : 262}px;background:#1b2a6b;color:#fff;padding:${wide ? '52px 80px' : '26px 48px'};overflow:hidden}
header::after{content:'';position:absolute;right:-90px;top:-130px;width:560px;height:560px;border-radius:50%;background:#c6f135}
.logo{font:800 38px/1 Outfit}.logo em{font-style:normal;color:#c6f135}h1{font-size:${wide ? 78 : 64}px;font-weight:700;line-height:1.3;margin-top:8px}header p{font-size:${wide ? 32 : 28}px;line-height:1.45;opacity:.9}
.hero{position:absolute;z-index:1;right:${wide ? 60 : 6}px;bottom:-16px;width:${wide ? 440 : 400}px}.hero img{width:100%;display:block}.hero b{position:absolute;left:30%;top:56%;width:44%;height:21%;display:flex;align-items:center;justify-content:center;transform:rotate(-4deg);color:#1b2a6b;font-size:${wide ? 40 : 36}px;line-height:1;font-weight:700}
.grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(${wide ? 4 : 2},1fr);grid-template-rows:repeat(${wide ? 2 : 4},minmax(0,1fr));gap:${wide ? 26 : 20}px;padding:${wide ? '32px 60px' : '26px 32px'}}
.card{position:relative;overflow:hidden;border-radius:30px;padding:${wide ? '26px 26px' : '18px 22px'}}.ic{display:flex;width:${wide ? 64 : 56}px;height:${wide ? 64 : 56}px;border-radius:18px;color:#fff;align-items:center;justify-content:center}
.card h3{position:relative;z-index:1;font-size:${wide ? 34 : 31}px;font-weight:700;line-height:1.35;margin-top:${wide ? 12 : 8}px}.card p{position:relative;z-index:1;width:${wide ? 212 : 272}px;font-size:${wide ? 25 : 24}px;line-height:1.4;color:#46506f}.card img{position:absolute${wide ? ';zoom:.88' : ''}}
footer{flex:none;height:92px;background:#c6f135;color:#1b2a6b;display:flex;align-items:center;justify-content:space-between;padding:0 ${wide ? 80 : 40}px;font-size:${wide ? 32 : 26}px;font-weight:600}footer b{font-size:${wide ? 38 : 32}px;font-weight:700}
</style><body><header><div class="logo">Smash<em>Pang</em></div><h1>ทำอะไรได้บ้าง?</h1><p>จัดก๊วนแบดครบในที่เดียว${wide ? ' ' : '<br>'}ตั้งแต่ลงชื่อจนเก็บเงินครบ</p><div class="hero"><img src="${pub('setup-name.png')}"><b>ใช้ฟรี!</b></div></header>
<div class="grid">${CARDS.map(card).join('')}</div><footer><span>ใช้ได้ทั้งมือถือ iPad และคอม</span><b>smashpang.duckdns.org</b></footer>`;
const browser = await puppeteer.launch({ executablePath: ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p)), headless: true });
const p = await browser.newPage();
for (const wide of [false, true]) {
  await p.setViewport({ width: wide ? 1920 : 1080, height: wide ? 1080 : 1350, deviceScaleFactor: 2 });
  await p.setContent(html(wide), { waitUntil: 'load' });
  await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(m => m.decode())); });
  const bad = await p.evaluate(() => [...document.querySelectorAll('.card')].filter(c => c.querySelector('p').getBoundingClientRect().bottom > c.getBoundingClientRect().bottom - 8 || c.querySelector('h3').scrollWidth > c.clientWidth).map(c => c.innerText));
  const foot = await p.evaluate(() => document.querySelector('footer').getBoundingClientRect().bottom - innerHeight);
  if (foot > 0.5) console.log('!! แถบล่างหลุดจอ', wide, foot);
  if (bad.length) console.log('!! ล้น', wide, bad);
  await p.screenshot({ path: path.join(OUT, `ระบบทำอะไรได้บ้าง-${wide ? 'แนวนอน' : 'แนวตั้ง'}.png`) });
}
await browser.close(); console.log('→', OUT);
