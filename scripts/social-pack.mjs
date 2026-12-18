#!/usr/bin/env node
/**
 * SmashPang Social Content & Schedule Pack CLI (Node 20+ built-ins only, zero deps)
 *
 * Commands:
 *   node scripts/social-pack.mjs list [--file scripts/initial-posts.json]
 *   node scripts/social-pack.mjs seed --url https://smashpang.duckdns.org --token <ADMIN_USER_TOKEN> [--dry-run] [--start-date YYYY-MM-DD] [--file scripts/initial-posts.json]
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * Generating & scheduling future batches with Claude / ChatGPT / Gemini:
 * ─────────────────────────────────────────────────────────────────────────────
 * 1. Ask any AI assistant to output a JSON array using this schema:
 *    [{
 *      "dayOffset": 1,
 *      "time": "19:00",
 *      "title": "Short admin title (<=150 chars)",
 *      "caption": "Thai hook + value prop + https://smashpang.duckdns.org + #hashtags",
 *      "mediaFile": "C:/Users/User/Downloads/smashpang-video/your-video.mp4",
 *      "mediaType": "video", // "video" | "image"
 *      "channels": ["facebook", "instagram", "tiktok"] // or ["facebook","instagram","line"]
 *    }]
 * 2. Save the JSON to e.g. `scripts/month2-posts.json`.
 * 3. Verify & schedule in 1 command:
 *    node scripts/social-pack.mjs list --file scripts/month2-posts.json && node scripts/social-pack.mjs seed --file scripts/month2-posts.json --start-date 2027-01-05 --url https://smashpang.duckdns.org --token "<ADMIN_USER_TOKEN>"
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const DEFAULT_FILE = path.join(__dirname, 'initial-posts.json');
const DEFAULT_URL = process.env.SMASHPANG_URL || 'https://smashpang.duckdns.org';

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
};

function printHelp() {
  console.log(`SmashPang Social Pack CLI

Usage:
  node scripts/social-pack.mjs list [--file <path>]
  node scripts/social-pack.mjs seed --url <baseUrl> --token <adminToken> [--dry-run] [--start-date YYYY-MM-DD] [--file <path>]

Options:
  --file <path>          Schedule JSON path (default: scripts/initial-posts.json)
  --url <baseUrl>        SmashPang backend URL (default: ${DEFAULT_URL})
  --token <token>        Admin user Bearer token (or env ADMIN_USER_TOKEN)
  --start-date <date>    YYYY-MM-DD for dayOffset=1 in +07:00 ICT (default: tomorrow in Bangkok)
  --dry-run              Print upload & post payloads without sending API requests
  --help, -h             Show this help
`);
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const command = args[0] && !args[0].startsWith('-') ? args.shift() : 'help';
  const flags = {};

  for (let i = 0; i < args.length; i++) {
    const token = args[i];
    if (token === '--help' || token === '-h') {
      flags.help = true;
    } else if (token === '--dry-run') {
      flags.dryRun = true;
    } else if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx !== -1) {
        flags[token.slice(2, eqIdx)] = token.slice(eqIdx + 1);
      } else {
        const next = args[i + 1];
        if (next === undefined || next.startsWith('--')) {
          throw new Error(`Missing value for flag ${token}`);
        }
        flags[token.slice(2)] = next;
        i++;
      }
    } else {
      throw new Error(`Unexpected argument: ${token}`);
    }
  }

  return { command, flags };
}

function resolveMediaPath(mediaFile) {
  if (!mediaFile) return '';
  return path.isAbsolute(mediaFile) ? mediaFile : path.resolve(REPO_ROOT, mediaFile);
}

function loadSchedule(filePath) {
  const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(REPO_ROOT, filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Schedule JSON not found: ${resolved}`);
  }
  const raw = fs.readFileSync(resolved, 'utf8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error(`Schedule JSON must be a non-empty array: ${resolved}`);
  }
  return { resolved, posts: parsed };
}

function defaultStartDateBangkok() {
  const bkkNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
  bkkNow.setUTCDate(bkkNow.getUTCDate() + 1);
  return bkkNow.toISOString().slice(0, 10);
}

function computeScheduledIso(startDateStr, dayOffset, timeStr = '19:00') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDateStr)) {
    throw new Error(`Invalid --start-date "${startDateStr}" (expected YYYY-MM-DD)`);
  }
  const offset = Number(dayOffset);
  if (!Number.isInteger(offset) || offset < 1) {
    throw new Error(`Invalid dayOffset "${dayOffset}" (expected integer >= 1)`);
  }
  const [y, m, d] = startDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + (offset - 1)));
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const hhmm = /^\d{2}:\d{2}$/.test(String(timeStr || '')) ? timeStr : '19:00';
  return `${yyyy}-${mm}-${dd}T${hhmm}:00+07:00`;
}

function safeUploadFilename(mediaPath, dayOffset, overrideExt) {
  const origExt = path.extname(mediaPath).toLowerCase();
  const ext = overrideExt || origExt;
  const base = path.basename(mediaPath, origExt)
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  const prefix = `day-${String(dayOffset).padStart(2, '0')}`;
  return base ? `${prefix}-${base}${ext}` : `${prefix}-media${ext}`;
}

/**
 * Instagram Graph API strictly requires JPEG (`image/jpeg`) and rejects PNG/WebP.
 * Converts non-JPEG images on the fly via Python Pillow onto a white RGB background.
 */
