import React, { useState } from 'react';
import { authField, authPrimary, authGhost } from './AuthShell';
import { Me, userApi } from '../lib/api';

// ───────────────────────── ป๊อปอัปข้อมูลติดต่อ (หลังสมัคร/เข้าครั้งแรก) ─────────────────────────
export function ContactModal({ me, onClose }: { me: Me; onClose: () => void }) {
  const c = me.contact;
  const [name, setName] = useState(c?.name || '');
  const [phone, setPhone] = useState(c?.phone || '');
  const [line, setLine] = useState(c?.line || '');
  const [showPhone, setShowPhone] = useState(c?.showPhone ?? true);
  const [showLine, setShowLine] = useState(c?.showLine ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (skip = false) => {
    setBusy(true); setError('');
    const r = await userApi<{ error?: string }>('/me/contact', 'PUT', skip ? { skip: true } : { name, phone, line, showPhone, showLine });
    setBusy(false);
    if (!r.ok) { setError(r.data.error === 'invalid_phone' ? 'เบอร์โทรไม่ถูกต้อง (ตัวเลข 9–15 หลัก)' : 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง'); return; }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[600] bg-black/50 flex items-center justify-center p-4">
      <form onSubmit={e => { e.preventDefault(); save(); }} className="bg-white rounded-2xl w-full max-w-md p-6 space-y-3 max-h-[92vh] overflow-y-auto">
        <h3 className="font-headline font-black text-2xl text-gray-900 text-center">👤 ข้อมูลติดต่อของคุณ</h3>
        <p className="text-xs text-gray-500 text-center">ใช้เติมช่องทางติดต่อในประกาศหาสมาชิกให้อัตโนมัติ · ข้ามไปก่อนได้</p>
        <label className="block text-sm font-bold text-gray-700">ชื่อผู้จัด / Admin
          <input className={`${authField} mt-1`} value={name} onChange={e => setName(e.target.value)} maxLength={60} placeholder="เช่น คุณแมก" />
        </label>
        <label className="block text-sm font-bold text-gray-700">เบอร์โทรศัพท์
          <input className={`${authField} mt-1`} value={phone} onChange={e => setPhone(e.target.value)} inputMode="tel" maxLength={20} placeholder="08x-xxx-xxxx" />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700 font-semibold">
          <input type="checkbox" checked={showPhone} onChange={e => setShowPhone(e.target.checked)} className="w-4 h-4" /> แสดงเบอร์โทรในหน้าค้นหาก๊วน
        </label>
        <label className="block text-sm font-bold text-gray-700">Line ID
          <input className={`${authField} mt-1`} value={line} onChange={e => setLine(e.target.value)} maxLength={60} autoCapitalize="none" placeholder="Line ID" />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700 font-semibold">
          <input type="checkbox" checked={showLine} onChange={e => setShowLine(e.target.checked)} className="w-4 h-4" /> แสดง LINE ในหน้าค้นหาก๊วน
        </label>
        {error && <p className="text-sm font-bold text-red-500">{error}</p>}
        <div className="flex gap-3 pt-2">
          <button type="button" disabled={busy} onClick={() => save(true)} className={authGhost}>ข้ามไปก่อน</button>
          <button disabled={busy} className={authPrimary}>{busy ? 'กำลังบันทึก...' : 'บันทึก'}</button>
        </div>
      </form>
    </div>
  );
}
