import React, { useEffect, useState, useCallback } from 'react';
import { SwitchRow } from './SettingsUI';
import { format } from 'date-fns';
import { userApi, getUserToken, setUserToken, clearUserToken, enterGroupAsOwner, groupUrl } from '../lib/api';
import { ACTIVITY, ActivityBadge, ActivityLevel, GroupActivity, GroupActivityModal, activityLevel, ago } from './GroupActivity';
import { SocialScheduler } from './SocialScheduler';

interface AUser { id: string; email: string | null; username: string | null; displayName: string; role: string; status: string; groupCount: number; createdAt: number; planId: string | null; planExpiresAt: number | null; sessionsThisMonth: number }
interface APlan { id: string; name: string; price: string; isDefault: boolean; maxPlayers: number | null; maxSessionsMonth: number | null; maxGroups: number | null; modes: string[]; features: { listing: boolean; queueScreen: boolean; signup: boolean; promptPay: boolean; history: boolean; products: boolean; unpaid: boolean; hallOfFame: boolean; themes: boolean }; userCount: number }
const MODE_OPTS: [string, string][] = [['perGame', 'นับเกม'], ['buffet', 'บุฟเฟต์'], ['split', 'หารเท่า'], ['fun', 'สุ่มเพื่อน']];
const FEATURE_OPTS: [keyof APlan['features'], string][] = [['listing', 'ประกาศหาสมาชิก (หน้าหาก๊วน)'], ['queueScreen', 'หน้าคิวสาธารณะ / QR'], ['signup', 'ลงชื่อล่วงหน้า (ลิงก์ลงชื่อ)'], ['promptPay', 'พร้อมเพย์ QR เก็บเงิน'], ['history', 'ประวัติและสถิติ/รายงาน'], ['products', 'สินค้า (ขนม/เครื่องดื่ม)'], ['unpaid', 'ค้างชำระ (ดูคนที่ยังไม่ได้ชำระเงิน)'], ['hallOfFame', 'Hall of Fame (หอเกียรติยศ)'], ['themes', 'ธีมสี + ปุ่มลัด Ctrl+K']];
const limitText = (n: number | null) => (n == null ? 'ไม่จำกัด' : String(n));
interface AGroup { activity: GroupActivity; id: string; name: string; status: string; createdAt: number; ownerName: string | null; ownerEmail: string | null; featureOverrides: Partial<Record<keyof APlan['features'], boolean>> }
interface Overview { users: number; pendingUsers: number; suspendedUsers: number; groups: number; suspendedGroups: number }

const STATUS_LABEL: Record<string, string> = { active: 'ใช้งาน', pending: 'รอยืนยัน', suspended: 'ระงับ' };
const STATUS_COLOR: Record<string, string> = { active: 'bg-emerald-100 text-emerald-700', pending: 'bg-amber-100 text-amber-700', suspended: 'bg-red-100 text-red-600' };

