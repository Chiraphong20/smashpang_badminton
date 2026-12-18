import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MEDIA_DIR = path.resolve(process.env.SOCIAL_MEDIA_DIR || path.join(__dirname, 'social-media'));
fs.mkdirSync(MEDIA_DIR, { recursive: true });

const VALID_CHANNELS = ['facebook', 'instagram', 'line', 'tiktok'];
const VALID_MEDIA_TYPES = ['text', 'image', 'video', 'carousel'];
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const GRAPH_API_VERSION = 'v21.0';
const SCHEDULER_INTERVAL_MS = 60 * 1000;
const SCHEDULER_BOOT_DELAY_MS = 10 * 1000;

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
};

const EXT_BY_MIME = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'video/mp4': '.mp4',
};

const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch((err) => {
    console.error('[social]', err);
    if (!res.headersSent) res.status(500).json({ error: 'server_error', message: err.message });
  });

const newPostId = () => `sp_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;

const parseJson = (raw, fallback) => {
  if (raw == null) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw) ?? fallback;
  } catch {
    return fallback;
  }
};

const isVideoUrl = (url = '') => /\.mp4(\?.*)?$/i.test(String(url).trim());
const isImageUrl = (url = '') => /\.(png|jpe?g|webp)(\?.*)?$/i.test(String(url).trim());
const isHttpsUrl = (url = '') => /^https:\/\//i.test(String(url).trim());

function getMediaBaseUrl(req) {
  const configured = (process.env.APP_URL || '').trim().replace(/\/$/, '');
  if (configured) return configured;
  if (req) {
    const host = req.get('host');
    if (host) return `${req.protocol}://${host}`;
  }
  return '';
}

function getChannelConfigStatus() {
  return {
    facebook: Boolean(process.env.FB_PAGE_ID && process.env.FB_PAGE_TOKEN),
    instagram: Boolean(process.env.IG_USER_ID && (process.env.IG_ACCESS_TOKEN || process.env.FB_PAGE_TOKEN)),
    line: Boolean(
      process.env.LINE_CHANNEL_ACCESS_TOKEN ||
      (process.env.LINE_CHANNEL_ID && process.env.LINE_CHANNEL_SECRET)
    ),
    tiktok: Boolean(process.env.ZERNIO_API_KEY),
  };
}

function postDto(row) {
  return {
    id: row.id,
    title: row.title,
    caption: row.caption,
    mediaType: row.media_type,
    mediaUrls: parseJson(row.media_urls, []),
    channels: parseJson(row.channels, []),
    scheduledAt: Number(row.scheduled_at),
    status: row.status,
    results: parseJson(row.results, null),
    createdAt: Number(row.created_at),
    publishedAt: row.published_at == null ? null : Number(row.published_at),
  };
}

function normalizePostInput(body = {}, existing = null) {
  const title = body.title !== undefined
    ? String(body.title || '').trim().slice(0, 150)
    : (existing?.title ?? '');
  const caption = body.caption !== undefined
    ? String(body.caption || '').trim()
    : (existing?.caption ?? '');

  const rawUrls = body.mediaUrls !== undefined ? body.mediaUrls : body.media_urls;
  const mediaUrls = rawUrls !== undefined
    ? (Array.isArray(rawUrls) ? rawUrls.map((u) => String(u || '').trim()).filter(Boolean) : [])
    : parseJson(existing?.media_urls, []);

  const rawType = body.mediaType !== undefined ? body.mediaType : body.media_type;
  let mediaType = rawType !== undefined ? String(rawType).trim() : existing?.media_type;
  if (!VALID_MEDIA_TYPES.includes(mediaType)) {
    if (mediaUrls.length > 1) mediaType = 'carousel';
    else if (mediaUrls.length === 1) mediaType = isVideoUrl(mediaUrls[0]) ? 'video' : 'image';
    else mediaType = 'text';
  }

  const channels = body.channels !== undefined
    ? (Array.isArray(body.channels)
        ? [...new Set(body.channels.map((c) => String(c || '').trim().toLowerCase()).filter((c) => VALID_CHANNELS.includes(c)))]
        : [])
    : parseJson(existing?.channels, []);

  const rawSched = body.scheduledAt !== undefined ? body.scheduledAt : body.scheduled_at;
  let scheduledAt = existing ? Number(existing.scheduled_at) : Date.now();
  if (rawSched !== undefined && rawSched !== null && rawSched !== '') {
    const parsed = typeof rawSched === 'number' ? rawSched : Number(rawSched);
    scheduledAt = Number.isFinite(parsed) && parsed > 0 ? parsed : new Date(rawSched).getTime();
  }

  return { title, caption, mediaType, mediaUrls, channels, scheduledAt };
}

