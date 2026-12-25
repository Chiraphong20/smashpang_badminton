#!/usr/bin/env node
/**
 * คู่มือแบบรูปภาพ ขั้นที่ 2: ประกอบภาพหน้าจอ + ตำแหน่งปุ่ม (จาก capture.mjs) เป็นหน้าคู่มือ + ภาพรวมแผ่นเดียว (PNG)
 *   node scripts/guide-shots/pages.mjs <โฟลเดอร์ทำงาน> <โฟลเดอร์ผลลัพธ์> [--device=mobile|tablet|desktop]
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const [IN, OUT] = process.argv.slice(2).filter(a => !a.startsWith('--')).map(p => path.resolve(p));
const DEVICE = (process.argv.find(a => a.startsWith('--device=')) || '--device=mobile').split('=')[1];
const mob = DEVICE === 'mobile', tab = DEVICE === 'tablet', desk = DEVICE === 'desktop';
const LABEL = { mobile: 'มือถือ', tablet: 'iPad', desktop: 'คอม' }[DEVICE];
const DIR = path.join(OUT, LABEL); fs.mkdirSync(DIR, { recursive: true });
// ขนาดหน้า, ความคมชัด · single/two = พื้นที่ใหญ่สุดของภาพหน้าจอ (กว้าง, สูง) · poster = กว้างทั้งแผ่น + พื้นที่ภาพในแต่ละช่อง
const L = {
  mobile: { W: 1080, H: 1350, dsf: 1, scr: [390, 844], single: [476, 1030], two: [430, 755], poster: 1600, p1: [215, 465], p2: [212, 400] },
  tablet: { W: 1080, H: 1440, dsf: 1.5, scr: [820, 1180], single: [964, 780], two: [460, 672], poster: 1700, p1: [480, 400], p2: [232, 340] },
  desktop: { W: 1920, H: 1080, dsf: 1, scr: [1440, 900], single: [1240, 800], two: [880, 540], poster: 2100, p1: [600, 385], p2: [372, 270], p2b: [214, 270] },
}[DEVICE];
const marks = JSON.parse(fs.readFileSync(path.join(IN, 'marks.json'), 'utf8'));
const data = (f, t) => `data:image/${t};base64,${fs.readFileSync(f).toString('base64')}`;
const pub = (f, t = 'webp') => data(path.resolve('public', f), t);

// ส่วนของหน้าจอที่ตัดมาแสดง [x, y, กว้าง, สูง] — ไม่ระบุ = ทั้งจอ
const CROP = {
  mobile: { add: [0, 20, 390, 800], add2: [0, 20, 390, 800], court: [0, 130, 390, 714], start: [0, 130, 390, 714], playing: [0, 60, 390, 700], result: [0, 60, 390, 700], bills: [0, 50, 390, 794], pay: [0, 50, 390, 794], menu: [0, 0, 390, 794], settings: [0, 0, 390, 794] },
  tablet: { login: [0, 0, 820, 860], setup: [100, 440, 620, 660], mode: [20, 290, 780, 600], add: [80, 190, 660, 950], add2: [80, 190, 660, 950], checkin: [0, 0, 820, 700], start: [180, 230, 460, 662], result: [180, 230, 460, 662], pay: [80, 130, 660, 950], unpaid: [60, 100, 700, 640], endday: [0, 0, 820, 640], menu: [410, 0, 410, 590] },
  desktop: { setup: [420, 190, 600, 670], mode: [180, 100, 1080, 690], add: [390, 120, 660, 720], add2: [390, 150, 660, 720], start: [440, 270, 560, 350], result: [440, 270, 560, 350], unpaid: [360, 0, 720, 640] },
}[DEVICE];
// แผ่นรวมของคอม: ภาพคู่มีที่น้อย ตัดให้ชิดปุ่มขึ้น
const PCROP = desk ? { court: [0, 180, 1200, 480], playing: [560, 190, 880, 480], bills: [0, 100, 1000, 500], pay: [640, 420, 640, 420] } : {};
const where = mob ? 'แถบเมนูด้านล่าง' : tab ? 'แถบเมนูด้านบน' : 'แถบเมนูด้านซ้าย', key = k => (desk ? ` หรือกด ${k}` : '');

// shots: [ชื่อภาพ, ลำดับจุดที่ใช้ (index ใน marks)] · items: เรียงตามหมายเลขบนภาพ
const PAGES = [
  { t: 'สมัครและเข้าสู่ระบบ', s: 'เปิด smashpang.duckdns.org กด “สมัครใช้ฟรี”', shots: [['login', [0, 1]]],
    items: [['เข้าด้วย LINE', 'เร็วที่สุด กดครั้งเดียว ไม่ต้องจำรหัสผ่าน'], ['หรือสมัครด้วย Username', 'ตั้งชื่อผู้ใช้กับรหัสผ่านเอง ไม่ต้องรอ OTP']], tip: 'เข้าระบบแล้วกดสร้างก๊วนของคุณได้เลย' },
  { t: 'ตั้งค่าก๊วนครั้งแรก', s: 'กรอกครั้งเดียว แก้ทีหลังได้ที่ “ตั้งค่า”', shots: [['setup', [0, 1, 2, 3]]],
    items: [['ชื่อก๊วน', 'ชื่อที่สมาชิกจะเห็น'], ['วันและเวลาที่ตี', 'เพิ่มได้หลายวัน'], ['ชื่อสนาม', 'สถานที่ที่ตีประจำ'], ['บันทึกและเริ่มใช้งาน', '']], tip: 'ข้อ 4 ในหน้าจอ เลือก “แสดง” ถ้าอยากให้คนอื่นหาก๊วนเราเจอ' },
  { t: 'เลือกวิธีคิดเงิน', s: 'เลือกแบบที่ตรงกับก๊วนของคุณ', shots: [['mode', [0, 1]]],
    items: [['แตะเลือกรูปแบบ', '<b>นับเกม</b> ค่าสนาม + ค่าลูกตามเกมที่ตี<br><b>บุฟเฟต์</b> ราคาเดียว ตีได้ตลอด<br><b>หารเท่า</b> รวมค่าใช้จ่ายแล้วหารกัน<br><b>สุ่มเพื่อน</b> สุ่มจับคู่ ไม่คิดเงิน'], ['ยืนยันรูปแบบก๊วน', '']], tip: 'เปลี่ยนได้ที่ปุ่ม “เปลี่ยนโหมด” ในหน้าหลัก' },
  { t: 'เพิ่มสมาชิก', s: 'หน้าหลัก → กดปุ่ม “เพิ่มสมาชิก”', shots: [['add', [0, 1, 2]], ['add2', [0, 1]]],
    items: [['ลงชื่อจากไลน์', 'วางรายชื่อที่ก๊อปจากกลุ่ม'], ['หรือพิมพ์เอง', desk ? 'บรรทัดละ 1 คน (Shift+Enter ขึ้นบรรทัดใหม่)' : 'บรรทัดละ 1 คน'], ['กด “ถัดไป”', ''], ['เลือกระดับมือ', 'ของแต่ละคน'], ['กด “นำเข้า”', 'เสร็จแล้ว']] },
  { t: 'เช็คอินคนที่มา', s: 'แตะชื่อครั้งเดียว ก็พร้อมลงคอร์ท', shots: [['checkin', [0, 1, 2]]],
    items: [['ไปที่ “สมาชิก”', where + key('F4')], ['แตะชื่อคนที่มาถึง', 'ขึ้นเครื่องหมายถูกสีเขียว = มาแล้ว'], ['กรอง “ยังไม่มา”', 'ดูว่าเหลือใครยังไม่ถึงสนาม']], tip: 'แตะผิดคน แตะซ้ำอีกครั้งเพื่อยกเลิก' },
  { t: 'จัดลงคอร์ทและเริ่มเกม', s: 'ให้ระบบจัดให้ หรือเลือกเองก็ได้', shots: [['court', [0, 1, 2]], ['start', [0]]],
    items: [['ไปที่ “จัดคอร์ท”', mob ? '' : where + key('F2')], ['เลือกผู้เล่นเอง', 'แตะช่องว่างในทีม'], ['หรือจัดอัตโนมัติ', 'คนรอนาน เล่นน้อย ได้ก่อน'], ['ครบ 4 คน กด “เริ่มเกม”', '']] },
  { t: 'จบเกมและบันทึกผล', s: 'ค่าสนามและค่าลูกเข้าบิลให้เองทันที', shots: [['playing', [0]], ['result', [0, 1]]],
    items: [['ตีเสร็จกด “จบเกม”', 'ปรับจำนวนลูกที่ใช้ก่อนกด'], ['แตะทีมที่ชนะ', 'ใช้คิดสถิติและอันดับ'], ['หรือเลือก “เสมอ”', 'ไม่อยากบันทึกผล กด “ข้าม”']] },
  { t: 'เก็บเงิน', s: 'ยอดของแต่ละคนคิดมาให้แล้ว', shots: [['bills', [0, 1]], ['pay', [0]]],
    items: [['ไปที่ “หน้าหลัก”', 'กดกรอง “ค้างชำระ”'], ['แตะชื่อคนที่จะจ่าย', 'ดูรายละเอียดทุกเกม'], ['รับเงิน & ปิดยอด', 'จ่ายแทนเพื่อนได้ในครั้งเดียว']] },
  { t: 'ตามยอดค้างชำระ', s: 'รวมยอดค้างทุกวัน ใครค้างกี่วันรู้หมด', shots: [['unpaid', [0, 1, 2]]],
    items: [['กรองตามวันที่ค้าง', 'ค้นหาชื่อและเรียงยอดได้'], ['คัดลอกยอดค้าง', 'เอาไปวางทวงในกลุ่มไลน์'], ['จ่ายแล้วกด “ชำระแล้ว”', 'แตะชื่อเพื่อดูยอดของแต่ละวัน']], tip: 'เปิดได้จากปุ่ม “ค้างชำระ” บนหน้าหลัก หรือในเมนู' },
  { t: 'จบวันและสรุปยอด', s: 'เลิกตีแล้ว ปิดวันที่หน้าหลัก', shots: [['endday', [0]]],
    items: [['กด “จบวันและสรุปยอด”', 'ระบบเก็บเกมและยอดเงินของวันนี้ไว้ใน “ประวัติ”']], extra: ['คนที่ยังไม่จ่าย ยอดไม่หาย', 'ไปอยู่ใน “ค้างชำระ” ให้ตามเก็บต่อ'], tip: 'ลืมกดก็ไม่เป็นไร ระบบจบวันให้เองช่วงตี 4' },
  { t: 'เมนูและตั้งค่า', s: desk ? 'อยู่ในแถบเมนูด้านซ้าย กดได้ทุกหน้า' : `กด “เมนู” มุมขวา${mob ? 'ล่าง' : 'บน'} เพื่อดูทั้งหมด`, shots: desk ? [['settings', [0, 1, 2, 3, 4]]] : [['menu', [0, 1]], ['settings', [0, 1, 2]]],
    items: [['สถิติ', 'อันดับ แพ้-ชนะ แชร์รูปได้'], ['ตั้งค่า', 'ปรับทุกอย่างของก๊วน'], ['ราคาและรับเงิน', 'ค่าสนาม ค่าลูก พร้อมเพย์'], ['ลงชื่อและคิว', 'ลิงก์ให้เพื่อนลงชื่อเอง'], ['ระดับมือ', 'ตั้งชื่อระดับของก๊วนเอง']] },
];

const N = PAGES.length;
// คอมใช้เมาส์ → "คลิก" · กันเบราว์เซอร์ตัดคำผิดที่ (เช่น ก๊/วน)
const say = t => (desk ? t.replaceAll('แตะ', 'คลิก') : t).replace(/รูปแบบก๊วน|ตามเกมที่ตี|หารเท่า|ก๊วน|สุ่มเพื่อน|หน้าหลัก|รหัสผ่าน|ใช้งาน|มาแล้ว|เก็บต่อ|“[^”]{1,14}”/g, '<nobr>$&</nobr>');
// จุดที่มุมซ้ายบนมีข้อความสำคัญ: ย้ายหมายเลขไปมุมขวาบน · ปุ่มเรียงชิดกันแนวตั้ง: วางหมายเลขกลางขอบซ้าย
const RIGHT = new Set(['login1', 'setup0', 'setup1', 'setup2', 'bills1', 'unpaid2', 'add20']);
const MID = new Set(['menu0', 'menu1', ...(desk ? [0, 1, 2, 3, 4].map(i => 'settings' + i) : [])]);
// กรอบเครื่อง + กรอบแดง/หมายเลขบนปุ่มจริง (ตำแหน่งวัดจากหน้าจอจริงตอนแคป) · b = ขนาดหมายเลข
const frame = ([name, idx], [maxW, maxH], start, b, crop = {}) => {
  const [cx, cy, cw, ch] = crop[name] || CROP[name] || [0, 0, ...L.scr], k = Math.min(maxW / cw, maxH / ch), w = cw * k, h = ch * k, f = Math.round(b / 5), p = 5;
  const R = Math.round((mob ? 46 : 26) * b / 50) + 4;
  return `<div class="phone" style="width:${w + 2 * f}px;padding:${f}px;border-radius:${R}px"><div class="scr" style="width:${w}px;height:${h}px;border-radius:${R - f}px"><img src="${data(path.join(IN, name + '.png'), 'png')}" style="width:${L.scr[0] * k}px;left:${-cx * k}px;top:${-cy * k}px"></div>
  ${idx.map((m, i) => { const r = marks[name][m], id = name + m; if (!r || r.miss) throw new Error(`ไม่มีตำแหน่ง ${id}`);
    if (r.y < cy || r.y + r.h > cy + ch || r.x < cx || r.x + r.w > cx + cw) console.log('!! นอกภาพ', DEVICE, id);
    const x = f + (r.x - cx - p) * k, y = f + (r.y - cy - p) * k, bw = (r.w + 2 * p) * k, bh = (r.h + 2 * p) * k;
    const small = bw < b * 3.2 && !MID.has(id) && !RIGHT.has(id); // ปุ่มเล็ก: วางหมายเลขนอกปุ่ม ไม่ให้บังข้อความ
    const nx = id === 'settings2' && desk ? x + bw - b * 0.2 : small ? Math.max(-b * 0.4, x - b * 0.82) : RIGHT.has(id) ? Math.min(w + 2 * f - b * 0.7, x + bw - b * 0.56) : Math.max(-b * 0.3, x - b * (MID.has(id) ? 0.8 : 0.44)), ny = MID.has(id) ? y + (bh - b) / 2 : y - b * (id === 'login1' ? 0.92 : small ? 0.62 : 0.48);
    return `<i class="box" style="left:${x}px;top:${y}px;width:${bw}px;height:${bh}px;border-width:${b * 0.12}px;border-radius:${b * 0.36}px"></i><b class="num" style="--b:${b}px;left:${nx}px;top:${ny}px">${start + i}</b>`; }).join('')}</div>`;
};
const item = ([a, t], n, b = 50) => `<div class="item"><b class="num s" style="--b:${b}px">${n}</b><div><h3>${say(a)}</h3>${t ? `<p>${say(t)}</p>` : ''}</div></div>`;
const logo = pub('icons/icon-512.png', 'png');
const foot = n => `<footer><img src="${logo}"><span>Smash<em>Pang</em></span><u>smashpang.duckdns.org</u><s>${n}/${N + 2}</s></footer>`;
const chip = `<i class="chip">${LABEL}</i>`;
const page = (g, n) => {
  const two = g.shots.length === 2, first = g.shots[0][1].length, its = g.items.map((x, i) => item(x, i + 1));
  const H = `<header><b>${n}</b><div><h1>${g.t}</h1><p>${say(g.s)}</p></div>${chip}</header>`;
  if (two) return `${H}<main class="two">${g.shots.map((x, i) => `<section>${frame(x, L.two, i ? first + 1 : 1, 50)}<div class="list">${(i ? its.slice(first) : its.slice(0, first)).join('')}</div></section>`).join('')}</main>${foot(n + 1)}`;
  const extra = g.extra ? `<div class="item plain"><div><h3>${say(g.extra[0])}</h3><p>${say(g.extra[1])}</p></div></div>` : '';
  return `${H}<main class="one">${frame(g.shots[0], L.single, 1, 50)}<div class="side"><div class="list">${its.join('')}</div>${extra}${g.tip ? `<div class="tip"><b>รู้ไว้ใช้ได้</b>${say(g.tip)}</div>` : ''}</div></main>${foot(n + 1)}`;
};
const cover = `<div class="cover"><img class="ic" src="${pub('icons/icon-512.png', 'png')}"><h2>Smash<em>Pang</em></h2><h1>คู่มือจัดก๊วนแบด<br>ฉบับมือใหม่</h1>${chip}<p>${N} ขั้นตอน ตั้งแต่สมัครจนเก็บเงินครบ<br>ภาพจากหน้าจอจริง กดตามหมายเลขได้เลย</p><img class="mas" src="${pub('splash-mascot.webp')}"><div class="free"><b>ใช้ฟรี</b>smashpang.duckdns.org</div></div>`;
const last = `<header><b>+</b><div><h1>เคล็ดลับเพิ่มเติม</h1><p>ทำให้จัดก๊วนง่ายขึ้นอีก</p></div>${chip}</header><main class="tips">${[
  [`ติดตั้งเป็นแอปใน${tab ? ' ' : ''}${LABEL}`, 'กดปุ่ม “ติดตั้งแอป” ที่หน้าแรกของเว็บ ไม่ต้องโหลดจากสโตร์'],
  ['ให้ผู้เล่นดูคิวเอง', 'หน้าจัดคอร์ท กด “คัดลอกลิงก์คิวสด” ส่งเข้ากลุ่มไลน์ เปิดดูได้โดยไม่ต้องสมัคร'],
  ['ให้เพื่อนลงชื่อล่วงหน้า', 'ตั้งค่า → ลงชื่อและคิว เปิดรับลงชื่อแล้วแชร์ลิงก์'],
  ['รับเงินด้วย QR พร้อมเพย์', 'ตั้งค่า → ราคาและรับเงิน ใส่เลขพร้อมเพย์ครั้งเดียว QR ขึ้นพร้อมยอด'],
  ['ส่งบิลเข้ากลุ่ม', 'หน้าหลัก กด “คัดลอกบิล (LINE)” หรือ “แชร์รูปบิล”'],
].map(([a, b]) => `<div class="card"><h3>${a}</h3><p>${b}</p></div>`).join('')}<div class="contact"><img src="${pub('mascot-racket.webp')}"><div><h3>ติดขัดตรงไหน ทักมาได้เลย</h3><p>Facebook: จัดก๊วนตีแบด By Smash Pang<br>Instagram: @smashpang<br>TikTok: @.by.smash.pang</p></div></div></main>${foot(N + 2)}`;

// ภาพรวมแผ่นเดียว: ทุกขั้นตอนในภาพเดียว
const cell = (g, i) => {
  const two = g.shots.length === 2, first = g.shots[0][1].length, B = 32, its = g.items.map(([a, t], q) => item([a, t.includes('<br>') ? 'นับเกม · บุฟเฟต์ · หารเท่า · สุ่มเพื่อน' : t], q + 1, B));
  return `<section class="cell ${two ? 'c2' : 'c1'}"><h2><b>${i + 1}</b>${g.t}</h2><div class="shots">${g.shots.map((x, q) => `<div>${frame(x, two ? (q && L.p2b) || L.p2 : L.p1, q ? first + 1 : 1, B, PCROP)}</div>`).join('')}</div><div class="list">${its.join('')}</div></section>`;
};
const poster = `<div class="poster"><div class="ph"><img src="${pub('mascot-racket.webp')}"><div><h1>คู่มือจัดก๊วนแบด ${chip}</h1><p>${N} ขั้นตอน ตั้งแต่สมัครจนเก็บเงินครบ ${say('แตะ')}ตามหมายเลขได้เลย</p></div><div class="pf"><b>ใช้ฟรี</b>smashpang.duckdns.org</div></div>
<div class="grid">${PAGES.map(cell).join('')}<section class="cell help"><h3>รู้ไว้ใช้ได้</h3><ul><li>ลืมกดจบวัน ระบบจบให้เองช่วงตี 4</li><li>คนที่ยังไม่จ่าย ยอดไปอยู่ใน “ค้างชำระ”</li><li>ส่ง “ลิงก์คิวสด” ให้ผู้เล่นดูคิวเองได้</li><li>ใส่เลขพร้อมเพย์ครั้งเดียว QR ขึ้นพร้อมยอด</li></ul><h3>ติดขัดตรงไหน ทักมาได้เลย</h3><p>Facebook: จัดก๊วนตีแบด By Smash Pang<br>Instagram: @smashpang<br>TikTok: @.by.smash.pang</p></section></div></div>`;

const CSS = `@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@500;600;700&family=Outfit:wght@800&display=block');
*{box-sizing:border-box;margin:0;padding:0}body{width:${L.W}px;height:${L.H}px;overflow:hidden;font-family:'IBM Plex Sans Thai',sans-serif;font-weight:500;color:#1b2340;background:#eef1fa;display:flex;flex-direction:column}
header{height:166px;flex:none;background:#1b2a6b;color:#fff;display:flex;align-items:center;gap:28px;padding:0 52px}header>b{flex:none;width:92px;height:92px;border-radius:28px;background:#c6f135;color:#1b2a6b;font:800 54px/92px Outfit;text-align:center}
h1{font-size:54px;font-weight:700;line-height:1.3}header p{font-size:30px;opacity:.85;line-height:1.4}
main{flex:1;min-height:0;padding:0 48px}footer{height:70px;flex:none;display:flex;align-items:center;gap:14px;padding:0 48px;background:#fff;font-size:26px}footer img{width:44px;border-radius:11px}footer span,.cover h2{font-family:Outfit;font-weight:800;color:#1b2a6b}footer span{font-size:30px}em{font-style:normal;color:#6f9a00}footer u{text-decoration:none;margin-left:auto;font-weight:600}footer s{text-decoration:none;color:#5d6685;margin-left:20px}
.phone{position:relative;flex:none;background:#12182f;box-shadow:0 18px 40px #1b2a6b33}.scr{position:relative;overflow:hidden;background:#fff}.scr img{position:absolute;left:0}
.box{position:absolute;border:0 solid #ff2d3f;box-shadow:0 0 0 3px #fff}.num{position:absolute;width:var(--b);height:var(--b);border-radius:50%;background:#ff2d3f;color:#fff;font:800 calc(var(--b)*.6)/calc(var(--b) - 6px) Outfit;text-align:center;border:3px solid #fff;box-shadow:0 3px 8px #0004}.num.s{position:static;flex:none}
.item{display:flex;gap:16px;align-items:flex-start}.item h3{font-size:34px;font-weight:700;line-height:1.4}.item p{font-size:29px;line-height:1.5;color:#465070}
.one{display:flex;align-items:center;gap:44px}.side{flex:1;min-width:0;display:flex;flex-direction:column;gap:40px}.side .list{display:flex;flex-direction:column;gap:36px}.plain{background:#fff;border-radius:26px;padding:24px 28px}.tip{background:#e9f8b8;border-radius:26px;padding:24px 28px;font-size:29px;line-height:1.5}.tip b{display:block;font-weight:700;color:#4c6b00}
.two{display:flex;gap:44px;justify-content:center;padding-top:38px}.two section{flex:1;display:flex;flex-direction:column;align-items:center;gap:26px;min-width:0}.two .list{width:100%;display:flex;flex-direction:column;gap:12px}.two .item h3{font-size:30px}.two .item p{font-size:26px;line-height:1.35}
.tips{display:flex;flex-direction:column;justify-content:center;gap:20px}.card{background:#fff;border-radius:26px;padding:20px 32px}.card h3,.contact h3{font-size:34px;font-weight:700;color:#1b2a6b}.card p,.contact p{font-size:28px;line-height:1.45;color:#465070}.contact{background:#1b2a6b;border-radius:30px;padding:26px 32px;display:flex;align-items:center;gap:30px}.contact img{height:180px}.contact h3{color:#c6f135}.contact p{color:#fff}
.cover{position:relative;flex:1;background:#1b2a6b;color:#fff;text-align:center;padding-top:76px}.cover .ic{width:120px;border-radius:30px}.cover h2{color:#fff;font-size:56px;margin-top:6px}.cover em{color:#c6f135}.cover h1{font-size:88px;line-height:1.3;margin-top:22px}.cover p{font-size:34px;line-height:1.55;margin-top:18px;opacity:.9}.mas{display:block;height:440px;margin:18px auto 0}.free{position:absolute;left:0;right:0;bottom:0;height:128px;background:#c6f135;color:#1b2a6b;font-size:42px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:28px}.free b{background:#1b2a6b;color:#fff;border-radius:20px;padding:6px 30px}
.chip{font-style:normal;margin-left:auto;flex:none;background:#fff;color:#1b2a6b;border-radius:18px;padding:6px 26px;font-size:32px;font-weight:700}.cover .chip{display:inline-block;margin:20px 0 0;font-size:38px;padding:8px 40px}
${mob ? '.cover .chip{margin-top:12px}.mas{height:400px}.cover{padding-top:50px}' : ''}
${tab ? '.one{flex-direction:column;justify-content:center;gap:32px}.one .side{flex:none;width:100%;gap:20px}.one .list{display:grid;grid-template-columns:1fr 1fr;gap:18px 36px}.tip,.plain{padding:16px 28px}.tip b{display:inline;margin-right:14px}.two{padding-top:44px}' : ''}
${desk ? 'header{height:140px}footer{height:64px}.one{justify-content:center;gap:52px}.one .side{flex:0 1 520px}.two{padding-top:34px;gap:60px}.two .list{flex-direction:row;flex-wrap:wrap;gap:14px 40px;justify-content:center;width:auto}.two .item{max-width:420px}.tips{display:grid;grid-template-columns:1fr 1fr;align-content:center;gap:28px}.cover{text-align:left;padding:120px 0 0 130px}.cover .free{padding:0}.cover .mas{position:absolute;right:120px;top:90px;height:800px;margin:0}' : ''}
.poster{width:${L.poster}px;background:#eef1fa}.ph{background:#1b2a6b;color:#fff;display:flex;align-items:center;gap:32px;padding:26px 48px}.ph>img{height:150px}.ph .chip{margin:0}.ph h1{font-size:62px;display:flex;align-items:center;gap:24px}.ph p{font-size:30px;opacity:.9}.pf{margin-left:auto;text-align:right;font-size:28px;font-weight:600}.pf b{display:block;width:max-content;margin:0 0 8px auto;background:#c6f135;color:#1b2a6b;border-radius:18px;padding:4px 30px;font-size:42px}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;padding:28px}.cell{background:#fff;border-radius:28px;padding:22px 20px 24px;display:flex;flex-direction:column;gap:22px;min-width:0}.cell h2{display:flex;align-items:center;gap:14px;font-size:32px;font-weight:700;color:#1b2a6b;line-height:1.3}.cell h2 b{flex:none;width:52px;height:52px;border-radius:15px;background:#c6f135;font:800 31px/52px Outfit;text-align:center}
.shots{display:flex;justify-content:space-evenly;align-items:center}.cell .list{display:grid;grid-template-columns:1fr 1fr;gap:12px 16px}.cell .item{gap:9px}.cell .item h3{font-size:23px;line-height:1.35}.cell .item p{font-size:19px;line-height:1.35}
${mob ? '.c1{display:grid;grid-template-columns:auto 1fr;align-content:start;gap:22px 24px}.c1 h2{grid-column:1/3}.c1 .list{grid-template-columns:1fr;align-content:center;gap:20px}' : ''}
.help{background:#1b2a6b;color:#fff;justify-content:center;gap:14px;padding:28px 34px}.help h3{font-size:31px;color:#c6f135}.help ul{padding-left:28px}.help li,.help p{font-size:24px;line-height:1.6}`;

const browser = await puppeteer.launch({ executablePath: ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p)), headless: true });
const p = await browser.newPage();
const all = [['หน้าปก', cover], ...PAGES.map((g, i) => [g.t, page(g, i + 1)]), ['เคล็ดลับและติดต่อ', last], ['poster', poster]];
for (const [i, [t, html]] of all.entries()) {
  const big = t === 'poster';
  await p.setViewport(big ? { width: L.poster, height: 1000, deviceScaleFactor: 1.5 } : { width: L.W, height: L.H, deviceScaleFactor: L.dsf });
  const f = path.join(IN, 'page.html'); fs.writeFileSync(f, `<!doctype html><meta charset="utf-8"><style>${CSS}${big ? 'body{width:auto;height:auto;overflow:visible;display:block}' : ''}</style><body>${html}`); await p.goto(pathToFileURL(f).href, { waitUntil: 'load' });
  await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(m => m.decode())); });
  // ตรวจว่าไม่มีข้อความ/กล่องล้นหน้า หรือล้นช่อง
  const bad = await p.evaluate(big => {
    const out = [], say = e => out.push((e.className || e.tagName) + ':' + (e.innerText || '').slice(0, 24).replace(/\n/g, ' '));
    if (big) for (const c of document.querySelectorAll('.cell')) { const b = c.getBoundingClientRect(); for (const e of c.querySelectorAll('.phone,.item,h2,h3,p,li')) { const r = e.getBoundingClientRect(); if (r.right > b.right - 8 || r.left < b.left + 6 || r.bottom > b.bottom - 8 || e.scrollWidth > e.clientWidth + 2 && !e.matches('.phone')) say(e); } }
    else { const lim = document.querySelector('footer')?.getBoundingClientRect().top ?? innerHeight; for (const e of document.querySelectorAll('main *')) { if (e.closest('.scr') || e.tagName === 'SECTION') continue; const r = e.getBoundingClientRect(); if (r.right > innerWidth - 4 || r.left < 4 || r.bottom > lim - 6 || r.top < document.querySelector('header').offsetHeight) say(e); } }
    return out;
  }, big);
  if (bad.length) console.log('!! ล้น', DEVICE, t, bad.slice(0, 4));
  if (big) await (await p.$('.poster')).screenshot({ path: path.join(OUT, `รวมแผ่นเดียว-${LABEL}.png`) });
  else await p.screenshot({ path: path.join(DIR, `${String(i).padStart(2, '0')}-${t.replace(/ /g, '-')}.png`) });
}
await browser.close(); console.log(LABEL, all.length - 1, 'หน้า + แผ่นรวม →', OUT);
