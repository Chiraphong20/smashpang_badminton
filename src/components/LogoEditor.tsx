import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { apiJson } from '../lib/api';
import { toWorkingImage } from '../lib/image';
import { AvatarCropper } from './AvatarCropper';
import { GroupLogo } from './GroupLogo';
import { SettingsCard } from './SettingsUI';

/** ตั้งค่า → ข้อมูลก๊วน: เพิ่ม เปลี่ยน หรือลบโลโก้ก๊วน (เจ้าของก๊วนเท่านั้น) */
export function LogoEditor({ groupName, logoUrl, onChange }: { groupName: string; logoUrl: string; onChange: (url: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const pick = async (f?: File) => {
    if (!f) return;
    setMsg(null);
    try { setSrc(await toWorkingImage(f)); }
    catch { setMsg({ ok: false, text: 'เปิดรูปนี้ไม่ได้ ลองใช้ไฟล์ JPG หรือ PNG' }); }
  };
  const save = async (logo: string) => {
    setSrc(''); setBusy(true); setMsg(null);
    try {
      const res = await apiJson('/logo', { logo }, 'PUT');
      if (!res.ok) throw new Error();
      onChange((await res.json()).logoUrl);
      setMsg({ ok: true, text: logo ? 'บันทึกโลโก้แล้ว' : 'ลบโลโก้แล้ว' });
    } catch { setMsg({ ok: false, text: 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง' }); }
    setBusy(false);
  };

  return (
    <SettingsCard title="โลโก้ก๊วน" desc="แสดงบนประกาศหาสมาชิก หน้าคิว หน้าลงชื่อ และเมนูของก๊วน">
      <div className="flex items-center gap-4">
        <GroupLogo name={groupName} url={logoUrl} className="w-20 h-20 rounded-2xl text-3xl bg-primary/10 text-primary ring-1 ring-on-surface/10" />
        <div className="flex flex-wrap gap-2">
          <button onClick={() => input.current?.click()} disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-primary text-white font-black text-sm disabled:opacity-40">
            <ImagePlus size={16} /> {busy ? 'กำลังบันทึก...' : logoUrl ? 'เปลี่ยนรูป' : 'เลือกรูป'}
          </button>
          {logoUrl && (
            <button onClick={() => confirm('ลบโลโก้ก๊วน?') && save('')} disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-red-50 text-red-600 font-black text-sm disabled:opacity-40">
              <Trash2 size={16} /> ลบ
            </button>
          )}
        </div>
        <input ref={input} type="file" accept="image/*" className="hidden" aria-label="เลือกรูปโลโก้ก๊วน"
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; pick(f); }} />
      </div>
      {msg && <p role="status" className={`text-xs font-bold ${msg.ok ? 'text-emerald-600' : 'text-red-600'}`}>{msg.text}</p>}
      {src && <AvatarCropper src={src} size={320} title="จัดโลโก้ให้พอดีกรอบ" onDone={save} onCancel={() => setSrc('')} />}
    </SettingsCard>
  );
}