export function AdminPanel() {
  const [tab, setTab] = useState<'groups' | 'users' | 'plans' | 'social'>('groups');
  const [plans, setPlans] = useState<APlan[]>([]);
  const [editing, setEditing] = useState<APlan | 'new' | null>(null);
  const [featGroup, setFeatGroup] = useState<AGroup | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [users, setUsers] = useState<AUser[]>([]);
  const [groups, setGroups] = useState<AGroup[]>([]);
  const [level, setLevel] = useState<ActivityLevel | 'all'>('all');
  const [actGroup, setActGroup] = useState<AGroup | null>(null);
  const [denied, setDenied] = useState(false);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const [o, u, g, p] = await Promise.all([
      userApi<Overview>('/admin/overview'), userApi<AUser[]>('/admin/users'), userApi<AGroup[]>('/admin/groups'), userApi<APlan[]>('/admin/plans'),
    ]);
    if (p.ok) setPlans(p.data);
    if (!o.ok) { setDenied(true); return; }
    setOverview(o.data);
    if (u.ok) setUsers(u.data);
    if (g.ok) setGroups(g.data);
  }, []);

  useEffect(() => { if (getUserToken()) load(); else setDenied(true); }, [load]);

  // สถานะออนไลน์ต้องสด: รีเฟรชรายชื่อก๊วนทุก 1 นาทีระหว่างเปิดแท็บก๊วนอยู่
  useEffect(() => {
    if (tab !== 'groups' || denied) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') userApi<AGroup[]>('/admin/groups').then(g => { if (g.ok) setGroups(g.data); }).catch(() => {});
    }, 60_000);
    return () => clearInterval(t);
  }, [tab, denied]);

  const levelOf = new Map<string, ActivityLevel>(groups.map(g => [g.id, activityLevel(g.activity)]));
  const shownGroups = groups.filter(g => level === 'all' || levelOf.get(g.id) === level)
    .sort((a, b) => (b.activity.lastUsedAt || 0) - (a.activity.lastUsedAt || 0));

  const act = async (path: string, method: string, body?: unknown, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    const r = await userApi(path, method, body);
    setMsg(r.ok ? 'บันทึกแล้ว' : 'ไม่สำเร็จ: ' + ((r.data as any)?.error || r.status));
    setTimeout(() => setMsg(''), 2500);
    load();
  };

  if (denied) {
    return <AdminLogin hadToken={!!getUserToken()} onLoggedIn={() => { setDenied(false); load(); }} />;
  }

  const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold bg-background hover:bg-on-surface/10';
  const badge = (s: string) => <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${STATUS_COLOR[s] || ''}`}>{STATUS_LABEL[s] || s}</span>;

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-headline font-black text-2xl">จัดการระบบ SmashPang</h1>
            <p className="text-xs text-on-surface/40 font-bold">แอดมินระบบ</p>
          </div>
          <div className="flex items-center gap-3">
            {msg && <span className="text-xs font-bold text-primary">{msg}</span>}
            <a href={window.location.pathname} className={btn}>← กลับ</a>
          </div>
        </div>

        {overview && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {([
              ['เจ้าของก๊วนทั้งหมด', overview.users], ['รอยืนยัน', overview.pendingUsers],
              ['ก๊วนทั้งหมด', overview.groups], ['ก๊วน/บัญชีที่ระงับ', overview.suspendedGroups + overview.suspendedUsers],
            ] as [string, number][]).map(([l, v]) => (
              <div key={l} className="bg-white rounded-3xl p-5 shadow-sm border border-on-surface/5">
                <p className="text-xs font-bold text-on-surface/40">{l}</p>
                <p className="font-headline font-black text-3xl">{v}</p>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {([
            ['groups', 'ก๊วน'],
            ['users', 'ผู้ใช้'],
            ['plans', 'แพ็กเกจ'],
            ['social', 'Social Auto-Poster'],
          ] as const).map(([t, label]) => (
            <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 rounded-xl font-bold text-sm ${tab === t ? 'bg-primary text-white' : 'bg-white text-on-surface/60'}`}>
              {label}
            </button>
          ))}
        </div>

        {tab === 'social' ? (
          <SocialScheduler />
        ) : tab === 'plans' ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-on-surface/50 font-semibold">กำหนดขีดจำกัดของแต่ละแพ็กเกจ แล้วไปเลือกแพ็กเกจให้ผู้ใช้ที่แท็บ "ผู้ใช้"</p>
              <button className="px-4 py-2 rounded-xl bg-primary text-white font-bold text-sm shrink-0" onClick={() => setEditing('new')}>+ เพิ่มแพ็กเกจ</button>
            </div>
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
              {plans.map(pl => (
                <div key={pl.id} className="bg-white rounded-3xl p-5 shadow-sm border border-on-surface/5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-headline font-black text-xl">{pl.name}</p>
                      <p className="text-xs font-bold text-on-surface/45">{pl.price || '—'} · ใช้อยู่ {pl.userCount} คน</p>
                    </div>
                    {pl.isDefault && <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-700">ค่าเริ่มต้น</span>}
                  </div>
                  <ul className="text-sm space-y-1 font-semibold text-on-surface/70">
                    <li>ผู้เล่น/ครั้ง: <b>{limitText(pl.maxPlayers)}</b></li>
                    <li>จัดก๊วน/เดือน: <b>{limitText(pl.maxSessionsMonth)}</b></li>
                    <li>จำนวนก๊วน: <b>{limitText(pl.maxGroups)}</b></li>
                    <li>โหมด: <b>{pl.modes.map(m => MODE_OPTS.find(o => o[0] === m)?.[1]).join(', ')}</b></li>
                    <li>ฟีเจอร์: <b>{FEATURE_OPTS.filter(([k]) => pl.features[k]).map(o => o[1].split(' ')[0]).join(', ') || '—'}</b></li>
                  </ul>
                  <div className="flex gap-1.5">
                    <button className={btn} onClick={() => setEditing(pl)}>แก้ไข</button>
                    {!pl.isDefault && <button className={btn} onClick={() => act('/admin/plans', 'POST', { ...pl, isDefault: true })}>ตั้งเป็นค่าเริ่มต้น</button>}
                    {!pl.isDefault && <button className={`${btn} text-red-600`} onClick={() => act(`/admin/plans/${pl.id}`, 'DELETE', undefined, `ลบแพ็กเกจ "${pl.name}"? ผู้ใช้ที่ใช้อยู่จะกลับไปใช้แพ็กเกจค่าเริ่มต้น`)}>ลบ</button>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
        <>
        {tab === 'groups' && (
          <div className="flex flex-wrap gap-2">
            {(['all', 'online', 'active', 'quiet', 'idle', 'never'] as const).map(k => {
              const n = k === 'all' ? groups.length : groups.filter(g => levelOf.get(g.id) === k).length;
              return (
                <button key={k} onClick={() => setLevel(k)} title={k === 'all' ? undefined : ACTIVITY[k].hint} aria-pressed={level === k}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border ${level === k ? 'bg-primary text-white border-primary' : 'bg-white border-on-surface/5 text-on-surface/70'}`}>
                  {k !== 'all' && <span className={`w-2 h-2 rounded-full ${ACTIVITY[k].dot}`} />}
                  {k === 'all' ? 'ทั้งหมด' : ACTIVITY[k].label} {n}
                </button>
              );
            })}
          </div>
        )}
        <div className="bg-white rounded-3xl shadow-sm border border-on-surface/5 overflow-x-auto">
          {tab === 'groups' ? (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-on-surface/40 border-b border-on-surface/5">
                <th className="p-3">ก๊วน</th><th className="p-3">การใช้งาน</th><th className="p-3">30 วันล่าสุด</th><th className="p-3">เจ้าของ</th><th className="p-3 whitespace-nowrap">สถานะบัญชี</th><th className="p-3">สร้างเมื่อ</th><th className="p-3">จัดการ</th>
              </tr></thead>
              <tbody>
                {shownGroups.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-on-surface/50">{groups.length === 0 ? 'ยังไม่มีก๊วน' : 'ไม่มีก๊วนในกลุ่มนี้'}</td></tr>}
                {shownGroups.map(g => (
                  <tr key={g.id} className="border-b border-on-surface/5 last:border-0 align-top">
                    <td className="p-3"><p className="font-bold">{g.name}</p><p className="text-xs text-on-surface/40">{g.id}</p></td>
                    <td className="p-3 whitespace-nowrap space-y-1"><ActivityBadge level={levelOf.get(g.id)!} /><p className="text-xs text-on-surface/50">{g.activity.lastUsedAt ? `ใช้ล่าสุด ${ago(g.activity.lastUsedAt)}` : '—'}</p></td>
                    <td className="p-3 whitespace-nowrap"><p className="font-bold">จัด {g.activity.sessions30d} ครั้ง</p><p className="text-xs text-on-surface/50">{g.activity.games30d} เกม · สมาชิก {g.activity.memberCount} คน</p></td>
                    <td className="p-3"><p>{g.ownerName || '— ไม่มีเจ้าของ —'}</p><p className="text-xs text-on-surface/40">{g.ownerEmail}</p></td>
                    <td className="p-3">{badge(g.status)}</td>
                    <td className="p-3 text-xs">{format(g.createdAt, 'dd/MM/yyyy')}</td>
                    <td className="p-3 min-w-[17rem]"><div className="flex flex-wrap gap-1.5">
                      <button className={btn} onClick={async () => { if (await enterGroupAsOwner(g.id)) location.href = groupUrl(g.id); }}>เข้าก๊วน</button>
                      <button className={btn} onClick={() => setActGroup(g)}>ความเคลื่อนไหว</button>
                      <button className={btn} onClick={() => setFeatGroup(g)}>ฟังก์ชัน{Object.keys(g.featureOverrides || {}).length ? ` (${Object.keys(g.featureOverrides).length})` : ''}</button>
                      <button className={btn} onClick={() => { const n = prompt('ชื่อก๊วนใหม่', g.name); if (n && n.trim()) act(`/admin/groups/${g.id}`, 'PATCH', { name: n.trim() }); }}>เปลี่ยนชื่อ</button>
                      <button className={btn} onClick={() => act(`/admin/groups/${g.id}`, 'PATCH', { status: g.status === 'active' ? 'suspended' : 'active' })}>{g.status === 'active' ? 'ระงับ' : 'ปลดระงับ'}</button>
                      <button className={`${btn} text-red-600`} onClick={() => act(`/admin/groups/${g.id}`, 'DELETE', undefined, `ลบก๊วน "${g.name}" และข้อมูลทั้งหมดถาวร? ย้อนกลับไม่ได้`)}>ลบ</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-on-surface/40 border-b border-on-surface/5">
                <th className="p-3">ชื่อ</th><th className="p-3">ช่องทาง</th><th className="p-3">บทบาท</th><th className="p-3">สถานะ</th><th className="p-3">ก๊วน</th><th className="p-3 min-w-[16rem]">แพ็กเกจ / หมดอายุ</th><th className="p-3">สมัครเมื่อ</th><th className="p-3">จัดการ</th>
              </tr></thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id} className="border-b border-on-surface/5 last:border-0">
                    <td className="p-3 font-bold">{u.username || u.displayName}</td>
                    <td className="p-3 text-xs">{u.email || ''}</td>
                    <td className="p-3 text-xs">{u.role === 'admin' ? 'แอดมิน' : 'เจ้าของก๊วน'}</td>
                    <td className="p-3">{badge(u.status)}</td>
                    <td className="p-3">{u.groupCount}</td>
                    <td className="p-3">
                      {u.role === 'admin' ? <span className="text-xs font-bold text-on-surface/40">แอดมิน — ไม่จำกัด</span> : (
                        <div className="space-y-1.5">
                          <div className="flex gap-1.5">
                            <select className="px-2 py-1.5 rounded-lg bg-background text-xs font-bold" value={u.planId || ''}
                              onChange={e => act(`/admin/users/${u.id}/plan`, 'PATCH', { planId: e.target.value || null, expiresAt: u.planExpiresAt })}>
                              <option value="">(ค่าเริ่มต้น{plans.find(p => p.isDefault) ? ': ' + plans.find(p => p.isDefault)!.name : ''})</option>
                              {plans.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                            </select>
                            <input type="date" className="px-2 py-1.5 rounded-lg bg-background text-xs font-bold" title="วันหมดอายุ (ว่าง = ไม่หมดอายุ)"
                              value={u.planExpiresAt ? format(u.planExpiresAt, 'yyyy-MM-dd') : ''}
                              onChange={e => act(`/admin/users/${u.id}/plan`, 'PATCH', { planId: u.planId, expiresAt: e.target.value ? new Date(e.target.value + 'T23:59:59').getTime() : null })} />
                          </div>
                          <p className="text-[11px] font-semibold text-on-surface/45">เดือนนี้จัดไปแล้ว {u.sessionsThisMonth} ครั้ง{u.planExpiresAt && u.planExpiresAt < Date.now() ? ' · หมดอายุแล้ว' : ''}</p>
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-xs">{format(u.createdAt, 'dd/MM/yyyy')}</td>
                    <td className="p-3"><div className="flex flex-wrap gap-1.5">
                      {u.status === 'pending' && <button className={btn} onClick={() => act(`/admin/users/${u.id}`, 'PATCH', { status: 'active' }, `ยืนยันบัญชี ${u.displayName} ด้วยมือ?`)}>ยืนยันให้</button>}
                      {u.status === 'active' && <button className={btn} onClick={() => act(`/admin/users/${u.id}`, 'PATCH', { status: 'suspended' })}>ระงับ</button>}
                      {u.status === 'suspended' && <button className={btn} onClick={() => act(`/admin/users/${u.id}`, 'PATCH', { status: 'active' })}>ปลดระงับ</button>}
                      <button className={`${btn} text-red-600`} onClick={() => act(`/admin/users/${u.id}`, 'DELETE', undefined, `ลบบัญชี ${u.displayName}? (ก๊วนของเขาจะไม่ถูกลบ)`)}>ลบ</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        </>
        )}
      </div>

      {actGroup && <GroupActivityModal group={actGroup} onClose={() => setActGroup(null)} />}
      {featGroup && <GroupFeaturesModal group={featGroup} onClose={() => setFeatGroup(null)} onSave={async (ov) => { await act(`/admin/groups/${featGroup.id}`, 'PATCH', { featureOverrides: ov }); setFeatGroup(null); }} />}
      {editing && <PlanEditor plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSave={async (body) => { await act('/admin/plans', 'POST', body); setEditing(null); }} />}
    </div>
  );
}

// เปิด/ปิดฟังก์ชันรายก๊วน: "ตามแพ็กเกจ" = ไม่ทับ · "เปิด"/"ปิด" = ทับแพ็กเกจของเจ้าของ
function GroupFeaturesModal({ group, onClose, onSave }: { group: AGroup; onClose: () => void; onSave: (ov: Record<string, boolean>) => void }) {
  const [ov, setOv] = useState<Record<string, boolean | undefined>>({ ...group.featureOverrides });
  const set = (k: string, v: string) => setOv(prev => { const n = { ...prev }; if (v === 'on') n[k] = true; else if (v === 'off') n[k] = false; else delete n[k]; return n; });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/50" onClick={onClose}>
      <div className="bg-white rounded-3xl p-6 w-full max-w-md space-y-4" onClick={e => e.stopPropagation()}>
        <div>
          <h3 className="font-headline font-black text-lg">ฟังก์ชันของก๊วน “{group.name}”</h3>
          <p className="text-xs font-semibold text-on-surface/50">เลือก “ตามแพ็กเกจ” เพื่อใช้ตามแพ็กเกจของเจ้าของ หรือกำหนดเปิด/ปิดเฉพาะก๊วนนี้</p>
        </div>
        <div className="space-y-2">
          {FEATURE_OPTS.map(([k, label]) => (
            <div key={k} className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold">{label}</span>
              <select value={ov[k] === true ? 'on' : ov[k] === false ? 'off' : ''} onChange={e => set(k, e.target.value)}
                className={`px-2 py-1.5 rounded-lg text-xs font-bold ${ov[k] === true ? 'bg-emerald-100 text-emerald-700' : ov[k] === false ? 'bg-red-100 text-red-600' : 'bg-background'}`}>
                <option value="">ตามแพ็กเกจ</option><option value="on">เปิด</option><option value="off">ปิด</option>
              </select>
            </div>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <button className="px-4 py-2 rounded-xl text-sm font-bold bg-background" onClick={onClose}>ยกเลิก</button>
          <button className="px-4 py-2 rounded-xl text-sm font-bold bg-primary text-white" onClick={() => onSave(Object.fromEntries(Object.entries(ov).filter(([, v]) => typeof v === 'boolean')) as Record<string, boolean>)}>บันทึก</button>
        </div>
      </div>
    </div>
  );
}

function PlanEditor({ plan, onClose, onSave }: { plan: APlan | null; onClose: () => void; onSave: (body: unknown) => void }) {
  const [name, setName] = useState(plan?.name ?? '');
  const [price, setPrice] = useState(plan?.price ?? '');
  const [maxPlayers, setMaxPlayers] = useState(plan?.maxPlayers == null ? '' : String(plan.maxPlayers));
  const [maxSessions, setMaxSessions] = useState(plan?.maxSessionsMonth == null ? '' : String(plan.maxSessionsMonth));
  const [maxGroups, setMaxGroups] = useState(plan?.maxGroups == null ? '' : String(plan.maxGroups));
  const [modes, setModes] = useState<string[]>(plan?.modes ?? MODE_OPTS.map(o => o[0]));
  const [features, setFeatures] = useState(plan?.features ?? { listing: true, queueScreen: true, signup: true, promptPay: true, history: true, products: true, unpaid: true, hallOfFame: true, themes: true });
  const field = 'w-full px-3 py-2.5 bg-background rounded-xl font-bold text-sm focus:outline-none focus:ring-2 focus:ring-primary/30';
  const toggleMode = (m: string) => setModes(v => (v.includes(m) ? v.filter(x => x !== m) : [...v, m]));
  const save = () => {
    if (!name.trim()) return alert('ใส่ชื่อแพ็กเกจ');
    if (modes.length === 0) return alert('เลือกอย่างน้อย 1 โหมด');
    onSave({ id: plan?.id, name: name.trim(), price, maxPlayers, maxSessionsMonth: maxSessions, maxGroups, modes, features, isDefault: plan?.isDefault });
  };
  return (
    <div className="fixed inset-0 z-[400] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-3xl w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4" onClick={e => e.stopPropagation()}>
        <h3 className="font-headline font-black text-xl">{plan ? 'แก้ไขแพ็กเกจ' : 'เพิ่มแพ็กเกจ'}</h3>
        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2 space-y-1"><span className="text-xs font-bold text-on-surface/50">ชื่อแพ็กเกจ</span><input className={field} value={name} onChange={e => setName(e.target.value)} maxLength={60} /></label>
          <label className="col-span-2 space-y-1"><span className="text-xs font-bold text-on-surface/50">ราคา (ข้อความ เช่น 199 บาท/เดือน)</span><input className={field} value={price} onChange={e => setPrice(e.target.value)} maxLength={60} /></label>
          <label className="space-y-1"><span className="text-xs font-bold text-on-surface/50">ผู้เล่น/ครั้ง (ว่าง = ไม่จำกัด)</span><input className={field} inputMode="numeric" value={maxPlayers} onChange={e => setMaxPlayers(e.target.value.replace(/\D/g, ''))} /></label>
          <label className="space-y-1"><span className="text-xs font-bold text-on-surface/50">จัดก๊วน/เดือน (ว่าง = ไม่จำกัด)</span><input className={field} inputMode="numeric" value={maxSessions} onChange={e => setMaxSessions(e.target.value.replace(/\D/g, ''))} /></label>
          <label className="space-y-1"><span className="text-xs font-bold text-on-surface/50">จำนวนก๊วน (ว่าง = ไม่จำกัด)</span><input className={field} inputMode="numeric" value={maxGroups} onChange={e => setMaxGroups(e.target.value.replace(/\D/g, ''))} /></label>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold text-on-surface/50">โหมดที่ใช้ได้</p>
          <div className="flex flex-wrap gap-2">
            {MODE_OPTS.map(([k, l]) => (
              <button key={k} type="button" onClick={() => toggleMode(k)} className={`px-3 py-2 rounded-xl text-sm font-bold border-2 ${modes.includes(k) ? 'bg-primary text-white border-primary' : 'border-on-surface/10 text-on-surface/50'}`}>{l}</button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-bold text-on-surface/50">ฟีเจอร์ที่เปิดให้</p>
          {FEATURE_OPTS.map(([k, l]) => (
            <SwitchRow key={k} title={l} checked={features[k]} onChange={v => setFeatures(f => ({ ...f, [k]: v }))} />
          ))}
        </div>
        <div className="flex gap-3 pt-1">
          <button className="flex-1 py-3 rounded-xl bg-background font-black text-sm text-on-surface/60" onClick={onClose}>ยกเลิก</button>
          <button className="flex-[2] py-3 rounded-xl bg-primary text-white font-black text-sm" onClick={save}>บันทึก</button>
        </div>
      </div>
    </div>
  );
}


// ฟอร์มล็อกอินของหน้าแอดมิน — ใช้บัญชีที่เป็นแอดมินระบบเท่านั้น
function AdminLogin({ hadToken, onLoggedIn }: { hadToken: boolean; onLoggedIn: () => void }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(hadToken ? 'บัญชีที่ล็อกอินอยู่ไม่ใช่แอดมินระบบ — เข้าสู่ระบบด้วยบัญชีแอดมิน' : '');
  const field = 'w-full px-4 py-3 bg-white rounded-xl font-bold border border-on-surface/10 focus:outline-none focus:ring-2 focus:ring-primary/30';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const r = await userApi<{ token: string; error?: string }>('/auth/login', 'POST', { identifier: identifier.trim(), password });
    if (!r.ok) { setBusy(false); setError('Username/อีเมล หรือรหัสผ่านไม่ถูกต้อง'); return; }
    setUserToken(r.data.token);
    const check = await userApi('/admin/overview');
    setBusy(false);
    if (!check.ok) { clearUserToken(); setError('บัญชีนี้ไม่ใช่แอดมินระบบ'); return; }
    onLoggedIn();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <form onSubmit={submit} className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-sm border border-on-surface/5 space-y-4">
        <div>
          <h1 className="font-headline font-black text-2xl">แอดมินระบบ</h1>
          <p className="text-xs font-bold text-on-surface/45">เข้าสู่ระบบด้วยบัญชีแอดมิน</p>
        </div>
        <input autoFocus className={field} placeholder="Username หรืออีเมล" value={identifier} onChange={e => setIdentifier(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="username" />
        <input className={field} type="password" placeholder="รหัสผ่าน" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
        {error && <p className="text-sm font-bold text-red-500">{error}</p>}
        <button disabled={busy || !identifier.trim() || !password} className="w-full py-3.5 rounded-xl bg-primary text-white font-black disabled:opacity-50">{busy ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}</button>
        <a href={window.location.pathname} className="block text-center text-xs font-bold text-on-surface/40 hover:text-on-surface/70">← กลับหน้าแรก</a>
      </form>
    </div>
  );
}
