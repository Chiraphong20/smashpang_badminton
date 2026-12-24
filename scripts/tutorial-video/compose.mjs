#!/usr/bin/env node
/**
 * à¸›à¸£à¸°à¸à¸­à¸šà¸§à¸´à¸”à¸µà¹‚à¸­à¸ªà¸­à¸™à¸ˆà¸²à¸à¸«à¸™à¹‰à¸²à¸ˆà¸­à¸ˆà¸£à¸´à¸‡à¸—à¸µà¹ˆà¹€à¸à¹‡à¸šà¹„à¸§à¹‰à¸”à¹‰à¸§à¸¢ real.mjs â†’ MP4
 *   node scripts/tutorial-video/compose.mjs            # à¸­à¸±à¸”à¸§à¸´à¸”à¸µà¹‚à¸­ (à¹€à¸£à¸µà¸¢à¸¥à¹„à¸—à¸¡à¹Œ ~à¸„à¸§à¸²à¸¡à¸¢à¸²à¸§à¸„à¸¥à¸´à¸›)
 *   node scripts/tutorial-video/compose.mjs --frames   # à¸šà¸±à¸™à¸—à¸¶à¸à¹€à¸Ÿà¸£à¸¡à¸•à¸±à¸§à¸­à¸¢à¹ˆà¸²à¸‡à¹„à¸§à¹‰à¸•à¸£à¸§à¸ˆ
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const dir = path.dirname(fileURLToPath(import.meta.url));
const pub = path.resolve(dir, '../../public');
const OUT = process.env.OUT_DIR || path.resolve('tmp-tutorial');
const FINAL = process.env.FINAL_DIR || path.join(pub, 'guide');
const browserPath = process.env.BROWSER_PATH || ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p));

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><meta charset="utf-8"><body style="margin:0"><canvas id="c" width="720" height="1280"></canvas>'); }
  let f = u === '/compose.js' ? path.join(dir, 'compose.js') : u.startsWith('/raw/') ? path.join(OUT, u) : path.join(pub, u);
  fs.readFile(f, (e, b) => { if (e) { res.statusCode = 404; return res.end(); } if (f.endsWith('.js')) res.setHeader('content-type', 'text/javascript'); res.end(b); });
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await puppeteer.launch({ executablePath: browserPath, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 720, height: 1280 });
  page.on('console', m => { if (m.type() === 'error') console.log('page:', m.text()); });
  await page.goto(base + '/');
  await page.addScriptTag({ url: base + '/compose.js' });
  const data = JSON.parse(fs.readFileSync(path.join(OUT, 'raw/events.json'), 'utf8'));
  const total = await page.evaluate(async d => { await document.fonts.ready; return window.Compose.prep(d); }, data);
  console.log('total seconds', total.toFixed(1));
  if (process.argv.includes('--frames')) {
    fs.mkdirSync(path.join(OUT, 'cframes'), { recursive: true });
    const times = (process.env.TIMES || '1,5,10,20,30,40,50,60,70,total').split(',').map(x => (x === 'total' ? total - 1 : Number(x)));
    for (const t of times) {
      const url = await page.evaluate(tt => window.Compose.frame(document.getElementById('c'), tt), t);
      fs.writeFileSync(path.join(OUT, 'cframes', `c-${String(t).padStart(5, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
    }
  } else {
    console.log('recordingâ€¦ ~' + Math.round(total) + 's');
    const r = await page.evaluate(t => window.Compose.record(document.getElementById('c'), t), total);
    const ext = r.mime.startsWith('video/mp4') ? 'mp4' : 'webm';
    fs.mkdirSync(FINAL, { recursive: true });
    const file = path.join(FINAL, `tutorial.${ext}`);
    fs.writeFileSync(file, Buffer.from(r.url.split(',')[1], 'base64'));
    console.log('saved', file, (fs.statSync(file).size / 1024).toFixed(0) + ' KB', r.mime);
  }
} finally {
  await browser.close();
  server.close();
}