// ───────────────────────── MySQL Table Setup ─────────────────────────
export async function ensureSocialTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS social_posts (
      id VARCHAR(40) PRIMARY KEY,
      title VARCHAR(150) NOT NULL,
      caption TEXT NOT NULL,
      media_type ENUM('text','image','video','carousel') NOT NULL DEFAULT 'text',
      media_urls TEXT NULL,
      channels TEXT NOT NULL,
      scheduled_at BIGINT NOT NULL,
      status ENUM('draft','scheduled','publishing','published','partial','failed') NOT NULL DEFAULT 'draft',
      results LONGTEXT NULL,
      created_at BIGINT NOT NULL,
      published_at BIGINT NULL,
      INDEX idx_social_sched (status, scheduled_at)
    )
  `);
}

// ───────────────────────── HTTP Helper ─────────────────────────
async function fetchJson(url, options = {}, timeoutMs = 45000) {
  const res = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let data = {};
  if (text) {
    try { data = JSON.parse(text); } catch { data = { raw: text }; }
  }
  return { ok: res.ok, status: res.status, headers: res.headers, data };
}

// ───────────────────────── Channel Publishers ─────────────────────────
async function publishFacebook(post) {
  const pageId = (process.env.FB_PAGE_ID || '').trim();
  const token = (process.env.FB_PAGE_TOKEN || '').trim();
  if (!pageId || !token) {
    const missing = [!pageId && 'FB_PAGE_ID', !token && 'FB_PAGE_TOKEN'].filter(Boolean);
    return { ok: false, missingConfig: true, error: `Missing env vars: ${missing.join(', ')}` };
  }

  const base = `https://graph.facebook.com/${GRAPH_API_VERSION}/${encodeURIComponent(pageId)}`;
  const { caption, mediaType, mediaUrls } = post;

  if (mediaType === 'video' && mediaUrls[0]) {
    const r = await fetchJson(`${base}/videos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file_url: mediaUrls[0], description: caption, access_token: token }),
    }, 90000);
    if (!r.ok) return { ok: false, error: r.data?.error?.message || `Facebook HTTP ${r.status}` };
    const id = r.data.id;
    return { ok: true, id, url: id ? `https://www.facebook.com/${id}` : undefined };
  }

  if (mediaUrls.length > 1) {
    const mediaIds = [];
    for (const url of mediaUrls.slice(0, 10)) {
      if (isVideoUrl(url)) continue;
      const up = await fetchJson(`${base}/photos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, published: false, access_token: token }),
      });
      if (!up.ok || !up.data?.id) {
        return { ok: false, error: up.data?.error?.message || `Facebook photo upload HTTP ${up.status}` };
      }
      mediaIds.push({ media_fbid: up.data.id });
    }
    if (mediaIds.length > 0) {
      const r = await fetchJson(`${base}/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: caption, attached_media: mediaIds, access_token: token }),
      });
      if (!r.ok) return { ok: false, error: r.data?.error?.message || `Facebook HTTP ${r.status}` };
      const id = r.data.id;
      return { ok: true, id, url: id ? `https://www.facebook.com/${id}` : undefined };
    }
  }

  if (mediaUrls[0] && !isVideoUrl(mediaUrls[0])) {
    const r = await fetchJson(`${base}/photos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: mediaUrls[0], caption, access_token: token }),
    });
    if (!r.ok) return { ok: false, error: r.data?.error?.message || `Facebook HTTP ${r.status}` };
    const id = r.data.post_id || r.data.id;
    return { ok: true, id, url: id ? `https://www.facebook.com/${id}` : undefined };
  }

  const r = await fetchJson(`${base}/feed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: caption, access_token: token }),
  });
  if (!r.ok) return { ok: false, error: r.data?.error?.message || `Facebook HTTP ${r.status}` };
  const id = r.data.id;
  return { ok: true, id, url: id ? `https://www.facebook.com/${id}` : undefined };
}

async function waitIgContainer(igBase, containerId, token) {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    const url = `${igBase}/${encodeURIComponent(containerId)}?fields=status_code,status&access_token=${encodeURIComponent(token)}`;
    const r = await fetchJson(url);
    if (!r.ok) throw new Error(r.data?.error?.message || `IG container check HTTP ${r.status}`);
    const code = r.data?.status_code;
    if (code === 'FINISHED' || code === 'PUBLISHED') return;
    if (code === 'ERROR' || code === 'EXPIRED') {
      throw new Error(`IG container ${code}: ${r.data?.status || 'processing failed'}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error('IG media container timed out waiting for FINISHED');
}

async function createIgContainer(igBase, igId, payload) {
  const r = await fetchJson(`${igBase}/${encodeURIComponent(igId)}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!r.ok || !r.data?.id) {
    throw new Error(r.data?.error?.message || `IG create container HTTP ${r.status}`);
  }
  return r.data.id;
}

async function publishInstagram(post) {
  const igId = (process.env.IG_USER_ID || '').trim();
  const igAccessToken = (process.env.IG_ACCESS_TOKEN || '').trim();
  const fbPageToken = (process.env.FB_PAGE_TOKEN || '').trim();
  const token = igAccessToken || fbPageToken;

  if (!igId || !token) {
    const missing = [!igId && 'IG_USER_ID', !token && 'IG_ACCESS_TOKEN (or FB_PAGE_TOKEN)'].filter(Boolean);
    return { ok: false, missingConfig: true, error: `Missing env vars: ${missing.join(', ')}` };
  }

  const { caption, mediaType, mediaUrls } = post;
  if (!mediaUrls.length) {
    return { ok: false, error: 'Instagram requires at least one public image or video URL' };
  }

  const useIgGraph = (Boolean(igAccessToken) && !fbPageToken) || token.startsWith('IG');
  const igBase = `https://${useIgGraph ? 'graph.instagram.com' : 'graph.facebook.com'}/${GRAPH_API_VERSION}`;

  try {
    let containerId;
    if (mediaType === 'carousel' || mediaUrls.length > 1) {
      const childIds = [];
      for (const url of mediaUrls.slice(0, 10)) {
        const childPayload = isVideoUrl(url)
          ? { media_type: 'VIDEO', video_url: url, is_carousel_item: true, access_token: token }
          : { image_url: url, is_carousel_item: true, access_token: token };
        const childId = await createIgContainer(igBase, igId, childPayload);
        await waitIgContainer(igBase, childId, token);
        childIds.push(childId);
      }
      containerId = await createIgContainer(igBase, igId, {
        media_type: 'CAROUSEL',
        children: childIds.join(','),
        caption,
        access_token: token,
      });
    } else if (mediaType === 'video' || isVideoUrl(mediaUrls[0])) {
      containerId = await createIgContainer(igBase, igId, {
        media_type: 'REELS',
        video_url: mediaUrls[0],
        caption,
        access_token: token,
      });
    } else {
      containerId = await createIgContainer(igBase, igId, {
        image_url: mediaUrls[0],
        caption,
        access_token: token,
      });
    }

    await waitIgContainer(igBase, containerId, token);

    const pub = await fetchJson(`${igBase}/${encodeURIComponent(igId)}/media_publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ creation_id: containerId, access_token: token }),
    });
    if (!pub.ok || !pub.data?.id) {
      return { ok: false, error: pub.data?.error?.message || `IG media_publish HTTP ${pub.status}` };
    }

    let permalink;
    try {
      const info = await fetchJson(
        `${igBase}/${encodeURIComponent(pub.data.id)}?fields=permalink&access_token=${encodeURIComponent(token)}`
      );
      if (info.ok && info.data?.permalink) permalink = info.data.permalink;
    } catch { /* permalink lookup is optional */ }

    return { ok: true, id: pub.data.id, url: permalink };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function getLineAccessToken() {
  const staticToken = (process.env.LINE_CHANNEL_ACCESS_TOKEN || '').trim();
  if (staticToken) return { token: staticToken };

  const clientId = (process.env.LINE_CHANNEL_ID || '').trim();
  const clientSecret = (process.env.LINE_CHANNEL_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    return {
      missingConfig: true,
      error: 'Missing env vars: LINE_CHANNEL_ACCESS_TOKEN (or LINE_CHANNEL_ID + LINE_CHANNEL_SECRET)',
    };
  }

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
  });
  const r = await fetchJson('https://api.line.me/oauth2/v3/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!r.ok || !r.data?.access_token) {
    return { error: r.data?.error_description || r.data?.error || `LINE token HTTP ${r.status}` };
  }
  return { token: r.data.access_token };
}

async function publishLine(post) {
  const auth = await getLineAccessToken();
  if (!auth.token) {
    return { ok: false, missingConfig: Boolean(auth.missingConfig), error: auth.error };
  }

  const { caption, mediaType, mediaUrls } = post;
  const messages = [];
  const httpsUrls = mediaUrls.filter(isHttpsUrl);
  const imagePreview = httpsUrls.find(isImageUrl);
  const videoUrl = httpsUrls.find(isVideoUrl);

  let textBody = caption;
  if (mediaType === 'video' && videoUrl && !imagePreview) {
    // LINE video messages require a separate HTTPS previewImageUrl; fallback to text link if no image preview exists
    textBody = `${caption}\n\n🎬 ${videoUrl}`;
  }
  if (textBody) {
    messages.push({ type: 'text', text: textBody.slice(0, 5000) });
  }

  if (mediaType === 'video' && videoUrl && imagePreview) {
    messages.push({ type: 'video', originalContentUrl: videoUrl, previewImageUrl: imagePreview });
  } else {
    for (const imgUrl of httpsUrls.filter(isImageUrl).slice(0, 4)) {
      messages.push({ type: 'image', originalContentUrl: imgUrl, previewImageUrl: imgUrl });
    }
  }

  if (messages.length === 0) {
    return { ok: false, error: 'LINE broadcast requires text or HTTPS media' };
  }

  const r = await fetchJson('https://api.line.me/v2/bot/message/broadcast', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${auth.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ messages: messages.slice(0, 5) }),
  });

  if (!r.ok) {
    return { ok: false, error: r.data?.message || `LINE broadcast HTTP ${r.status}` };
  }
  return { ok: true, id: r.headers.get('x-line-request-id') || 'broadcast' };
}

async function resolveZernioTiktokAccountId(apiKey) {
  const configured = (process.env.ZERNIO_TIKTOK_ACCOUNT_ID || '').trim();
  if (configured) return { accountId: configured };

  const r = await fetchJson('https://zernio.com/api/v1/accounts', {
    method: 'GET',
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!r.ok) {
    return { error: r.data?.error || r.data?.message || `Zernio accounts HTTP ${r.status}` };
  }

  const list = Array.isArray(r.data) ? r.data : (r.data?.accounts || r.data?.data || []);
  const tt = list.find((a) => String(a?.platform || '').toLowerCase() === 'tiktok');
  const accountId = tt?._id || tt?.id || tt?.accountId;
  if (!accountId) {
    return { error: 'No connected TikTok account found in Zernio' };
  }
  return { accountId };
}

async function publishTiktok(post) {
  const apiKey = (process.env.ZERNIO_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, missingConfig: true, error: 'Missing env vars: ZERNIO_API_KEY' };
  }

  const { caption, mediaType, mediaUrls } = post;
  if (!mediaUrls.length) {
    return { ok: false, error: 'TikTok requires at least one public video or image URL' };
  }

  const acc = await resolveZernioTiktokAccountId(apiKey);
  if (!acc.accountId) return { ok: false, error: acc.error };

  const payload = {
    content: caption,
    mediaItems: mediaUrls.map((url) => ({
      type: mediaType === 'video' || isVideoUrl(url) ? 'video' : 'image',
      url,
    })),
    platforms: [{ platform: 'tiktok', accountId: acc.accountId }],
    publishNow: true,
    tiktokSettings: {
      privacy_level: 'PUBLIC_TO_EVERYONE',
      allow_comment: true,
      allow_duet: true,
      allow_stitch: true,
      content_preview_confirmed: true,
      express_consent_given: true,
    },
  };

  const r = await fetchJson('https://zernio.com/api/v1/posts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  }, 90000);

  if (!r.ok) {
    return { ok: false, error: r.data?.error || r.data?.message || `Zernio HTTP ${r.status}` };
  }

  const created = r.data?.post || r.data;
  const id = created?._id || created?.id || r.data?.id;
  const url = created?.platformPostUrl || created?.url || undefined;
  return { ok: true, id, url };
}

const PUBLISHERS = {
  facebook: publishFacebook,
  instagram: publishInstagram,
  line: publishLine,
  tiktok: publishTiktok,
};

async function publishToChannels(postDto, { dryRun = false } = {}) {
  const cfg = getChannelConfigStatus();
  const results = {};

  for (const ch of postDto.channels) {
    if (dryRun) {
      results[ch] = { ok: true, dryRun: true, configured: Boolean(cfg[ch]) };
      continue;
    }
    const fn = PUBLISHERS[ch];
    if (!fn) {
      results[ch] = { ok: false, error: `Unsupported channel: ${ch}` };
      continue;
    }
    try {
      results[ch] = await fn(postDto);
    } catch (err) {
      results[ch] = { ok: false, error: err.message };
    }
  }
  return results;
}

async function executePostPublish(row) {
  const dto = postDto(row);
  const results = await publishToChannels(dto, { dryRun: false });
  const entries = Object.values(results);
  const okCount = entries.filter((r) => r.ok).length;

  let nextStatus = 'failed';
  if (entries.length > 0 && okCount === entries.length) nextStatus = 'published';
  else if (okCount > 0) nextStatus = 'partial';

  const publishedAt = okCount > 0 ? Date.now() : null;
  await pool.query(
    'UPDATE social_posts SET status = ?, results = ?, published_at = ? WHERE id = ?',
    [nextStatus, JSON.stringify(results), publishedAt, row.id]
  );

  const [[updated]] = await pool.query('SELECT * FROM social_posts WHERE id = ?', [row.id]);
  return postDto(updated);
}

// ───────────────────────── Background Scheduler ─────────────────────────
let schedulerStarted = false;
let tickRunning = false;

async function runSchedulerTick() {
  if (tickRunning) return;
  tickRunning = true;
  try {
    const now = Date.now();
    const [dueRows] = await pool.query(
      "SELECT * FROM social_posts WHERE status = 'scheduled' AND scheduled_at <= ? ORDER BY scheduled_at ASC LIMIT 10",
      [now]
    );
    for (const row of dueRows) {
      const [claim] = await pool.query(
        "UPDATE social_posts SET status = 'publishing' WHERE id = ? AND status = 'scheduled'",
        [row.id]
      );
      if (!claim.affectedRows) continue;
      try {
        await executePostPublish(row);
      } catch (err) {
        console.error(`[social scheduler] post ${row.id} failed:`, err.message);
        await pool.query(
          "UPDATE social_posts SET status = 'failed', results = ? WHERE id = ?",
          [JSON.stringify({ _error: { ok: false, error: err.message } }), row.id]
        );
      }
    }
  } catch (err) {
    console.error('[social scheduler] tick error:', err.message);
  } finally {
    tickRunning = false;
  }
}

export function startSocialScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;
  setTimeout(runSchedulerTick, SCHEDULER_BOOT_DELAY_MS).unref();
  setInterval(runSchedulerTick, SCHEDULER_INTERVAL_MS).unref();
  console.log('📣 Social auto-post scheduler started (checks every 60s)');
}

// ───────────────────────── Public Media Route ─────────────────────────
export function mountSocialMedia(app) {
  app.get('/social-media/:filename', (req, res) => {
    const filename = String(req.params.filename || '');
    if (!SAFE_FILENAME_RE.test(filename) || filename.includes('..') || filename.startsWith('.')) {
      return res.status(400).json({ error: 'invalid_filename' });
    }
    const ext = path.extname(filename).toLowerCase();
    const contentType = MIME_BY_EXT[ext];
    if (!contentType) {
      return res.status(404).json({ error: 'not_found' });
    }
    const filePath = path.resolve(MEDIA_DIR, filename);
    if (!filePath.startsWith(MEDIA_DIR + path.sep)) {
      return res.status(403).json({ error: 'forbidden' });
    }
    res.set({
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=86400',
      'Accept-Ranges': 'bytes',
    });
    res.sendFile(filePath, { dotfiles: 'deny' }, (err) => {
      if (err && !res.headersSent) {
        res.status(err.code === 'ENOENT' ? 404 : 500).json({ error: 'file_not_found' });
      }
    });
  });
}

// ───────────────────────── Admin Social Routes (/api/admin/social/*) ─────────────────────────
// Mounted on `admin` router which enforces loadUser + requireAdmin for every route.
export function mountAdminSocial(adminRouter) {
  const social = express.Router();

  social.get('/status', wrap(async (req, res) => {
    res.json({
      channels: getChannelConfigStatus(),
      mediaBaseUrl: getMediaBaseUrl(req),
    });
  }));

  social.get('/posts', wrap(async (req, res) => {
    const [rows] = await pool.query(
      'SELECT * FROM social_posts ORDER BY scheduled_at DESC, created_at DESC'
    );
    res.json(rows.map(postDto));
  }));

  social.post('/posts', wrap(async (req, res) => {
    const body = req.body || {};
    const { title, caption, mediaType, mediaUrls, channels, scheduledAt } = normalizePostInput(body);
    if (!title) return res.status(400).json({ error: 'missing_title' });
    if (!caption) return res.status(400).json({ error: 'missing_caption' });
    if (channels.length === 0) return res.status(400).json({ error: 'missing_channels' });
    if (!Number.isFinite(scheduledAt)) return res.status(400).json({ error: 'invalid_scheduled_at' });

    const publishNow = Boolean(body.publishNow);
    const dryRun = Boolean(body.dryRun);
    const desiredStatus = body.status === 'scheduled'
      ? 'scheduled'
      : body.status === 'draft'
        ? 'draft'
        : (body.scheduledAt !== undefined || body.scheduled_at !== undefined ? 'scheduled' : 'draft');
    const initialStatus = publishNow && !dryRun ? 'publishing' : desiredStatus;

    const id = newPostId();
    const createdAt = Date.now();
    await pool.query(
      `INSERT INTO social_posts
       (id, title, caption, media_type, media_urls, channels, scheduled_at, status, results, created_at, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL)`,
      [id, title, caption, mediaType, JSON.stringify(mediaUrls), JSON.stringify(channels), scheduledAt, initialStatus, createdAt]
    );

    const [[row]] = await pool.query('SELECT * FROM social_posts WHERE id = ?', [id]);
    if (publishNow) {
      if (dryRun) {
        const dto = postDto(row);
        const results = await publishToChannels(dto, { dryRun: true });
        await pool.query('UPDATE social_posts SET results = ? WHERE id = ?', [JSON.stringify(results), id]);
        return res.status(201).json({ ...dto, results, dryRun: true });
      }
      const published = await executePostPublish(row);
      return res.status(201).json(published);
    }

    res.status(201).json(postDto(row));
  }));

  social.put('/posts/:id', wrap(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM social_posts WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'post_not_found' });
    if (existing.status === 'publishing') return res.status(409).json({ error: 'post_is_publishing' });

    const body = req.body || {};
    const { title, caption, mediaType, mediaUrls, channels, scheduledAt } = normalizePostInput(body, existing);
    if (!title) return res.status(400).json({ error: 'missing_title' });
    if (!caption) return res.status(400).json({ error: 'missing_caption' });
    if (channels.length === 0) return res.status(400).json({ error: 'missing_channels' });
    if (!Number.isFinite(scheduledAt)) return res.status(400).json({ error: 'invalid_scheduled_at' });

    let nextStatus = existing.status;
    if (body.status === 'draft' || body.status === 'scheduled') {
      nextStatus = body.status;
    }

    await pool.query(
      `UPDATE social_posts
       SET title = ?, caption = ?, media_type = ?, media_urls = ?, channels = ?, scheduled_at = ?, status = ?
       WHERE id = ?`,
      [title, caption, mediaType, JSON.stringify(mediaUrls), JSON.stringify(channels), scheduledAt, nextStatus, req.params.id]
    );
    const [[updated]] = await pool.query('SELECT * FROM social_posts WHERE id = ?', [req.params.id]);
    res.json(postDto(updated));
  }));

  social.post('/posts/:id/publish', wrap(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM social_posts WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'post_not_found' });

    const dryRun = Boolean(req.body?.dryRun);
    if (dryRun) {
      const dto = postDto(existing);
      const results = await publishToChannels(dto, { dryRun: true });
      if (existing.status === 'draft' || existing.status === 'scheduled') {
        await pool.query('UPDATE social_posts SET results = ? WHERE id = ?', [JSON.stringify(results), existing.id]);
      }
      return res.json({ ...dto, results, dryRun: true });
    }

    const [claim] = await pool.query(
      "UPDATE social_posts SET status = 'publishing' WHERE id = ? AND status <> 'publishing'",
      [existing.id]
    );
    if (!claim.affectedRows) return res.status(409).json({ error: 'already_publishing' });

    const updated = await executePostPublish(existing);
    res.json(updated);
  }));

  social.delete('/posts/:id', wrap(async (req, res) => {
    const [r] = await pool.query('DELETE FROM social_posts WHERE id = ?', [req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'post_not_found' });
    res.json({ ok: true });
  }));

  // 75MB JSON limit scoped ONLY to /api/admin/social/upload (after loadUser + requireAdmin)
  social.post('/upload', express.json({ limit: '75mb' }), wrap(async (req, res) => {
    const body = req.body || {};
    let mimeType = String(body.mimeType || '').trim().toLowerCase();
    let base64 = String(body.contentBase64 || '').trim();

    if (!base64 && typeof body.dataUrl === 'string') {
      const match = body.dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
      if (!match) return res.status(400).json({ error: 'invalid_data_url' });
      mimeType = mimeType || match[1].trim().toLowerCase();
      base64 = match[2].trim();
    }

    if (!base64) return res.status(400).json({ error: 'missing_file_content' });

    const rawFilename = String(body.filename || 'media');
    const rawExt = path.extname(rawFilename).toLowerCase();
    const ext = EXT_BY_MIME[mimeType] || (MIME_BY_EXT[rawExt] ? rawExt : '');
    if (!ext) {
      return res.status(400).json({ error: 'unsupported_media_type' });
    }

    const buf = Buffer.from(base64, 'base64');
    if (!buf.length) return res.status(400).json({ error: 'empty_file' });
    if (buf.length > MAX_UPLOAD_BYTES) return res.status(413).json({ error: 'file_too_large' });

    const rawBase = path.basename(rawFilename, path.extname(rawFilename));
    const safeBase = rawBase
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'media';
    const finalName = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${safeBase}${ext}`;
    const destPath = path.resolve(MEDIA_DIR, finalName);
    if (!destPath.startsWith(MEDIA_DIR + path.sep)) {
      return res.status(400).json({ error: 'invalid_filename' });
    }

    await fs.promises.writeFile(destPath, buf);
    const baseUrl = getMediaBaseUrl(req);
    const url = `${baseUrl}/social-media/${finalName}`;
    res.json({ filename: finalName, url });
  }));

  adminRouter.use('/social', social);
}