function convertImageToJpegBuffer(mediaPath) {
  const pyCode = [
    'import io, sys',
    'from PIL import Image',
    'im = Image.open(sys.argv[1])',
    'if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):',
    '    rgba = im.convert("RGBA")',
    '    bg = Image.new("RGB", rgba.size, (255, 255, 255))',
    '    bg.paste(rgba, mask=rgba.split()[3])',
    '    rgb = bg',
    'else:',
    '    rgb = im.convert("RGB")',
    'buf = io.BytesIO()',
    'rgb.save(buf, format="JPEG", quality=92, optimize=True)',
    'sys.stdout.buffer.write(buf.getvalue())',
  ].join('\n');

  const pythonBin = process.env.PYTHON_BIN || 'python';
  try {
    return execFileSync(pythonBin, ['-c', pyCode, mediaPath], {
      maxBuffer: 30 * 1024 * 1024,
    });
  } catch (err) {
    throw new Error(`Failed to convert "${mediaPath}" to JPEG using ${pythonBin} + Pillow: ${err.message}`);
  }
}

function formatSizeMb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function runList(filePath) {
  const { resolved, posts } = loadSchedule(filePath);
  console.log(`Schedule: ${resolved} (${posts.length} posts)\n`);

  let missingCount = 0;
  for (const post of posts) {
    const mediaPath = resolveMediaPath(post.mediaFile);
    const exists = Boolean(mediaPath) && fs.existsSync(mediaPath);
    const status = exists ? 'OK' : 'MISSING';
    const sizeText = exists ? formatSizeMb(fs.statSync(mediaPath).size) : '-';
    if (!exists) missingCount++;

    const dayLabel = `Day ${String(post.dayOffset).padStart(2, '0')}`;
    const timeLabel = `${post.time || '19:00'} ICT`;
    const typeLabel = String(post.mediaType || '').padEnd(5, ' ');
    const channelsLabel = Array.isArray(post.channels) ? post.channels.join(',') : '';

    console.log(`[${status.padEnd(7, ' ')}] ${dayLabel} | ${timeLabel} | ${typeLabel} | ${channelsLabel}`);
    console.log(`          Title: ${post.title}`);
    console.log(`          Media: ${mediaPath} (${sizeText})`);
  }

  console.log(`\nSummary: ${posts.length - missingCount}/${posts.length} media files OK, ${missingCount} MISSING.`);
  if (missingCount > 0) {
    process.exitCode = 1;
  }
}

