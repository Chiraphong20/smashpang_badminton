import React, { useState } from 'react';
import { BarChart3, Building2, LogOut, Megaphone, QrCode, Shapes, Trash2, UserRound, Wallet, type LucideIcon } from 'lucide-react';
import { cn } from '../lib/utils';
import { ModeIcon } from './Ico';
import { Field, SettingRow, SettingsCard, SwitchRow, settingsInput } from './SettingsUI';
import { RankSettings } from './RankSettings';
import type { RankConfig } from '../lib/ranks';
import { ListingEditor } from './ListingEditor';
import { LogoEditor } from './LogoEditor';
import { HelpersManager } from './HelpersManager';
import { SignupManager } from './SignupManager';
import { ShareLink } from './ShareLink';
import { PromptPayQR } from './PromptPayQR';
import { parsePromptPayId } from '../lib/promptpay';
import type { PlanInfo } from '../lib/api';
import { Member, Rank, SessionMode, ModeConfig, MODE_LABELS, MODE_THEME } from '../types';

const MODE_INFO: Record<SessionMode, string> = {
  perGame: 'ค่าคอร์ดครั้งเดียว + ค่าลูกคิดตามเกมที่ตี',
  buffet: 'ราคาเดียว ตีกี่เกมก็ได้ — ดูจำนวนเกมของแต่ละคนเพื่อเฉลี่ยให้เท่ากัน',
  split: 'รวมค่าสนาม + ค่าลูก แล้วหารเท่าตามจำนวนคนที่ได้ตี (กดเรียกเก็บในแท็บสถิติ)',
  fun: 'ตีเฮฮา ไม่คิดเงิน บันทึกแพ้/ชนะ/เสมอ ดูอันดับ',
};

interface Props {
  courtFeePerPerson: number;
  setCourtFeePerPerson: (val: number) => void;
  shuttlePrice: number;
  setShuttlePrice: (val: number) => void;
  onSeedMockHistory: () => void;
  onResetDay: () => void;
  /** คืน false ถ้าลบไม่สำเร็จ */
  onFactoryReset: () => Promise<boolean>;
  rankMemory: Record<string, Rank>;
  rankConfig: RankConfig;
  onChangeRankConfig: (c: RankConfig) => void;
  members: Member[];
  onMoveRank: (ids: string[], rank: Rank) => void;
  onLogout: () => void;
  onSwitchGroup: () => void;
  plan?: PlanInfo | null;
  /** ผู้ช่วย: ซ่อนส่วนที่เป็นของเจ้าของก๊วน (แพ็กเกจ พร้อมเพย์ ประกาศ ล้างข้อมูล) */
  isHelper?: boolean;
  groupName?: string;
  logoUrl?: string;
  onChangeLogo?: (url: string) => void;
  onRename?: (name: string, slot: null) => Promise<boolean>;
  onImportSignups?: (names: string[]) => void;
  promptPay?: { id: string; name: string };
  onChangePromptPay?: (v: { id: string; name: string }) => void;
  queueUrl: string;
  sessionMode: SessionMode;
  setSessionMode: (m: SessionMode) => void;
  modeConfig: ModeConfig;
  setModeConfig: React.Dispatch<React.SetStateAction<ModeConfig>>;
}

