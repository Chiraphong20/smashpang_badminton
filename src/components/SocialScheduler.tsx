import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ContentStudio, ContentStudioHeader } from './ContentStudio';
import { format } from 'date-fns';
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileText,
  FlaskConical,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import { userApi } from '../lib/api';

type SocialChannel = 'facebook' | 'instagram' | 'line' | 'tiktok';
type MediaType = 'text' | 'image' | 'video' | 'carousel';
type PostStatus = 'draft' | 'scheduled' | 'publishing' | 'published' | 'partial' | 'failed';

interface SocialStatusResponse {
  channels: Record<SocialChannel, boolean>;
  mediaBaseUrl?: string;
}

interface ChannelResult {
  ok: boolean;
  id?: string;
  url?: string;
  error?: string;
  dryRun?: boolean;
  missingConfig?: boolean;
}

interface SocialPost {
  id: string;
  title: string;
  caption: string;
  mediaType: MediaType;
  mediaUrls: string[];
  channels: SocialChannel[];
  scheduledAt: number;
  status: PostStatus;
  results: Partial<Record<SocialChannel, ChannelResult>> | null;
  createdAt: number;
  publishedAt: number | null;
}

const CHANNEL_META: {
  id: SocialChannel;
  label: string;
  short: string;
  hint: string;
  pillClass: string;
}[] = [
  {
    id: 'facebook',
    label: 'Facebook Page',
    short: 'Facebook',
    hint: 'โพสต์ข้อความ / รูป / วิดีโอลงเพจ',
    pillClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    short: 'IG',
    hint: 'ต้องมีรูปหรือวิดีโอ (Reels)',
    pillClass: 'bg-pink-50 text-pink-700 border-pink-200',
  },
  {
    id: 'line',
    label: 'LINE OA',
    short: 'LINE',
    hint: 'Broadcast (ฟรี 300 ข้อความ/เดือน)',
    pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    id: 'tiktok',
    label: 'TikTok (Zernio)',
    short: 'TikTok',
    hint: 'แนะนำเป็นวิดีโอ MP4',
    pillClass: 'bg-slate-100 text-slate-800 border-slate-300',
  },
];

const STATUS_META: Record<PostStatus, { label: string; badge: string }> = {
  scheduled: { label: 'รอโพสต์ตามเวลา', badge: 'bg-blue-100 text-blue-700' },
  publishing: { label: 'กำลังโพสต์...', badge: 'bg-sky-100 text-sky-700' },
  published: { label: 'โพสต์แล้ว', badge: 'bg-emerald-100 text-emerald-700' },
  partial: { label: 'โพสต์ได้บางช่องทาง', badge: 'bg-amber-100 text-amber-800' },
  failed: { label: 'ล้มเหลว', badge: 'bg-red-100 text-red-700' },
  draft: { label: 'แบบร่าง', badge: 'bg-on-surface/10 text-on-surface/70' },
};

const CAPTION_PRESETS: { label: string; title: string; caption: string }[] = [
  {
    label: 'จัดคนลงคอร์ทอัตโนมัติ',
    title: 'จัดคนลงคอร์ทอัตโนมัติ ไม่ต้องจดมือ',
    caption:
      'เบื่อไหมต้องคอยจดคิวลงกระดาษ หรือจำไม่ได้ว่าใครตีไปกี่เกมแล้ว? 🏸\n\nให้ SmashPang ช่วยจัดคนลงคอร์ทอัตโนมัติ ดูคิวบนหน้าจอได้เลย ไม่ต้องตะโกนเรียก!\n✅ จับคู่ตามระดับมือ\n✅ หน้าจอคิวสาธารณะเปิดบนมือถือ/iPad\n✅ ใช้งานฟรีบนเว็บ ไม่ต้องโหลดแอป\n\nลองใช้เลย 👉 https://smashpang.duckdns.org\n\n#SmashPang #ก๊วนแบด #แบดมินตัน #จัดก๊วนแบด',
  },
  {
    label: 'คิดเงิน 4 โหมด + PromptPay',
    title: 'คิดเงินค่าคอร์ท-ค่าลูก 4 โหมด พร้อม QR PromptPay',
    caption:
      'จบก๊วนปุ๊บ คิดเงินปั๊บ ไม่ต้องกดเครื่องคิดเลขให้ปวดหัว! 💸🏸\n\nSmashPang รองรับครบทั้ง 4 โหมดยอดฮิต:\n1️⃣ นับเกม (คิดตามที่ตีจริง)\n2️⃣ บุฟเฟต์ (เฉลี่ยเกมเท่ากัน)\n3️⃣ หารเท่า (รวมคอร์ท+ลูก หารจบในคลิกเดียว)\n4️⃣ สุ่มเพื่อนตีสนุกๆ\nพร้อมสร้าง QR พร้อมเพย์และสรุปบิลส่งเข้ากลุ่ม LINE ทันที!\n\nเริ่มจัดก๊วนเลย 👉 https://smashpang.duckdns.org\n\n#SmashPang #แบดมินตัน #ก๊วนแบดมินตัน #PromptPay',
  },
  {
    label: 'นำเข้ารายชื่อจาก LINE',
    title: 'ก๊อปรายชื่อจากกลุ่ม LINE เข้าก๊วนใน 3 วินาที',
    caption:
      'สมาชิกพิมพ์ลงชื่อในกลุ่ม LINE ยาวเป็นหางว่าว? แค่ก๊อปแล้ววางใน SmashPang! 📋✨\n\nระบบช่วยแยกรายชื่อและระดับมือให้อัตโนมัติ พร้อมเปิดลิงก์ลงชื่อล่วงหน้าให้สมาชิกเช็คจำนวนคนก่อนมาสนามได้เลย\n\nทดลองใช้ฟรี 👉 https://smashpang.duckdns.org\n\n#SmashPang #ก๊วนแบด #ตีก๊วนแบด #แบดมินตันไทย',
  },
  {
    label: 'หาก๊วนใกล้บ้าน / โปรโมตก๊วน',
    title: 'เปิดรับสมาชิกก๊วน หรือหาก๊วนตีแบดใกล้บ้าน',
    caption:
      'วันนี้ตีที่ไหนดี? 🏸🔥 ค้นหาก๊วนแบดมินตันใกล้บ้าน ดูวันเวลา ระดับมือ และค่าใช้จ่ายล่วงหน้าได้ทันที\n\nเจ้าของก๊วนก็ลงประกาศรับสมาชิกฟรีบน SmashPang ได้เลย!\nดูหน้าหาก๊วน 👉 https://smashpang.duckdns.org/?find\n\n#SmashPang #หาก๊วนแบด #ก๊วนแบด #ตีแบด',
  },
];

