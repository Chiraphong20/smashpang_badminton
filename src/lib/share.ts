import { format } from 'date-fns';
import { toJpeg, toPng } from 'html-to-image';
import { Member } from '../types';
import { rankLabel } from './ranks';
import { parsePromptPayId } from './promptpay';

export const appOrigin = () =>
  typeof window !== 'undefined' ? window.location.origin : '';

export const appHostLabel = () =>
  typeof window !== 'undefined' ? window.location.host : 'SmashPang';

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const t = document.createElement('textarea');
      t.value = text;
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export async function renderElementDataUrl(
  el: HTMLElement,
  backgroundColor = '#ffffff',
  // width: บังคับความกว้างตอนแคปเป็นรูป (px) เช่น 420 = สัดส่วนแนวตั้งแบบรูปที่ส่งกันในมือถือ
  opts: { width?: number; pixelRatio?: number; type?: 'png' | 'jpeg' } = {}
): Promise<string> {
  const w = opts.width;
  let target = el;
  let holder: HTMLElement | null = null;
  if (w) {
    // คัดลอกการ์ดไปวางนอกจอในกล่องกว้าง w px เพื่อให้เลย์เอาต์จัดใหม่ตามความกว้างนั้นจริงๆ
    // (ตัวเลือก width ของ html-to-image แค่ตัดผ้าใบ ไม่ได้จัดเลย์เอาต์ใหม่)
    holder = document.createElement('div');
    holder.style.cssText = `position:fixed;left:-10000px;top:0;width:${w}px;pointer-events:none;`;
    target = el.cloneNode(true) as HTMLElement;
    target.style.width = '100%';
    target.style.maxWidth = '100%';
    target.style.margin = '0';
    holder.appendChild(target);
    document.body.appendChild(holder);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  }
  try {
    const o = { pixelRatio: opts.pixelRatio ?? 2, backgroundColor, cacheBust: false, quality: 0.92 };
    return opts.type === 'jpeg' ? await toJpeg(target, o) : await toPng(target, o);
  } finally {
    holder?.remove();
  }
}

export async function downloadElementPng(
  el: HTMLElement,
  filename: string,
  backgroundColor = '#ffffff',
  opts: { width?: number; pixelRatio?: number } = {}
): Promise<void> {
  const safeName = filename.replace(/[\\/:*?"<>|]+/g, '-');
  const url = await renderElementDataUrl(el, backgroundColor, opts);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.click();
}

export function formatBillText({
  groupName,
  members,
  promptPay,
  totalPaid = 0,
  date = new Date(),
  url,
}: {
  groupName?: string;
  members: Member[];
  promptPay?: { id: string; name: string };
  totalPaid?: number;
  date?: Date;
  url?: string;
}): string {
  const pending = members
    .filter(m => m.balance > 0)
    .sort((a, b) => b.balance - a.balance);
  const paidCount = members.filter(m => m.status === 'paid').length;
  const totalPending = pending.reduce((sum, m) => sum + m.balance, 0);

  const lines: string[] = [
    `🏸 SmashPang${groupName ? ` · ${groupName}` : ''} — สรุปบิลเซสชัน`,
    `📅 ${format(date, 'dd/MM/yyyy HH:mm น.')}`,
    '─────────────────────',
  ];

  if (pending.length > 0) {
    lines.push(`⏳ ค้างชำระ (${pending.length} คน):`);
    pending.forEach(m => {
      lines.push(`• ${m.name} (${rankLabel(m.rank)}) — ฿${m.balance.toFixed(0)}`);
    });
  } else {
    lines.push('✅ ทุกคนชำระครบแล้ว!');
  }

  lines.push('─────────────────────');
  lines.push(`ยอดค้างชำระรวม: ฿${totalPending.toLocaleString()}`);
  if (totalPaid > 0 || paidCount > 0) {
    lines.push(`รับแล้ว (${paidCount} คน): ฿${totalPaid.toLocaleString()}`);
  }

  if (promptPay?.id && parsePromptPayId(promptPay.id)) {
    lines.push(
      `📱 พร้อมเพย์: ${promptPay.id}${promptPay.name ? ` (${promptPay.name})` : ''}`
    );
  }

  if (url) {
    lines.push(`🔗 ${url}`);
  } else if (typeof window !== 'undefined') {
    lines.push(`🔗 ${window.location.origin}${window.location.pathname}`);
  }

  return lines.join('\n');
}