export function SettingsTab({
  courtFeePerPerson, setCourtFeePerPerson,
  shuttlePrice, setShuttlePrice,
  onSeedMockHistory, onResetDay, onFactoryReset,
  rankMemory, rankConfig, onChangeRankConfig, members, onMoveRank, onLogout, onSwitchGroup, plan, isHelper, groupName = '', logoUrl = '', onChangeLogo, onRename, onImportSignups, promptPay, onChangePromptPay, queueUrl,
  sessionMode, setSessionMode, modeConfig, setModeConfig
}: Props) {
  const [nameDraft, setNameDraft] = useState(groupName);
  // หมวดตั้งค่า (จำหมวดล่าสุดในเครื่องนี้)
  type Cat = 'general' | 'mode' | 'ranks' | 'money' | 'queue' | 'listing' | 'account';
  const allCats: { id: Cat; icon: LucideIcon; label: string; desc: string; ownerOnly?: boolean }[] = [
    { id: 'general', icon: Building2, label: 'ข้อมูลก๊วน', desc: 'ชื่อ โลโก้ แพ็กเกจ และผู้ช่วย', ownerOnly: true },
    { id: 'mode', icon: Shapes, label: 'โหมดการเล่น', desc: 'รูปแบบการจัดก๊วน และการบันทึกผลแพ้ชนะ' },
    { id: 'ranks', icon: BarChart3, label: 'ระดับมือ', desc: 'เลือกระดับที่ก๊วนใช้ และตั้งชื่อเองได้', ownerOnly: true },
    { id: 'money', icon: Wallet, label: 'ราคาและรับเงิน', desc: isHelper ? 'ค่าสนามและค่าลูก' : 'ค่าสนาม ค่าลูก และพร้อมเพย์' },
    { id: 'queue', icon: QrCode, label: 'ลงชื่อและคิว', desc: 'ลิงก์ลงชื่อล่วงหน้า และหน้าดูคิวสดของผู้เล่น' },
    { id: 'listing', icon: Megaphone, label: 'หาสมาชิก', desc: 'ประกาศก๊วนบนหน้า "หาก๊วน"', ownerOnly: true },
    { id: 'account', icon: UserRound, label: isHelper ? 'บัญชี' : 'บัญชีและข้อมูล', desc: isHelper ? 'เปลี่ยนก๊วนและออกจากระบบ' : 'เปลี่ยนก๊วน ออกจากระบบ และล้างข้อมูล' },
  ];
  const cats = allCats.filter(c => !c.ownerOnly || !isHelper);
  const [cat, setCat] = useState<Cat | null>(() => {
    try { return localStorage.getItem('sp_settings_cat') as Cat | null; } catch { return null; }
  });
  const cur = cats.find(c => c.id === cat) ?? cats[0];
  const curCat = cur.id;
  const pickCat = (c: Cat) => { setCat(c); try { localStorage.setItem('sp_settings_cat', c); } catch { /* ignore */ } };
  const num = (v: string) => Math.max(0, Number(v) || 0);
  const promptPayOk = !!promptPay?.id && !!parsePromptPayId(promptPay.id);
  const [nameMsg, setNameMsg] = useState('');
  // ลบข้อมูลทั้งหมด: ต้องพิมพ์ชื่อก๊วนยืนยันก่อน
  const [wipeOpen, setWipeOpen] = useState(false);
  const [wipeText, setWipeText] = useState('');
  const [wiping, setWiping] = useState(false);
  const [wipeErr, setWipeErr] = useState('');
  const wipeOk = !!groupName.trim() && wipeText.trim() === groupName.trim();
  const wipe = async () => {
    if (!wipeOk || wiping) return;
    setWiping(true); setWipeErr('');
    if (!(await onFactoryReset())) { setWiping(false); setWipeErr('ลบไม่สำเร็จ ข้อมูลยังอยู่ครบ ลองใหม่อีกครั้ง'); }
  };
  const saveName = async () => {
    const n = nameDraft.trim();
    if (!n || !onRename || n === groupName) return;
    setNameMsg((await onRename(n, null)) ? 'บันทึกชื่อแล้ว' : 'บันทึกไม่สำเร็จ');
    setTimeout(() => setNameMsg(''), 2000);
  };
  const lightBtn = 'shrink-0 px-4 py-2.5 rounded-xl text-sm font-black whitespace-nowrap transition-colors';
  return (
    <div className="max-w-5xl mx-auto pb-20 space-y-5">
      <h2 className="font-headline font-black text-2xl text-on-surface">ตั้งค่า</h2>

      <div className="grid lg:grid-cols-[14rem_minmax(0,1fr)] gap-5 lg:gap-8 items-start">
        {/* หมวด: ตารางบนมือถือ (เห็นครบทุกหมวด) · เมนูด้านซ้ายบนจอกว้าง */}
        <nav aria-label="หมวดตั้งค่า"
          className="min-w-0 grid grid-cols-3 gap-2 lg:sticky lg:top-4 lg:grid-cols-1 lg:gap-1">
          {cats.map(c => {
            const on = curCat === c.id;
            return (
              <button key={c.id} onClick={() => pickCat(c.id)} aria-current={on ? 'page' : undefined}
                className={cn('flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-1.5 lg:gap-2.5 px-2 lg:px-4 py-3 rounded-xl text-xs lg:text-sm font-bold text-center lg:text-left transition-colors',
                  on ? 'bg-primary text-white' : 'bg-white lg:bg-transparent text-on-surface/70 hover:bg-primary/10 hover:text-primary')}>
                <c.icon size={18} className="shrink-0" /> {c.label}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-5">
          <div>
            <h3 className="font-headline font-black text-xl text-on-surface">{cur.label}</h3>
            <p className="text-sm font-medium text-on-surface/55">{cur.desc}</p>
          </div>

          {/* ข้อมูลก๊วน */}
          {curCat === 'general' && (
            <>
              {onRename && (
                <SettingsCard title="ชื่อก๊วน" desc="แสดงบนหน้าคิว บิล และประกาศหาสมาชิก">
                  <div className="flex gap-2">
                    <input value={nameDraft} maxLength={100} aria-label="ชื่อก๊วน" onChange={e => setNameDraft(e.target.value)} onKeyDown={e => e.key === 'Enter' && saveName()}
                      className={cn(settingsInput, 'flex-1 min-w-0')} />
                    <button onClick={saveName} disabled={!nameDraft.trim() || nameDraft.trim() === groupName} className="px-5 py-3 rounded-xl bg-primary text-white font-black text-sm disabled:opacity-40">บันทึก</button>
                  </div>
                  {nameMsg && <p className="text-xs font-bold text-emerald-600">{nameMsg}</p>}
                </SettingsCard>
              )}

              {onChangeLogo && <LogoEditor groupName={groupName} logoUrl={logoUrl} onChange={onChangeLogo} />}

              {plan && (
                <SettingsCard title={`แพ็กเกจ ${plan.plan.name}`} desc={plan.plan.price || undefined}
                  action={plan.expiresAt ? (
                    <span className={cn('shrink-0 text-xs font-black px-2.5 py-1 rounded-full', plan.expired ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700')}>
                      {plan.expired ? 'หมดอายุแล้ว' : 'หมดอายุ ' + new Date(plan.expiresAt).toLocaleDateString('th-TH')}
                    </span>
                  ) : undefined}>
                  <dl className="divide-y divide-on-surface/5">
                    {([
                      ['ผู้เล่นต่อครั้ง', plan.plan.maxPlayers == null ? 'ไม่จำกัด' : `สูงสุด ${plan.plan.maxPlayers} คน`],
                      ['จัดก๊วนเดือนนี้', plan.plan.maxSessionsMonth == null ? `${plan.usage.sessionsThisMonth} ครั้ง` : `${plan.usage.sessionsThisMonth} จาก ${plan.plan.maxSessionsMonth} ครั้ง`],
                      ['โหมดที่ใช้ได้', `${plan.plan.modes.length} จาก 4 โหมด`],
                      ['จำนวนก๊วน', plan.plan.maxGroups == null ? `${plan.usage.groups} ก๊วน` : `${plan.usage.groups} จาก ${plan.plan.maxGroups} ก๊วน`],
                    ] as [string, string][]).map(([l, v]) => (
                      <div key={l} className="flex justify-between gap-4 py-2.5 first:pt-0 last:pb-0 text-sm">
                        <dt className="font-medium text-on-surface/60">{l}</dt>
                        <dd className="font-black text-on-surface">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </SettingsCard>
              )}

              <HelpersManager />
            </>
          )}

          {/* โหมดการเล่น */}
          {curCat === 'mode' && (
            <>
              <SettingsCard title="รูปแบบการจัดก๊วน" desc="ควรเลือกก่อนเริ่มเกมแรกของวัน ถ้าเปลี่ยนระหว่างวัน ยอดที่คิดไปแล้วจะไม่ถูกคำนวณใหม่">
                <div className="grid sm:grid-cols-2 gap-3">
                  {(Object.keys(MODE_LABELS) as SessionMode[]).map(m => {
                    const on = sessionMode === m;
                    const locked = !!plan && !plan.plan.modes.includes(m);
                    return (
                      <button key={m} onClick={() => setSessionMode(m)} disabled={locked} aria-pressed={on}
                        style={on ? { backgroundColor: MODE_THEME[m].soft, borderColor: MODE_THEME[m].color } : undefined}
                        className="flex items-start gap-3 p-4 rounded-xl text-left border-2 border-on-surface/10 hover:border-on-surface/25 transition-colors disabled:opacity-45 disabled:cursor-not-allowed">
                        <span className="text-xl leading-none mt-0.5" style={{ color: MODE_THEME[m].color }}><ModeIcon mode={m} /></span>
                        <span className="min-w-0">
                          <span className="block font-black text-sm" style={{ color: MODE_THEME[m].color }}>{MODE_LABELS[m]}</span>
                          <span className="block text-xs font-medium text-on-surface/60 mt-0.5 leading-relaxed">{locked ? 'แพ็กเกจของคุณยังไม่รองรับโหมดนี้' : MODE_INFO[m]}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
                {sessionMode === 'buffet' && (
                  <Field label="ราคาบุฟเฟต์ต่อคน (บาท)" className="sm:max-w-xs">
                    <input type="number" inputMode="decimal" min={0} value={modeConfig.buffetPrice} className={settingsInput}
                      onChange={e => setModeConfig(c => ({ ...c, buffetPrice: num(e.target.value) }))} />
                  </Field>
                )}
                {sessionMode === 'split' && (
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Field label="ค่าเช่าสนามรวม (บาท)">
                      <input type="number" inputMode="decimal" min={0} value={modeConfig.splitCourtTotal} className={settingsInput}
                        onChange={e => setModeConfig(c => ({ ...c, splitCourtTotal: num(e.target.value) }))} />
                    </Field>
                    <Field label="ค่าลูกรวม (บาท)">
                      <input type="number" inputMode="decimal" min={0} value={modeConfig.splitShuttleTotal} className={settingsInput}
                        onChange={e => setModeConfig(c => ({ ...c, splitShuttleTotal: num(e.target.value) }))} />
                    </Field>
                  </div>
                )}
              </SettingsCard>

              {sessionMode !== 'fun' && (
                <SettingsCard title="ผลการแข่งขัน">
                  <SwitchRow title="ถามผลทุกครั้งที่จบเกม" desc="เลือกทีมที่ชนะหรือเสมอ เพื่อเก็บสถิติแพ้ชนะของแต่ละคน"
                    checked={modeConfig.trackScore} onChange={v => setModeConfig(c => ({ ...c, trackScore: v }))} />
                </SettingsCard>
              )}
            </>
          )}

          {/* ระดับมือ */}
          {curCat === 'ranks' && <RankSettings config={rankConfig} onChange={onChangeRankConfig} members={members} onMove={onMoveRank} />}

          {/* ราคาและรับเงิน */}
          {curCat === 'money' && (
            <>
              <SettingsCard title="ราคาค่าบริการ">
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="ค่าสนามต่อคน (บาท)">
                    <input type="number" inputMode="decimal" value={courtFeePerPerson} onChange={e => setCourtFeePerPerson(Number(e.target.value))} className={settingsInput} />
                  </Field>
                  <Field label="ราคาลูกแบดต่อลูก (บาท)">
                    <input type="number" inputMode="decimal" value={shuttlePrice} onChange={e => setShuttlePrice(Number(e.target.value))} className={settingsInput} />
                  </Field>
                </div>
              </SettingsCard>

              {onChangePromptPay && !isHelper && (
                <SettingsCard title="พร้อมเพย์รับเงิน" desc="หน้าเก็บเงินจะแสดง QR ที่ล็อกยอดให้ผู้เล่นสแกนจ่ายได้เลย QR สร้างในเครื่องนี้ ไม่ส่งเลขของคุณให้บริการภายนอก">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <Field label="เบอร์มือถือ / เลขบัตรประชาชน / เลขผู้เสียภาษี">
                      <input value={promptPay?.id || ''} inputMode="numeric" maxLength={20} placeholder="เช่น 081-234-5678" className={settingsInput}
                        onChange={e => onChangePromptPay({ id: e.target.value.replace(/[^\d-]/g, ''), name: promptPay?.name || '' })} />
                    </Field>
                    <Field label="ชื่อบัญชีใต้ QR (ไม่บังคับ)">
                      <input value={promptPay?.name || ''} maxLength={40} placeholder="เช่น ก๊วนแบดวันอังคาร" className={settingsInput}
                        onChange={e => onChangePromptPay({ id: promptPay?.id || '', name: e.target.value })} />
                    </Field>
                  </div>
                  {promptPay?.id && !promptPayOk && <p className="text-xs font-bold text-red-500">เลขไม่ถูกต้อง ใช้เบอร์มือถือ 10 หลัก (ขึ้นต้น 06/08/09) หรือเลข 13 หลัก</p>}
                  {promptPay?.id && promptPayOk && (
                    <div className="flex flex-wrap items-center gap-4">
                      <PromptPayQR id={promptPay.id} name={promptPay.name} size={150} />
                      <p className="text-xs font-medium text-on-surface/55 max-w-xs leading-relaxed">ตัวอย่าง QR (ยังไม่ล็อกยอด) ลองสแกนด้วยแอปธนาคารเพื่อตรวจว่าชื่อบัญชีตรงกับของคุณ</p>
                    </div>
                  )}
                  {promptPay?.id && <button onClick={() => onChangePromptPay({ id: '', name: '' })} className="text-xs font-bold text-on-surface/50 hover:text-red-500">ล้างข้อมูลพร้อมเพย์</button>}
                </SettingsCard>
              )}
            </>
          )}

          {/* ลงชื่อและคิว */}
          {curCat === 'queue' && (
            <>
              {onImportSignups && <SignupManager maxPlayers={plan?.plan.maxPlayers} onImport={onImportSignups} />}
              <SettingsCard title="หน้าคิวสำหรับผู้เล่น" desc="ผู้เล่นสแกนดูทุกสนาม คิวถัดไป และค้นหาชื่อตัวเองได้โดยไม่ต้องล็อกอิน หน้านี้อัปเดตเองทุก 20 วินาที">
                <ShareLink url={queueUrl} title={groupName || 'คิวแบดมินตัน'} caption="สแกนดูคิวและสนาม" filename="queue-qrcode.png" size={150} />
              </SettingsCard>
            </>
          )}

          {/* หาสมาชิก */}
          {curCat === 'listing' && <ListingEditor />}

          {/* บัญชีและข้อมูล */}
          {curCat === 'account' && (
            <>
              <SettingsCard title="บัญชีของคุณ">
                <SettingRow title="เปลี่ยนก๊วน" desc="กลับไปหน้ารายการก๊วนของคุณ">
                  <button onClick={onSwitchGroup} className={cn(lightBtn, 'bg-background text-on-surface/75 hover:bg-on-surface/10')}>เปลี่ยนก๊วน</button>
                </SettingRow>
                <SettingRow title="ออกจากระบบ" desc="ควรออกทุกครั้งเมื่อใช้เครื่องร่วมกับคนอื่น">
                  <button onClick={onLogout} className={cn(lightBtn, 'bg-background text-on-surface/75 hover:bg-on-surface/10 flex items-center gap-2')}><LogOut size={16} /> ออกจากระบบ</button>
                </SettingRow>
              </SettingsCard>

              {!isHelper && (
                <SettingsCard title="ข้อมูลในก๊วน">
                  <SettingRow title="สร้างข้อมูลตัวอย่าง" desc="เติมประวัติจำลองไว้ลองใช้งาน ไม่ควรใช้กับก๊วนจริง">
                    <button onClick={onSeedMockHistory} className={cn(lightBtn, 'bg-background text-on-surface/75 hover:bg-on-surface/10')}>สร้าง</button>
                  </SettingRow>
                  <SettingRow title="เริ่มวันใหม่" desc="ล้างกระดานของวันนี้เพื่อเริ่มจัดรอบใหม่">
                    <button onClick={onResetDay} className={cn(lightBtn, 'bg-red-50 text-red-600 hover:bg-red-100')}>เริ่มวันใหม่</button>
                  </SettingRow>
                  <div className="pt-5 border-t border-on-surface/10">
                    <SettingRow title={<span className="text-red-600">ลบข้อมูลทั้งหมด</span>} desc="ลบสมาชิก ประวัติ การเงิน สินค้า ราคา และพร้อมเพย์อย่างถาวร กู้คืนไม่ได้ บัญชี ชื่อก๊วน แพ็กเกจ ผู้ช่วย และประกาศยังอยู่">
                      <button onClick={() => { setWipeOpen(v => !v); setWipeText(''); setWipeErr(''); }} className={cn(lightBtn, 'bg-red-600 text-white hover:bg-red-700 flex items-center gap-2')}><Trash2 size={16} /> ลบทั้งหมด</button>
                    </SettingRow>
                    {wipeOpen && (
                      <div className="mt-4 rounded-xl bg-red-50 p-4 space-y-3">
                        <Field label={`พิมพ์ชื่อก๊วน "${groupName}" เพื่อยืนยัน`}>
                          <input value={wipeText} onChange={e => setWipeText(e.target.value)} autoFocus className={cn(settingsInput, 'bg-white')} />
                        </Field>
                        {wipeErr && <p className="text-xs font-bold text-red-600">{wipeErr}</p>}
                        <div className="flex gap-2">
                          <button onClick={() => setWipeOpen(false)} disabled={wiping} className={cn(lightBtn, 'bg-white text-on-surface/75')}>ยกเลิก</button>
                          <button onClick={wipe} disabled={!wipeOk || wiping} className={cn(lightBtn, 'bg-red-600 text-white disabled:opacity-40')}>{wiping ? 'กำลังลบ...' : 'ลบถาวร'}</button>
                        </div>
                      </div>
                    )}
                  </div>
                </SettingsCard>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