async function postJson(url, token, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${url}: ${JSON.stringify(data)}`);
  }
  return data;
}

async function runSeed(flags) {
  const filePath = flags.file || DEFAULT_FILE;
  const baseUrl = (flags.url || DEFAULT_URL).replace(/\/+$/, '');
  const token = flags.token || process.env.ADMIN_USER_TOKEN || '';
  const dryRun = Boolean(flags.dryRun);
  const startDate = flags['start-date'] || defaultStartDateBangkok();

  if (!dryRun && !token) {
    throw new Error('Missing --token <ADMIN_USER_TOKEN> (or ADMIN_USER_TOKEN env var). Use --dry-run to preview payloads.');
  }

  const { posts } = loadSchedule(filePath);

  // Verify every local file before creating any server records.
  const prepared = posts.map((post) => {
    const mediaPath = resolveMediaPath(post.mediaFile);
    if (!mediaPath || !fs.existsSync(mediaPath)) {
      throw new Error(`Missing media file for Day ${post.dayOffset}: ${mediaPath}`);
    }
    const ext = path.extname(mediaPath).toLowerCase();
    const rawMimeType = MIME_BY_EXT[ext];
    if (!rawMimeType) {
      throw new Error(`Unsupported media extension "${ext}" for Day ${post.dayOffset}: ${mediaPath}`);
    }
    const needsJpegConvert = post.mediaType === 'image' && ext === '.png';
    const mimeType = needsJpegConvert ? 'image/jpeg' : rawMimeType;
    const scheduledIso = computeScheduledIso(startDate, post.dayOffset, post.time);
    const scheduledAt = Date.parse(scheduledIso);
    const uploadFilename = safeUploadFilename(mediaPath, post.dayOffset, needsJpegConvert ? '.jpg' : undefined);
    const jpegBuffer = needsJpegConvert ? convertImageToJpegBuffer(mediaPath) : null;
    const sizeBytes = jpegBuffer ? jpegBuffer.length : fs.statSync(mediaPath).size;
    return { post, mediaPath, mimeType, needsJpegConvert, jpegBuffer, scheduledIso, scheduledAt, uploadFilename, sizeBytes };
  });

  console.log(`${dryRun ? '[DRY-RUN] ' : ''}Seeding ${prepared.length} scheduled posts starting ${startDate} (19:00 +07:00) -> ${baseUrl}\n`);

  for (const item of prepared) {
    const { post, mediaPath, mimeType, needsJpegConvert, jpegBuffer, scheduledIso, scheduledAt, uploadFilename, sizeBytes } = item;

    if (dryRun) {
      const mockUrl = `${baseUrl}/social-media/${uploadFilename}`;
      const postPayload = {
        title: post.title,
        caption: post.caption,
        mediaType: post.mediaType,
        mediaUrls: [mockUrl],
        channels: post.channels,
        scheduledAt,
        status: 'scheduled',
      };
      console.log(`--- Day ${post.dayOffset} (${scheduledIso}) ---`);
      console.log(`UPLOAD -> ${baseUrl}/api/admin/social/upload`, {
        filename: uploadFilename,
        mimeType,
        sizeBytes,
        convertedToJpeg: needsJpegConvert,
        sourcePath: mediaPath,
      });
      console.log(`POST   -> ${baseUrl}/api/admin/social/posts`, postPayload);
      console.log('');
      continue;
    }

    const contentBase64 = (jpegBuffer || fs.readFileSync(mediaPath)).toString('base64');
    console.log(`[Day ${post.dayOffset}] Uploading ${uploadFilename} (${formatSizeMb(sizeBytes)})...`);
    const uploaded = await postJson(`${baseUrl}/api/admin/social/upload`, token, {
      filename: uploadFilename,
      mimeType,
      contentBase64,
    });
    if (!uploaded.url) {
      throw new Error(`Upload succeeded without url for Day ${post.dayOffset}: ${JSON.stringify(uploaded)}`);
    }

    const created = await postJson(`${baseUrl}/api/admin/social/posts`, token, {
      title: post.title,
      caption: post.caption,
      mediaType: post.mediaType,
      mediaUrls: [uploaded.url],
      channels: post.channels,
      scheduledAt,
      status: 'scheduled',
    });

    console.log(`[Day ${post.dayOffset}] Scheduled ${created.id || 'ok'} at ${scheduledIso} (${post.channels.join(', ')}) -> ${uploaded.url}`);
  }

  console.log(`\n${dryRun ? 'Dry-run complete (no API calls made).' : 'All posts scheduled successfully.'}`);
}

async function main() {
  const { command, flags } = parseArgs(process.argv);
  if (flags.help || command === 'help') {
    printHelp();
    return;
  }
  if (command === 'list') {
    runList(flags.file || DEFAULT_FILE);
    return;
  }
  if (command === 'seed') {
    await runSeed(flags);
    return;
  }
  throw new Error(`Unknown command "${command}". Run with --help for usage.`);
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