function defaultScheduleInput(): string {
  const now = new Date();
  const target = new Date(now);
  target.setHours(19, 0, 0, 0);
  if (target.getTime() <= now.getTime() + 15 * 60 * 1000) {
    target.setDate(target.getDate() + 1);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
}

function isVideoUrl(url: string): boolean {
  return /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(url.trim());
}

function inferMediaType(urls: string[]): MediaType {
  if (urls.length === 0) return 'text';
  if (urls.some(isVideoUrl)) return 'video';
  if (urls.length > 1) return 'carousel';
  return 'image';
}

function parseArray<T>(val: unknown, fallback: T[] = []): T[] {
  if (Array.isArray(val)) return val as T[];
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function parseResults(val: unknown): Partial<Record<SocialChannel, ChannelResult>> | null {
  if (!val) return null;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return null;
    }
  }
  if (typeof val === 'object') return val as Partial<Record<SocialChannel, ChannelResult>>;
  return null;
}

function normalizePost(raw: any): SocialPost {
  const mediaUrls = parseArray<string>(raw.mediaUrls ?? raw.media_urls);
  const channels = parseArray<SocialChannel>(raw.channels);
  return {
    id: String(raw.id),
    title: String(raw.title || ''),
    caption: String(raw.caption || ''),
    mediaType: (raw.mediaType ?? raw.media_type ?? inferMediaType(mediaUrls)) as MediaType,
    mediaUrls,
    channels,
    scheduledAt: Number(raw.scheduledAt ?? raw.scheduled_at ?? Date.now()),
    status: (raw.status || 'draft') as PostStatus,
    results: parseResults(raw.results),
    createdAt: Number(raw.createdAt ?? raw.created_at ?? Date.now()),
    publishedAt: raw.publishedAt != null ? Number(raw.publishedAt) : raw.published_at != null ? Number(raw.published_at) : null,
  };
}

function formatThaiDateTime(ms: number): string {
  if (!ms || Number.isNaN(ms)) return '—';
  try {
    return `${format(ms, 'dd/MM/yyyy HH:mm')} น.`;
  } catch {
    return '—';
  }
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('อ่านไฟล์ไม่สำเร็จ'));
    reader.readAsDataURL(file);
  });
}

// Instagram Graph API รองรับเฉพาะ JPEG — แปลงรูปที่ไม่ใช่ image/jpeg (เช่น PNG/WebP) บนพื้นหลังขาวเป็น JPEG 0.92 ก่อนอัปโหลด
function convertImageToJpegBase64(file: File): Promise<{ contentBase64: string; filename: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('ไม่สามารถสร้าง canvas เพื่อแปลงรูปเป็น JPEG ได้'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        const commaIdx = dataUrl.indexOf(',');
        const contentBase64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        const filename = /\.[^.]+$/.test(file.name) ? file.name.replace(/\.[^.]+$/, '.jpg') : `${file.name}.jpg`;
        resolve({ contentBase64, filename, mimeType: 'image/jpeg' });
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('โหลดรูปภาพเพื่อแปลงเป็น JPEG ไม่สำเร็จ'));
    };
    img.src = objectUrl;
  });
}

