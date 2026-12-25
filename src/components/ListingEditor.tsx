import React, { useEffect, useState } from 'react';
import { Megaphone, Plus, Trash2, ImagePlus } from 'lucide-react';
import { resizeToPoster } from '../lib/image';
import { cn } from '../lib/utils';
import { apiFetch, apiJson, userApi, Me, DAY_NAMES, ListingSlot } from '../lib/api';
import { RANKS } from '../types';

interface Form {
  listed: boolean;
  description: string;
  venue: string;
  area: string;
  mapUrl: string;
  schedule: ListingSlot[];
  levels: string[];
  price: string;
  contact: string;
  poster: string;
}

const EMPTY: Form = { listed: false, description: '', venue: '', area: '', mapUrl: '', schedule: [], levels: [], price: '', contact: '', poster: '' };

const ERRORS: Record<string, string> = {
  listing_incomplete: 'ต้องใส่สถานที่และวันเวลาอย่างน้อย 1 รายการก่อนเปิดประกาศ',
  invalid_poster: 'รูปโปสเตอร์ไม่ถูกต้องหรือใหญ่เกินไป ลองเลือกรูปอื่น',
  invalid_listing: 'ข้อมูลไม่ถูกต้อง (ลิงก์แผนที่ต้องเป็นลิงก์จาก Google Maps หรือพิกัด เช่น 13.7563, 100.5018)',
};

