import React from 'react';
import { Ico } from './Ico';
import { Trash2 } from 'lucide-react';
import { CONTACT, hasContact } from '../lib/contact';

export type LegalKind = 'privacy' | 'terms' | 'data-deletion';
export const LEGAL_KEYS: LegalKind[] = ['privacy', 'terms', 'data-deletion'];

const Contact = () => hasContact() ? (
  <ul className="list-disc ml-6 space-y-1">
    {CONTACT.line && <li>LINE: {CONTACT.line}</li>}
    {CONTACT.email && <li>อีเมล: {CONTACT.email}</li>}
    {CONTACT.phone && <li>โทร: {CONTACT.phone}</li>}
    {CONTACT.facebook && <li>Facebook: <a href={CONTACT.facebook}>{CONTACT.facebook}</a></li>}
    {CONTACT.instagram && <li>Instagram: <a href={CONTACT.instagram}>{CONTACT.instagram}</a></li>}
    {CONTACT.tiktok && <li>TikTok: <a href={CONTACT.tiktok}>{CONTACT.tiktok}</a></li>}
  </ul>
) : <p>ผ่านช่องทางในส่วน "ติดต่อสอบถาม" ของหน้าแรก smashpang.duckdns.org</p>;

const PAGES: Record<LegalKind, { title: string; body: React.ReactNode }> = {
  privacy: {
    title: 'นโยบายความเป็นส่วนตัว',
    body: (
      <>
        <h2>ข้อมูลที่เราเก็บ</h2>
        <ul>
          <li>ข้อมูลบัญชี: Username, รหัสผ่าน (เก็บเป็นค่าเข้ารหัส ไม่สามารถอ่านกลับได้), อีเมลและเบอร์โทร (ถ้าคุณกรอก)</li>
          <li>เมื่อเข้าสู่ระบบด้วย LINE หรือ Facebook: เราได้รับเฉพาะรหัสผู้ใช้และชื่อที่แสดงของคุณ (public profile) ไม่ได้รับรหัสผ่านของบริการเหล่านั้น</li>
          <li>ข้อมูลที่ผู้จัดก๊วนกรอกในระบบ เช่น รายชื่อสมาชิก ผลการเล่น และยอดเงินของก๊วน</li>
          <li>ข้อมูลติดต่อผู้จัด (ชื่อ เบอร์โทร LINE ID) แสดงต่อสาธารณะเฉพาะเมื่อคุณเลือกให้แสดงในหน้าค้นหาก๊วน</li>
        </ul>
        <h2>วัตถุประสงค์</h2>
        <p>ใช้เพื่อให้บริการระบบจัดก๊วนแบดมินตัน การยืนยันตัวตน และการติดต่อระหว่างผู้จัดกับผู้เล่นเท่านั้น เราไม่ขายข้อมูลของคุณให้บุคคลที่สาม</p>
        <h2>การเก็บรักษาและการลบ</h2>
        <p>ข้อมูลเก็บบนเซิร์ฟเวอร์ของเรา คุณสามารถลบก๊วนได้ด้วยตนเองในระบบ และขอลบบัญชีทั้งหมดได้ตามหน้า <a href="?data-deletion">การลบข้อมูลผู้ใช้</a></p>
        <h2>ติดต่อเรา</h2>
        <Contact />
      </>
    ),
  },
  terms: {
    title: 'เงื่อนไขการใช้บริการ',
    body: (
      <>
        <p>SmashPang เป็นเครื่องมือช่วยจัดก๊วนแบดมินตัน ให้บริการตามสภาพ ผู้ใช้ต้องใช้งานอย่างสุจริต ไม่ละเมิดสิทธิ์ผู้อื่น และรับผิดชอบข้อมูลที่ตนกรอกในระบบ</p>
        <p>ผู้ให้บริการขอสงวนสิทธิ์ระงับบัญชีที่ใช้งานในทางที่ผิด และอาจปรับปรุงบริการหรือเงื่อนไขนี้ได้โดยแจ้งผ่านหน้าเว็บไซต์</p>
        <h2>ติดต่อเรา</h2>
        <Contact />
      </>
    ),
  },
  'data-deletion': {
    title: 'การลบข้อมูลผู้ใช้',
    body: (
      <>
        <p>คุณขอลบข้อมูลของคุณออกจาก SmashPang ได้ดังนี้</p>
        <ol>
          <li>เข้าสู่ระบบที่ <a href="?account">smashpang.duckdns.org/?account</a> แล้วกดปุ่มถังขยะ <Ico i={Trash2} /> ข้างก๊วนของคุณ เพื่อลบก๊วนและข้อมูลทั้งหมดในก๊วนถาวร</li>
          <li>หากต้องการลบบัญชีทั้งหมด (รวมถึงบัญชีที่เชื่อมกับ LINE / Facebook) ให้ติดต่อเราพร้อมแจ้ง Username ที่ใช้ ผ่านช่องทางด้านล่าง เราจะลบภายใน 30 วัน</li>
        </ol>
        <Contact />
        <p>การลบการเชื่อมต่อฝั่ง Facebook ทำได้ที่ Facebook Settings &gt; Apps and Websites &gt; ลบแอป SmashPang Login</p>
      </>
    ),
  },
};

export function LegalPage({ kind }: { kind: LegalKind }) {
  const p = PAGES[kind];
  return (
    <div className="min-h-screen bg-white text-gray-800">
      <div className="max-w-2xl mx-auto px-6 py-10 space-y-4 leading-relaxed [&_h2]:font-black [&_h2]:text-lg [&_h2]:mt-6 [&_ul]:list-disc [&_ul]:ml-6 [&_ul]:space-y-1 [&_ol]:list-decimal [&_ol]:ml-6 [&_ol]:space-y-1 [&_a]:text-blue-600 [&_a]:underline">
        <a href="/" className="text-sm font-bold text-gray-500 no-underline">← หน้าแรก</a>
        <h1 className="font-black text-3xl">{p.title}</h1>
        {p.body}
        <p className="text-xs text-gray-400 pt-6">SmashPang · smashpang.duckdns.org</p>
      </div>
    </div>
  );
}
