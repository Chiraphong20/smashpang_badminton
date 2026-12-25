import { useEffect, useState } from 'react';

// ลงทะเบียน service worker (เฉพาะตอนใช้งานจริง ไม่รบกวนตอนพัฒนา)
export function registerSW() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* ไม่รองรับ/ถูกบล็อก ก็ใช้เว็บปกติ */ }); });
}

interface BIPEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let deferred: BIPEvent | null = null;
const listeners = new Set<() => void>();
// จำว่าเครื่องนี้ติดตั้งแล้ว (เบราว์เซอร์จะไม่ยอมให้ติดตั้งซ้ำ และไม่บอกเหตุผล) — ถ้าเบราว์เซอร์กลับมาเสนอให้ติดตั้ง แปลว่าถูกถอนไปแล้ว
const FLAG = 'sp_app_installed';
const setFlag = (on: boolean) => { try { if (on) localStorage.setItem(FLAG, '1'); else localStorage.removeItem(FLAG); } catch { /* storage blocked */ } };
const hasFlag = () => { try { return localStorage.getItem(FLAG) === '1'; } catch { return false; } };
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e as BIPEvent; setFlag(false); listeners.forEach(l => l()); });
  window.addEventListener('appinstalled', () => { deferred = null; setFlag(true); listeners.forEach(l => l()); });
}

const isStandalone = () => {
  try { return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true; } catch { return false; }
};
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** สถานะการติดตั้งเป็นแอป: installed = เปิดอยู่ในแอปแล้ว · canInstall = กดติดตั้งได้ทันที · ios = ต้องทำเองผ่านเมนูแชร์ */
export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => { const l = () => force(n => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  const installed = isStandalone();
  useEffect(() => { if (installed) { setFlag(true); } }, [installed]);
  return {
    installed,
    onDevice: installed || (!deferred && hasFlag()), // ติดตั้งในเครื่องนี้แล้ว (แม้ตอนนี้เปิดจากเบราว์เซอร์)
    canInstall: !!deferred && !installed,
    ios: !installed && isIOS(),
    install: async () => {
      if (!deferred) return;
      await deferred.prompt();
      await deferred.userChoice.catch(() => null);
      deferred = null; listeners.forEach(l => l());
    },
  };
}
