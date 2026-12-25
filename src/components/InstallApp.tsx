import React, { useEffect, useState } from 'react';
import { MonitorDown, Share, X } from 'lucide-react';
import { ShareLink } from './ShareLink';
import { Ico } from './Ico';
import { cn } from '../lib/utils';
import { useInstall } from '../lib/pwa';

/** ปุ่มติดตั้งเป็นแอป (PWA): Chrome/Edge กดติดตั้งได้เลย · iPhone/iPad บอกวิธีเพิ่มลงหน้าจอหลัก · เปิดในแอปอยู่แล้วจะไม่แสดง */
export function InstallApp({ variant = 'light', collapsed = false }: { variant?: 'light' | 'dark'; collapsed?: boolean }) {
  const { installed, canInstall, ios, install } = useInstall();
  const [hint, setHint] = useState(false);
  if (installed || (!canInstall && !ios)) return null;

  const dark = variant === 'dark';
  return (
    <div>
      <button onClick={() => (canInstall ? install() : setHint(v => !v))} aria-label="ติดตั้งแอป SmashPang" title="ติดตั้งเป็นแอปบนเครื่องนี้"
        className={cn('w-full flex items-center rounded-xl transition-colors font-semibold',
          dark ? 'text-white/75 text-[15px] hover:bg-white/10' : 'text-primary bg-primary/5 hover:bg-primary/10 text-sm border border-primary/20',
          collapsed ? 'justify-center p-3.5' : 'gap-3.5 px-4 py-3')}>
        <MonitorDown size={20} className="shrink-0" />
        {!collapsed && <span>ติดตั้งแอปบนเครื่อง</span>}
      </button>
      {hint && !canInstall && (
        <p className={cn('mt-2 text-xs font-semibold leading-relaxed px-2', dark ? 'text-white/60' : 'text-gray-500')}>
          {ios
            ? <>บน iPhone/iPad: แตะปุ่มแชร์ <Ico i={Share} /> ในเบราว์เซอร์ Safari แล้วเลือก “เพิ่มลงในหน้าจอโฮม”</>
            : <>บน Android/คอม: เปิดด้วย Chrome หรือ Edge แล้วกดเมนู <b>⋮</b> → “ติดตั้งแอป” หรือ “เพิ่มลงในหน้าจอหลัก” (ถ้าเปิดจากแอป LINE/Facebook ให้กด “เปิดในเบราว์เซอร์” ก่อน)</>}
        </p>
      )}
    </div>
  );
}

/** ปุ่มติดตั้งบนหน้าแรก — แสดงเสมอ: ติดตั้งได้เลยก็ติดตั้งทันที · ติดตั้งแล้ว/เบราว์เซอร์ไม่รองรับ เปิดหน้าต่าง QR + วิธีติดตั้ง */
export function InstallHeroButton() {
  const { installed, onDevice, canInstall, install } = useInstall();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  const steps: [string, string][] = [
    ['Android', 'เปิดด้วย Chrome แล้วกดปุ่ม “ติดตั้งแอป” หน้านี้ หรือเมนู ⋮ → “ติดตั้งแอป”'],
    ['iPhone / iPad', 'เปิดด้วย Safari แตะปุ่มแชร์ แล้วเลือก “เพิ่มลงในหน้าจอโฮม”'],
    ['คอมพิวเตอร์', 'เปิดด้วย Chrome หรือ Edge แล้วกดปุ่ม “ติดตั้งแอป” หน้านี้'],
  ];
  return (
    <>
      <button onClick={() => (canInstall ? install() : setOpen(true))}
        className="inline-flex items-center gap-2 px-7 py-4 rounded-xl border-2 border-primary/30 bg-primary/5 font-headline font-black text-primary hover:bg-primary/10">
        <MonitorDown size={20} className="shrink-0" /> {onDevice ? 'ติดตั้งบนมือถือ/เครื่องอื่น' : 'ติดตั้งแอป'}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="ติดตั้งแอป SmashPang" className="bg-white rounded-3xl p-5 sm:p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-5" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-headline font-black text-xl">ติดตั้งแอป SmashPang</h3>
                <p className="text-sm font-semibold text-gray-500">{onDevice ? 'เครื่องนี้ติดตั้งแล้ว — สแกนเพื่อติดตั้งบนเครื่องอื่น' : 'ทำตามวิธีด้านล่าง หรือสแกนเพื่อติดตั้งบนมือถือ'}</p>
              </div>
              <button aria-label="ปิด" onClick={() => setOpen(false)} className="w-10 h-10 shrink-0 rounded-xl flex items-center justify-center hover:bg-gray-100"><X size={20} /></button>
            </div>
            {!installed && (
              <p className="rounded-2xl bg-primary/5 border border-primary/15 p-3 text-sm text-gray-700">
                <b className="block text-primary">{onDevice ? 'เปิดแอปที่ติดตั้งไว้' : 'กดแล้วไม่ติดตั้งให้?'}</b>
                {onDevice ? '' : 'เครื่องนี้อาจมีแอปอยู่แล้ว เบราว์เซอร์จึงไม่ติดตั้งซ้ำ — '}คอม: ค้นหา “SmashPang” ในเมนู Start · มือถือ: หาไอคอน SmashPang ในหน้าจอหลัก
              </p>
            )}
            <ol className="space-y-2.5">
              {steps.map(([t, d]) => (
                <li key={t} className="text-sm"><b className="block">{t}</b><span className="text-gray-600">{d}</span></li>
              ))}
            </ol>
            <p className="text-xs font-semibold text-gray-500">ถ้าเปิดจากแอป LINE หรือ Facebook ให้กด “เปิดในเบราว์เซอร์” ก่อน</p>
            <ShareLink url={window.location.origin + '/'} title="SmashPang" caption="สแกนเพื่อติดตั้งแอป" filename="smashpang-qrcode.png" size={150} />
          </div>
        </div>
      )}
    </>
  );
}
