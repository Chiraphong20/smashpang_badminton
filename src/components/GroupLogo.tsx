import React, { useEffect, useState } from 'react';
import { cn } from '../lib/utils';

/** โลโก้ก๊วน — ไม่มีรูป (หรือโหลดไม่ได้) จะแสดง fallback หรือพยัญชนะตัวแรกของชื่อก๊วน (ข้ามสระหน้า เช่น เตีย → ต) · className กำหนดขนาด มุม และสีพื้นของตัวอักษร */
export function GroupLogo({ name, url, className, fallback }: { name: string; url?: string; className?: string; fallback?: React.ReactNode }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [url]);
  if (url && !broken) {
    return <img src={url} alt={`โลโก้ ${name}`} onError={() => setBroken(true)} className={cn(className, 'shrink-0 object-cover bg-white')} />;
  }
  if (fallback !== undefined) return <>{fallback}</>;
  return <div aria-hidden className={cn('shrink-0 flex items-center justify-center font-black', className)}>{(Array.from(name.trim().replace(/^[เแโใไ]/, ''))[0] ?? '').toUpperCase()}</div>;
}