export function SocialScheduler() {
  const [statusData, setStatusData] = useState<SocialStatusResponse | null>(null);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(true);
  const composerRef = useRef<HTMLDivElement>(null);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Composer state
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [channels, setChannels] = useState<SocialChannel[]>(['facebook', 'instagram']);
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [urlInput, setUrlInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [scheduleInput, setScheduleInput] = useState<string>(() => defaultScheduleInput());
  const [postNowMode, setPostNowMode] = useState(false);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [busyPostId, setBusyPostId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | 'scheduled' | 'published' | 'issues' | 'draft'>('all');

  const notify = (type: 'ok' | 'err', text: string) => {
    setBannerMsg({ type, text });
    setTimeout(() => setBannerMsg(prev => (prev?.text === text ? null : prev)), 4000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [st, pl] = await Promise.all([
      userApi<SocialStatusResponse>('/admin/social/status'),
      userApi<any>('/admin/social/posts'),
    ]);
    if (st.ok && st.data) setStatusData(st.data);
    if (pl.ok && pl.data) {
      const list = Array.isArray(pl.data) ? pl.data : Array.isArray(pl.data.posts) ? pl.data.posts : [];
      setPosts(list.map(normalizePost));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const toggleChannel = (ch: SocialChannel) => {
    setChannels(prev => (prev.includes(ch) ? prev.filter(c => c !== ch) : [...prev, ch]));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      notify('err', 'ไฟล์ใหญ่เกิน 50MB กรุณาย่อขนาดไฟล์ก่อนอัปโหลด');
      return;
    }
    setUploading(true);
    try {
      const isNonJpegImage =
        (file.type.startsWith('image/') && file.type !== 'image/jpeg') ||
        (!file.type && /\.(png|webp|gif|bmp|avif)$/i.test(file.name));
      const payload = isNonJpegImage
        ? await convertImageToJpegBase64(file)
        : {
            filename: file.name,
            contentBase64: await readFileAsBase64(file),
            mimeType: file.type || (isVideoUrl(file.name) ? 'video/mp4' : 'image/jpeg'),
          };
      const res = await userApi<{ filename?: string; url?: string; error?: string }>(
        '/admin/social/upload',
        'POST',
        payload,
      );
      if (!res.ok || !res.data?.url) {
        notify('err', `อัปโหลดไม่สำเร็จ: ${res.data?.error || res.status}`);
      } else {
        setMediaUrls(prev => [...prev, res.data.url!]);
        notify('ok', `อัปโหลด ${res.data.filename || payload.filename} สำเร็จ`);
      }
    } catch (err: any) {
      notify('err', err?.message || 'อัปโหลดไฟล์ไม่สำเร็จ');
    } finally {
      setUploading(false);
    }
  };

  // รับภาพ+แคปชั่นจาก Content Studio → อัปโหลดเป็น JPEG แล้วใส่ในกล่องสร้างโพสต์
  const useStudioPost = async ({ title: t, caption: c, jpegDataUrl }: { title: string; caption: string; jpegDataUrl: string }) => {
    const res = await userApi<{ filename?: string; url?: string; error?: string }>('/admin/social/upload', 'POST', {
      filename: `smashpang-studio-${Date.now()}.jpg`,
      contentBase64: jpegDataUrl.slice(jpegDataUrl.indexOf(',') + 1),
      mimeType: 'image/jpeg',
    });
    if (!res.ok || !res.data?.url) {
      notify('err', `อัปโหลดรูปไม่สำเร็จ: ${res.data?.error || res.status}`);
      return;
    }
    setMediaUrls([res.data.url]);
    setTitle(t);
    setCaption(c);
    notify('ok', 'ใส่รูปและแคปชั่นในกล่องสร้างโพสต์แล้ว เลือกช่องทางและเวลาแล้วกดตั้งเวลาได้เลย');
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const useStudioVideo = async ({ title: t, caption: c, blob }: { title: string; caption: string; blob: Blob }) => {
    if (blob.size > 50 * 1024 * 1024) { notify('err', 'วิดีโอใหญ่เกิน 50MB'); return; }
    const contentBase64 = await readFileAsBase64(new File([blob], 'studio.mp4', { type: 'video/mp4' }));
    const res = await userApi<{ filename?: string; url?: string; error?: string }>('/admin/social/upload', 'POST', {
      filename: `smashpang-studio-${Date.now()}.mp4`, contentBase64, mimeType: 'video/mp4',
    });
    if (!res.ok || !res.data?.url) { notify('err', `อัปโหลดวิดีโอไม่สำเร็จ: ${res.data?.error || res.status}`); return; }
    setMediaUrls([res.data.url]);
    setTitle(t);
    setCaption(c);
    notify('ok', 'ใส่วิดีโอและแคปชั่นในกล่องสร้างโพสต์แล้ว เลือกช่องทาง (Reels/TikTok) และเวลาได้เลย');
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const addManualUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      notify('err', 'กรุณาใส่ Public URL ที่ขึ้นต้นด้วย https:// หรือ http://');
      return;
    }
    setMediaUrls(prev => (prev.includes(trimmed) ? prev : [...prev, trimmed]));
    setUrlInput('');
  };

  const removeMediaUrl = (url: string) => {
    setMediaUrls(prev => prev.filter(u => u !== url));
  };

  const mediaType = useMemo(() => inferMediaType(mediaUrls), [mediaUrls]);

  const resetComposer = () => {
    setTitle('');
    setCaption('');
    setMediaUrls([]);
    setUrlInput('');
    setScheduleInput(defaultScheduleInput());
    setPostNowMode(false);
  };

  const createPost = async (action: 'draft' | 'schedule' | 'publish' | 'dryRun') => {
    const cleanTitle = title.trim();
    const cleanCaption = caption.trim();
    if (!cleanTitle) {
      notify('err', 'กรุณาใส่หัวข้อโพสต์');
      return;
    }
    if (!cleanCaption) {
      notify('err', 'กรุณาใส่ข้อความ/แคปชัน');
      return;
    }
    if (channels.length === 0) {
      notify('err', 'เลือกอย่างน้อย 1 ช่องทาง');
      return;
    }
    if (channels.includes('instagram') && mediaUrls.length === 0 && action !== 'draft') {
      notify('err', 'Instagram ต้องมีรูปภาพหรือวิดีโออย่างน้อย 1 ไฟล์');
      return;
    }

    const scheduledMs =
      action === 'publish' || postNowMode
        ? Date.now()
        : scheduleInput
          ? new Date(scheduleInput).getTime()
          : Date.now();

    if (action === 'schedule' && !postNowMode && Number.isNaN(scheduledMs)) {
      notify('err', 'รูปแบบวันเวลาตั้งโพสต์ไม่ถูกต้อง');
      return;
    }

    if (action === 'publish' && !confirm(`ยืนยันโพสต์จริงทันทีไปยัง: ${channels.join(', ')}?`)) {
      return;
    }

    setSubmitting(action);
    try {
      const createBody = {
        title: cleanTitle,
        caption: cleanCaption,
        mediaType,
        mediaUrls,
        channels,
        scheduledAt: scheduledMs,
        status: action === 'schedule' && !postNowMode ? 'scheduled' : 'draft',
        publishNow: action === 'publish' || (action === 'schedule' && postNowMode),
      };

      const res = await userApi<any>('/admin/social/posts', 'POST', createBody);
      if (!res.ok) {
        notify('err', `บันทึกโพสต์ไม่สำเร็จ: ${res.data?.error || res.status}`);
        return;
      }

      const createdId = res.data?.id ?? res.data?.post?.id;
      if (action === 'dryRun' && createdId) {
        const dryRes = await userApi<any>(`/admin/social/posts/${createdId}/publish`, 'POST', { dryRun: true });
        if (!dryRes.ok) {
          notify('err', `Dry-Run ไม่สำเร็จ: ${dryRes.data?.error || dryRes.status}`);
        } else {
          notify('ok', 'ทดสอบ Dry-Run เรียบร้อย — ดูผลจำลองแต่ละช่องทางในรายการด้านล่าง');
        }
      } else if (action === 'draft') {
        notify('ok', 'บันทึกเป็นแบบร่าง (Draft) แล้ว');
      } else if (action === 'publish' || postNowMode) {
        notify('ok', 'ส่งโพสต์เรียบร้อยแล้ว');
      } else {
        notify('ok', `ตั้งเวลาโพสต์ ${formatThaiDateTime(scheduledMs)} แล้ว`);
      }

      if (action !== 'dryRun') resetComposer();
      await loadAll();
    } finally {
      setSubmitting(null);
    }
  };

  const triggerPublish = async (post: SocialPost, dryRun: boolean) => {
    if (!dryRun && !confirm(`ยืนยันโพสต์จริง "${post.title}" ทันทีไปยัง ${post.channels.join(', ')}?`)) {
      return;
    }
    setBusyPostId(post.id);
    try {
      const r = await userApi<any>(`/admin/social/posts/${post.id}/publish`, 'POST', { dryRun });
      if (!r.ok) {
        notify('err', `${dryRun ? 'Dry-Run' : 'โพสต์'} ไม่สำเร็จ: ${r.data?.error || r.status}`);
      } else {
        notify('ok', dryRun ? `Dry-Run "${post.title}" สำเร็จ` : `ส่งโพสต์ "${post.title}" แล้ว`);
      }
      await loadAll();
    } finally {
      setBusyPostId(null);
    }
  };

  const deletePost = async (post: SocialPost) => {
    if (!confirm(`ลบรายการ "${post.title}" ออกจากคิว?`)) return;
    setBusyPostId(post.id);
    try {
      const r = await userApi(`/admin/social/posts/${post.id}`, 'DELETE');
      if (!r.ok) {
        notify('err', `ลบไม่สำเร็จ: ${(r.data as any)?.error || r.status}`);
      } else {
        notify('ok', 'ลบรายการแล้ว');
        setPosts(prev => prev.filter(p => p.id !== post.id));
      }
    } finally {
      setBusyPostId(null);
    }
  };

  const sortedPosts = useMemo(() => {
    const filtered = posts.filter(p => {
      if (filterStatus === 'all') return true;
      if (filterStatus === 'issues') return p.status === 'failed' || p.status === 'partial';
      return p.status === filterStatus;
    });
    return [...filtered].sort((a, b) => {
      const aActive = a.status === 'scheduled' || a.status === 'publishing';
      const bActive = b.status === 'scheduled' || b.status === 'publishing';
      if (aActive && !bActive) return -1;
      if (!aActive && bActive) return 1;
      if (aActive && bActive) return a.scheduledAt - b.scheduledAt;
      return (b.publishedAt || b.createdAt) - (a.publishedAt || a.createdAt);
    });
  }, [posts, filterStatus]);

  const field =
    'w-full px-3.5 py-2.5 bg-background rounded-xl font-bold text-sm focus:outline-none focus:ring-2 focus:ring-primary/30';

  return (
    <div className="space-y-6">
      {bannerMsg && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-bold flex items-center justify-between gap-3 ${
            bannerMsg.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          <span>{bannerMsg.text}</span>
          <button onClick={() => setBannerMsg(null)} className="opacity-60 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. Channel Connection Status Banner */}
      <div className="bg-white rounded-3xl p-5 shadow-sm border border-on-surface/5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline font-black text-lg flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary" />
              สถานะการเชื่อมต่อช่องทาง Social
            </h2>
            <p className="text-xs font-bold text-on-surface/45">
              ตั้งค่า Token ครั้งเดียวบน VPS (.env.prod) แล้วตั้งเวลาให้ระบบยิงโพสต์อัตโนมัติได้เลย
              {statusData?.mediaBaseUrl ? ` · Media URL: ${statusData.mediaBaseUrl}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAll}
              className="px-3 py-1.5 rounded-xl bg-background hover:bg-on-surface/10 text-xs font-bold flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              รีเฟรช
            </button>
            <button
              type="button"
              onClick={() => setGuideOpen(o => !o)}
              className="px-3 py-1.5 rounded-xl bg-primary/10 text-primary hover:bg-primary/15 text-xs font-bold flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" />
              วิธีขอ Token ครั้งเดียว
              {guideOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {CHANNEL_META.map(ch => {
            const ok = Boolean(statusData?.channels?.[ch.id]);
            return (
              <div
                key={ch.id}
                className="rounded-2xl p-3.5 bg-background/70 border border-on-surface/5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">{ch.label}</p>
                  <p className="text-[11px] font-semibold text-on-surface/45 truncate">{ch.hint}</p>
                </div>
                <span
                  className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 ${
                    ok ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {ok ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                  {ok ? 'พร้อมยิงอัตโนมัติ' : 'ยังไม่ใส่ Token'}
                </span>
              </div>
            );
          })}
        </div>

        {guideOpen && (
          <div className="rounded-2xl bg-background p-4 border border-on-surface/10 space-y-3 text-xs">
            <p className="font-black text-sm text-on-surface">
              สรุปตัวแปรใน <code className="px-1.5 py-0.5 rounded bg-white border border-on-surface/10">.env.prod</code> (หลังใส่แล้วรัน <code className="px-1.5 py-0.5 rounded bg-white border border-on-surface/10">docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build</code>)
            </p>
            <div className="grid md:grid-cols-2 gap-3 text-on-surface/80 font-semibold">
              <div className="bg-white rounded-xl p-3 border border-on-surface/5 space-y-1">
                <p className="font-black text-blue-700">1. Facebook Page &amp; Instagram Business</p>
                <p>
                  ใช้ <code className="font-mono text-[11px] bg-background px-1 rounded">FB_PAGE_ID</code>,{' '}
                  <code className="font-mono text-[11px] bg-background px-1 rounded">FB_PAGE_TOKEN</code> และ{' '}
                  <code className="font-mono text-[11px] bg-background px-1 rounded">IG_USER_ID</code>
                </p>
                <p className="text-[11px] text-on-surface/55">
                  สร้าง App ที่ developers.facebook.com → Graph API Explorer ขอสิทธิ์ pages_show_list, pages_manage_posts, instagram_basic, instagram_content_publish แล้วแลกเป็น Page Token แบบไม่หมดอายุ (IG ต้องเป็น Business/Creator ที่เชื่อมกับ FB Page)
                </p>
              </div>
              <div className="bg-white rounded-xl p-3 border border-on-surface/5 space-y-1">
                <p className="font-black text-emerald-700">2. LINE Official Account (LINE OA)</p>
                <p>
                  ใช้ <code className="font-mono text-[11px] bg-background px-1 rounded">LINE_CHANNEL_ACCESS_TOKEN</code>{' '}
                  (หรือ <code className="font-mono text-[11px] bg-background px-1 rounded">LINE_CHANNEL_ID</code> +{' '}
                  <code className="font-mono text-[11px] bg-background px-1 rounded">LINE_CHANNEL_SECRET</code>)
                </p>
                <p className="text-[11px] text-on-surface/55">
                  เปิด Messaging API ที่ manager.line.biz → กดออก Channel access token (long-lived) ที่ developers.line.biz · แพ็กเกจฟรีส่ง Broadcast ได้ 300 ข้อความ/เดือน
                </p>
              </div>
              <div className="bg-white rounded-xl p-3 border border-on-surface/5 space-y-1">
                <p className="font-black text-slate-800">3. TikTok via Zernio</p>
                <p>
                  ใช้ <code className="font-mono text-[11px] bg-background px-1 rounded">ZERNIO_API_KEY</code>{' '}
                  (ไม่บังคับ: <code className="font-mono text-[11px] bg-background px-1 rounded">ZERNIO_TIKTOK_ACCOUNT_ID</code>)
                </p>
                <p className="text-[11px] text-on-surface/55">
                  สมัครที่ zernio.com → เชื่อมบัญชี TikTok → สร้าง API Key (ระบบสามารถดึง accountId อัตโนมัติจาก /api/v1/accounts ได้)
                </p>
              </div>
              <div className="bg-white rounded-xl p-3 border border-on-surface/5 space-y-1">
                <p className="font-black text-primary">4. Public Media URL (สำหรับ IG / TikTok / LINE)</p>
                <p>
                  ตั้ง <code className="font-mono text-[11px] bg-background px-1 rounded">APP_URL=https://smashpang.duckdns.org</code>
                </p>
                <p className="text-[11px] text-on-surface/55">
                  รูปและวิดีโอที่อัปโหลดในหน้านี้จะถูกเก็บและเสิร์ฟแบบสาธารณะที่ /social-media/:filename เพื่อส่งต่อให้ API ของ Meta, LINE และ TikTok ดึงไปโพสต์
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 1.5 Content Studio: สร้างภาพโปสเตอร์ + แคปชั่น + สคริปต์วิดีโอ */}
      <div className="bg-white rounded-3xl p-5 shadow-sm border border-on-surface/5 space-y-4">
        <button type="button" onClick={() => setStudioOpen(o => !o)} className="w-full flex items-center justify-between gap-2 text-left">
          <h2 className="font-headline font-black text-lg"><ContentStudioHeader /></h2>
          {studioOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {studioOpen && <ContentStudio onUse={useStudioPost} onUseVideo={useStudioVideo} />}
      </div>

      {/* 2. Create / Schedule Post Composer */}
      <div ref={composerRef} className="bg-white rounded-3xl p-5 shadow-sm border border-on-surface/5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline font-black text-lg flex items-center gap-2">
              <Plus className="w-5 h-5 text-primary" />
              สร้าง / ตั้งเวลาโพสต์ใหม่
            </h2>
            <p className="text-xs font-bold text-on-surface/45">
              เขียนโพสต์ครั้งเดียว เลือกยิงหลายช่องทาง พร้อมอัปโหลดรูป/วิดีโอจากเครื่องได้เลย
            </p>
          </div>
        </div>

        {/* Quick Thai Promo Presets */}
        <div className="space-y-1.5">
          <p className="text-xs font-bold text-on-surface/50">เทมเพลตแคปชันโปรโมต SmashPang (คลิกเพื่อเติมข้อความอัตโนมัติ)</p>
          <div className="flex flex-wrap gap-2">
            {CAPTION_PRESETS.map(p => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setTitle(p.title);
                  setCaption(p.caption);
                }}
                className="px-3 py-1.5 rounded-xl bg-background hover:bg-primary/10 hover:text-primary text-xs font-bold transition-colors border border-on-surface/5"
              >
                ✨ {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-5">
          {/* Left column: Title, Caption, Channels */}
          <div className="lg:col-span-7 space-y-4">
            <label className="block space-y-1">
              <span className="text-xs font-bold text-on-surface/50">หัวข้อโพสต์ (ใช้อ้างอิงในคิว)</span>
              <input
                className={field}
                placeholder="เช่น โปรโมตจัดคอร์ทอัตโนมัติ / คิดเงิน 4 โหมด"
                maxLength={150}
                value={title}
                onChange={e => setTitle(e.target.value)}
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-on-surface/50">ข้อความ / แคปชัน + Hashtags</span>
                <span className="text-[11px] font-bold text-on-surface/40">{caption.length} ตัวอักษร</span>
              </div>
              <textarea
                rows={6}
                className={`${field} resize-y leading-relaxed`}
                placeholder="เขียนแคปชันภาษาไทย พร้อมลิงก์ https://smashpang.duckdns.org และแฮชแท็ก..."
                value={caption}
                onChange={e => setCaption(e.target.value)}
              />
            </label>

            <div className="space-y-2">
              <span className="text-xs font-bold text-on-surface/50 block">เลือกช่องทางที่จะโพสต์</span>
              <div className="grid grid-cols-2 gap-2.5">
                {CHANNEL_META.map(ch => {
                  const checked = channels.includes(ch.id);
                  const configured = Boolean(statusData?.channels?.[ch.id]);
                  return (
                    <label
                      key={ch.id}
                      className={`cursor-pointer rounded-2xl p-3 border-2 transition-colors flex items-start gap-2.5 ${
                        checked ? 'border-primary bg-primary/5' : 'border-on-surface/10 bg-background/40 hover:bg-background'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 w-4 h-4 accent-primary"
                        checked={checked}
                        onChange={() => toggleChannel(ch.id)}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-sm">{ch.label}</span>
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${configured ? 'bg-emerald-500' : 'bg-amber-400'}`}
                            title={configured ? 'พร้อมยิงอัตโนมัติ' : 'ยังไม่ใส่ Token'}
                          />
                        </div>
                        <p className="text-[11px] font-semibold text-on-surface/50">{ch.hint}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right column: Media upload / URL + Schedule */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl bg-background/70 p-4 border border-on-surface/5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-on-surface/60 flex items-center gap-1.5">
                  {mediaType === 'video' ? <Video className="w-4 h-4" /> : <ImageIcon className="w-4 h-4" />}
                  สื่อประกอบโพสต์ ({mediaType === 'text' ? 'ข้อความอย่างเดียว' : mediaType})
                </span>
                <label className="cursor-pointer px-3 py-1.5 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 hover:opacity-95">
                  {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  {uploading ? 'กำลังอัปโหลด...' : 'อัปโหลดรูป/วิดีโอ'}
                  <input
                    type="file"
                    accept="image/*,video/mp4"
                    className="hidden"
                    disabled={uploading}
                    onChange={handleFileUpload}
                  />
                </label>
              </div>

              <div className="flex gap-2">
                <input
                  className="flex-1 px-3 py-2 rounded-xl bg-white text-xs font-bold border border-on-surface/10 focus:outline-none focus:ring-2 focus:ring-primary/30"
                  placeholder="หรือวาง Public URL (https://...)"
                  value={urlInput}
                  onChange={e => setUrlInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addManualUrl();
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={addManualUrl}
                  className="px-3 py-2 rounded-xl bg-white border border-on-surface/10 text-xs font-bold hover:bg-on-surface/5"
                >
                  เพิ่ม URL
                </button>
              </div>

              {mediaUrls.length === 0 ? (
                <p className="text-[11px] font-semibold text-on-surface/45 text-center py-4 border border-dashed border-on-surface/15 rounded-xl">
                  รองรับไฟล์รูป (PNG, JPG, WebP) หรือวิดีโอ MP4 สูงสุด 50MB
                </p>
              ) : (
                <div className="space-y-2 max-h-56 overflow-y-auto custom-scrollbar">
                  {mediaUrls.map(url => {
                    const video = isVideoUrl(url);
                    return (
                      <div key={url} className="bg-white rounded-xl p-2 border border-on-surface/10 flex items-center gap-2.5">
                        {video ? (
                          <video src={url} controls className="w-20 h-14 rounded-lg object-cover bg-black shrink-0" />
                        ) : (
                          <img src={url} alt="preview" className="w-14 h-14 rounded-lg object-cover bg-background shrink-0" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-bold text-primary truncate">{url}</p>
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-on-surface/50 hover:text-on-surface"
                          >
                            <Link2 className="w-3 h-3" /> เปิดลิงก์
                          </a>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeMediaUrl(url)}
                          className="p-1.5 rounded-lg text-red-500 hover:bg-red-50"
                          title="นำออก"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Schedule Date & Time OR Post Now */}
            <div className="rounded-2xl bg-background/70 p-4 border border-on-surface/5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-on-surface/60 flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4" />
                  เวลาเผยแพร่
                </span>
                <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    className="w-4 h-4 accent-primary"
                    checked={postNowMode}
                    onChange={e => setPostNowMode(e.target.checked)}
                  />
                  โพสต์ทันที
                </label>
              </div>

              {!postNowMode ? (
                <input
                  type="datetime-local"
                  className="w-full px-3 py-2.5 rounded-xl bg-white text-sm font-bold border border-on-surface/10 focus:outline-none focus:ring-2 focus:ring-primary/30"
                  value={scheduleInput}
                  onChange={e => setScheduleInput(e.target.value)}
                />
              ) : (
                <p className="text-xs font-bold text-primary bg-primary/10 px-3 py-2.5 rounded-xl">
                  จะยิงโพสต์ออกทุกช่องทางที่เลือกทันทีหลังกดส่ง
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={submitting !== null}
                  onClick={() => createPost('draft')}
                  className="px-3 py-2.5 rounded-xl bg-white border border-on-surface/10 font-bold text-xs hover:bg-on-surface/5 disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  {submitting === 'draft' ? 'กำลังบันทึก...' : 'บันทึกเป็น Draft'}
                </button>

                <button
                  type="button"
                  disabled={submitting !== null}
                  onClick={() => createPost('dryRun')}
                  className="px-3 py-2.5 rounded-xl bg-amber-100 text-amber-900 font-bold text-xs hover:bg-amber-200/70 disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  {submitting === 'dryRun' ? 'กำลังทดสอบ...' : 'ทดสอบ Dry-Run'}
                </button>

                {!postNowMode ? (
                  <button
                    type="button"
                    disabled={submitting !== null}
                    onClick={() => createPost('schedule')}
                    className="col-span-2 px-4 py-3 rounded-xl bg-primary text-white font-black text-sm hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <CalendarClock className="w-4 h-4" />
                    {submitting === 'schedule' ? 'กำลังตั้งเวลา...' : 'ตั้งเวลาโพสต์'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting !== null}
                    onClick={() => createPost('publish')}
                    className="col-span-2 px-4 py-3 rounded-xl bg-primary text-white font-black text-sm hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    {submitting === 'publish' ? 'กำลังโพสต์...' : 'โพสต์ทันที'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Scheduled Queue & History List */}
      <div className="bg-white rounded-3xl p-5 shadow-sm border border-on-surface/5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-headline font-black text-lg">คิวตั้งเวลา &amp; ประวัติการโพสต์ ({posts.length})</h2>
            <p className="text-xs font-bold text-on-surface/45">
              ระบบตรวจและยิงโพสต์ที่ถึงเวลาอัตโนมัติทุก 60 วินาที
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', 'ทั้งหมด'],
                ['scheduled', 'รอโพสต์ตามเวลา'],
                ['published', 'โพสต์แล้ว'],
                ['issues', 'บางส่วน/ล้มเหลว'],
                ['draft', 'แบบร่าง'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterStatus(k)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                  filterStatus === k ? 'bg-primary text-white' : 'bg-background text-on-surface/60 hover:bg-on-surface/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {loading && posts.length === 0 ? (
          <div className="py-12 text-center text-sm font-bold text-on-surface/40 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> กำลังโหลดรายการโพสต์...
          </div>
        ) : sortedPosts.length === 0 ? (
          <div className="py-12 text-center text-sm font-bold text-on-surface/35">
            ยังไม่มีโพสต์ในหมวดนี้ — สร้างโพสต์ด้านบนหรือรันสคริปต์ content pack ได้เลย
          </div>
        ) : (
          <div className="space-y-3">
            {sortedPosts.map(post => {
              const st = STATUS_META[post.status] || STATUS_META.draft;
              const isBusy = busyPostId === post.id;
              return (
                <div
                  key={post.id}
                  className="rounded-2xl border border-on-surface/10 bg-background/40 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${st.badge}`}>
                          {st.label}
                        </span>
                        <span className="text-xs font-bold text-on-surface/50 flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5" />
                          ตั้งเวลา: {formatThaiDateTime(post.scheduledAt)}
                        </span>
                        {post.publishedAt && (
                          <span className="text-xs font-bold text-emerald-700">
                            · โพสต์เมื่อ {formatThaiDateTime(post.publishedAt)}
                          </span>
                        )}
                      </div>
                      <h3 className="font-headline font-black text-base">{post.title}</h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => triggerPublish(post, false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-primary text-white hover:opacity-95 disabled:opacity-50 flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" />
                        โพสต์ทันที
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => triggerPublish(post, true)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-100 text-amber-900 hover:bg-amber-200/70 disabled:opacity-50 flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        Dry-Run
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => deletePost(post)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-on-surface/10 text-red-600 hover:bg-red-50 disabled:opacity-50 flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        ลบ
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col md:flex-row gap-3">
                    {post.mediaUrls.length > 0 && (
                      <div className="flex flex-wrap gap-2 shrink-0">
                        {post.mediaUrls.map(url =>
                          isVideoUrl(url) || post.mediaType === 'video' ? (
                            <video
                              key={url}
                              src={url}
                              controls
                              className="w-36 h-24 rounded-xl object-cover bg-black border border-on-surface/10"
                            />
                          ) : (
                            <a key={url} href={url} target="_blank" rel="noreferrer">
                              <img
                                src={url}
                                alt={post.title}
                                className="w-24 h-24 rounded-xl object-cover bg-white border border-on-surface/10"
                              />
                            </a>
                          ),
                        )}
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="text-xs font-semibold text-on-surface/75 whitespace-pre-line bg-white rounded-xl p-3 border border-on-surface/5 max-h-36 overflow-y-auto custom-scrollbar">
                        {post.caption}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {post.channels.map(ch => {
                          const meta = CHANNEL_META.find(m => m.id === ch);
                          return (
                            <span
                              key={ch}
                              className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${meta?.pillClass || 'bg-white'}`}
                            >
                              {meta?.label || ch}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Per-channel result details/errors */}
                  {post.results && Object.keys(post.results).length > 0 && (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
                      {Object.entries(post.results).map(([chKey, res]) => {
                        if (!res) return null;
                        const label = CHANNEL_META.find(m => m.id === chKey)?.short || chKey;
                        return (
                          <div
                            key={chKey}
                            className={`rounded-xl px-3 py-2 text-xs font-bold border ${
                              res.ok
                                ? res.dryRun
                                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-red-50 text-red-700 border-red-200'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              {res.ok ? (
                                res.dryRun ? (
                                  <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                )
                              ) : (
                                <XCircle className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>
                                {label}: {res.ok ? (res.dryRun ? 'Dry-Run ผ่าน' : 'สำเร็จ') : 'ไม่สำเร็จ'}
                              </span>
                            </div>
                            {res.id && <p className="text-[11px] font-semibold opacity-80 truncate mt-0.5">ID: {res.id}</p>}
                            {res.url && (
                              <a
                                href={res.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] underline block truncate mt-0.5"
                              >
                                เปิดโพสต์
                              </a>
                            )}
                            {res.error && <p className="text-[11px] font-semibold mt-0.5 break-words">{res.error}</p>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