// แปลงสิ่งที่วางจาก Google Maps (ลิงก์ / ชื่อที่+ลิงก์ / พิกัด) ให้เป็นลิงก์เดียวที่เปิดแผนที่ได้ — ถ้าอ่านไม่ออกคืนค่าเดิม
export function normalizeMapInput(text: string): string {
  const t = text.trim();
  if (!t) return '';
  const url = t.match(/https?:\/\/[^\s<>"']+/i);
  if (url) return url[0].replace(/[.,;)\]]+$/, '').slice(0, 300);
  const c = t.match(/(-?\d{1,3}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (c && Math.abs(Number(c[1])) <= 90 && Math.abs(Number(c[2])) <= 180) return `https://www.google.com/maps?q=${Number(c[1])},${Number(c[2])}`;
  return text;
}

const input = 'w-full px-4 py-3 bg-surface-container rounded-xl font-bold text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30';

// ตั้งค่าประกาศหาสมาชิก — แสดงในหน้า "หาก๊วน" (/?find) เมื่อเปิดประกาศ
export function ListingEditor() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [posterDirty, setPosterDirty] = useState(false);

  const pickPoster = async (file?: File) => {
    if (!file) return;
    try { set('poster', await resizeToPoster(file)); setPosterDirty(true); }
    catch { setMessage({ ok: false, text: 'เปิดรูปนี้ไม่ได้ ลองไฟล์ JPG/PNG' }); }
  };

  useEffect(() => {
    apiFetch('/listing').then(async res => {
      if (res.ok) {
        const d = await res.json();
        let contact = d.contact || '';
        if (!contact) {
          // เติมช่องทางติดต่อจากข้อมูลผู้จัดที่ตั้งไว้ตอนสมัคร
          const m = await userApi<Me>('/me').catch(() => null);
          const c = m && m.ok ? m.data.contact : undefined;
          if (c) contact = [c.line && c.showLine ? `LINE: ${c.line}` : '', c.phone && c.showPhone ? c.phone : ''].filter(Boolean).join(' / ');
        }
        setForm({ ...EMPTY, ...d, contact, schedule: d.schedule ?? [], levels: d.levels ?? [] });
      }
      setLoaded(true);
    }).catch(() => setLoaded(true));
  }, []);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => ({ ...f, [k]: v }));
  const setSlot = (i: number, patch: Partial<ListingSlot>) =>
    set('schedule', form.schedule.map((s, j) => j === i ? { ...s, ...patch } : s));
  const toggleLevel = (l: string) =>
    set('levels', form.levels.includes(l) ? form.levels.filter(x => x !== l) : [...form.levels, l]);

  const save = async () => {
    setBusy(true); setMessage(null);
    try {
      // ส่งรูปเฉพาะเมื่อมีการเปลี่ยน (รูปเดิมอยู่บนเซิร์ฟเวอร์แล้ว)
      const { poster, ...rest } = form;
      const res = await apiJson('/listing', posterDirty ? form : rest, 'PUT');
      if (res.ok) setPosterDirty(false);
      if (res.ok) setMessage({ ok: true, text: form.listed ? 'บันทึกแล้ว — ก๊วนของคุณขึ้นในหน้าหาก๊วน' : 'บันทึกแล้ว (ยังไม่เปิดประกาศ)' });
      else {
        const d = await res.json().catch(() => ({}));
        setMessage({ ok: false, text: (d.error === 'plan_limit' && d.message) || ERRORS[d.error] || 'บันทึกไม่สำเร็จ' });
      }
    } catch {
      setMessage({ ok: false, text: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้' });
    }
    setBusy(false);
  };

  if (!loaded) return null;

  return (
    <section className="bg-white rounded-[2rem] sm:rounded-[2.5rem] p-5 sm:p-8 shadow-sm border border-on-surface/5 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-on-surface/40"><Megaphone size={16} /> ประกาศหาสมาชิก</h3>
        <label className="flex items-center gap-2 cursor-pointer font-bold text-sm">
          <input type="checkbox" className="w-5 h-5 accent-primary" checked={form.listed} onChange={e => set('listed', e.target.checked)} />
          เปิดประกาศ
        </label>
      </div>
      <p className="text-xs text-on-surface/50">แสดงในหน้า "หาก๊วน" ให้นักแบดที่อยากหาที่ตีค้นเจอ — ไม่เผยรหัสก๊วนของคุณ</p>

      <div className="space-y-2">
        <p className="text-xs font-black text-on-surface/50">โปสเตอร์ก๊วน <span className="font-bold text-on-surface/30">(ไม่บังคับ — แสดงบนการ์ดในหน้าหาก๊วน)</span></p>
        <div className="flex flex-wrap items-start gap-4">
          {form.poster ? (
            <img src={form.poster} alt="โปสเตอร์ก๊วน" className="w-40 max-h-56 object-contain rounded-2xl border border-on-surface/10 bg-background" />
          ) : (
            <div className="w-40 h-40 rounded-2xl border-2 border-dashed border-on-surface/15 flex flex-col items-center justify-center gap-1 text-on-surface/35">
              <ImagePlus size={28} /><span className="text-xs font-bold">ยังไม่มีโปสเตอร์</span>
            </div>
          )}
          <div className="space-y-2">
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary/10 text-primary font-black text-sm cursor-pointer hover:bg-primary/15">
              <ImagePlus size={16} /> {form.poster ? 'เปลี่ยนรูป' : 'เลือกรูปโปสเตอร์'}
              <input type="file" accept="image/*" className="hidden" onChange={e => { pickPoster(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {form.poster && <button onClick={() => { set('poster', ''); setPosterDirty(true); }} className="block text-xs font-bold text-on-surface/40 hover:text-error">ลบโปสเตอร์</button>}
            <p className="text-xs font-semibold text-on-surface/40 max-w-xs">ระบบย่อรูปให้อัตโนมัติ · แนะนำรูปแนวตั้งหรือสี่เหลี่ยม · กด "บันทึกประกาศ" เพื่อเผยแพร่</p>
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <input className={input} placeholder="สถานที่ เช่น สนามแบด ABC *" maxLength={150} value={form.venue} onChange={e => set('venue', e.target.value)} />
        <input className={input} placeholder="พื้นที่ เช่น ลาดพร้าว กรุงเทพฯ" maxLength={80} value={form.area} onChange={e => set('area', e.target.value)} />
        <div className="md:col-span-2 space-y-1.5">
          <input className={input} placeholder="วางลิงก์/พิกัดที่แชร์จาก Google Maps (ไม่บังคับ)" maxLength={600} value={form.mapUrl}
            onChange={e => set('mapUrl', e.target.value)}
            onPaste={e => { e.preventDefault(); set('mapUrl', normalizeMapInput(e.clipboardData.getData('text'))); }}
            onBlur={e => set('mapUrl', normalizeMapInput(e.target.value))} />
          <p className="text-xs text-on-surface/40 font-semibold px-1">
            เปิด Google Maps → กด "แชร์" → คัดลอกลิงก์ แล้ววางตรงนี้ (วางพิกัด เช่น 13.7563, 100.5018 ก็ได้)
            {/^https?:\/\//i.test(form.mapUrl) && <> · <a href={form.mapUrl} target="_blank" rel="noreferrer" className="text-primary font-black hover:underline">ทดลองเปิดแผนที่ ↗</a></>}
          </p>
        </div>
        <input className={input} placeholder="ค่าใช้จ่าย เช่น 150 บาท/คน" maxLength={100} value={form.price} onChange={e => set('price', e.target.value)} />
        <input className={input} placeholder="ช่องทางติดต่อ เช่น LINE: smash01 / 08x-xxx-xxxx" maxLength={200} value={form.contact} onChange={e => set('contact', e.target.value)} />
        <textarea className={cn(input, 'md:col-span-2 resize-none')} rows={2} placeholder="รายละเอียดเพิ่มเติม เช่น บรรยากาศก๊วน ลูกที่ใช้" maxLength={500} value={form.description} onChange={e => set('description', e.target.value)} />
      </div>

      <div className="space-y-3">
        <p className="text-xs font-black text-on-surface/50">วันและเวลาที่ตี * <span className="font-bold text-on-surface/30">(เว้นเวลาจบว่าง = "เป็นต้นไป")</span></p>
        {form.schedule.map((s, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <select className={cn(input, 'w-auto')} value={s.day} onChange={e => setSlot(i, { day: Number(e.target.value) })}>
              {DAY_NAMES.map((d, n) => <option key={d} value={n}>{d}</option>)}
            </select>
            <input type="time" className={cn(input, 'w-auto')} value={s.start} onChange={e => setSlot(i, { start: e.target.value })} />
            <span className="font-bold text-on-surface/40">–</span>
            <input type="time" className={cn(input, 'w-auto')} value={s.end} onChange={e => setSlot(i, { end: e.target.value })} />
            <button onClick={() => set('schedule', form.schedule.filter((_, j) => j !== i))} className="p-2 text-on-surface/30 hover:text-error" aria-label="ลบ"><Trash2 size={18} /></button>
          </div>
        ))}
        {form.schedule.length < 7 && (
          <button onClick={() => set('schedule', [...form.schedule, { day: 1, start: '18:00', end: '21:00' }])}
            className="flex items-center gap-1 text-sm font-bold text-primary hover:underline"><Plus size={16} /> เพิ่มวัน</button>
        )}
      </div>

      <div className="space-y-3">
        <p className="text-xs font-black text-on-surface/50">ระดับมือที่เปิดรับ (ไม่เลือก = รับทุกระดับ)</p>
        <div className="flex flex-wrap gap-2">
          {RANKS.map(l => (
            <button key={l} onClick={() => toggleLevel(l)}
              className={cn('px-3 py-1.5 rounded-lg text-sm font-black border-2 transition-all',
                form.levels.includes(l) ? 'bg-primary text-white border-primary' : 'border-on-surface/10 text-on-surface/60 hover:border-primary/40')}>{l}</button>
          ))}
        </div>
      </div>

      {message && <p className={cn('text-sm font-bold', message.ok ? 'text-tertiary' : 'text-error')}>{message.text}</p>}
      <button onClick={save} disabled={busy} className="px-8 py-3 bg-primary text-on-primary rounded-xl font-black disabled:opacity-40">{busy ? 'กำลังบันทึก...' : 'บันทึกประกาศ'}</button>
    </section>
  );
}
