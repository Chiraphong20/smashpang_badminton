import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Ico, ModeIcon } from './components/Ico';
import { Users, LayoutDashboard, Trophy, Banknote, UserPlus, Search, ShoppingCart, History, FileText, ChevronLeft, ChevronRight, Menu, Settings, BarChart3, LogOut, Clock as ClockIcon, Award, Palette, Command as CommandIcon, Headset, X, ListStart, TriangleAlert } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { Member, Court, Rank, RANK_COLORS, Snack, PaymentRecord, GameRecord, SessionRecord, CourtQueueSlot, QueuePlayer, SessionMode, ModeConfig, DEFAULT_MODE_CONFIG, PlayerProfile } from './types';
import { DEFAULT_RANK_CONFIG, RankConfig, applyRankConfig, normalizeRankConfig, rankLabel, rankWeight } from './lib/ranks';
import { format } from 'date-fns';
import confetti from 'canvas-confetti';

import { GroupEntry } from './components/GroupEntry';
import { GroupGate } from './components/GroupGate';
import { FindGroups } from './components/FindGroups';
import { LegalPage, LEGAL_KEYS } from './components/LegalPage';
import { ContactModal } from './components/ContactModal';
import { UnpaidModal } from './components/UnpaidModal';
import { HallOfFame } from './components/HallOfFame';
import { CommandPalette, Command } from './components/CommandPalette';
import { ThemePicker } from './components/ThemePicker';
import { THEMES, getTheme, applyTheme, setTheme } from './lib/themes';
import { computeUnpaid, bakeSettled, applySettled, dayPayments, sumPayments } from './lib/unpaid';
import { contactLink } from './lib/contact';
import { Landing } from './components/Landing';
import { GroupLogo } from './components/GroupLogo';
import { apiFetch, apiJson, getUserToken, userApi, Me, getGroupId, getToken, clearToken, clearUserToken, isQueueMode, isSignupMode, fetchGroupInfo, rememberGroup, groupUrl, formatSlot, ListingSlot, fetchPlan, PlanInfo, getGroupRole, consumeLoginHash } from './lib/api';

// กลับมาจากการเข้าสู่ระบบด้วย LINE/Facebook — เก็บ token ก่อนเรนเดอร์หน้าแรก
consumeLoginHash();
import { DashboardTab } from './components/DashboardTab';
import { CourtsTab } from './components/CourtsTab';
import { MembersTab } from './components/MembersTab';
import { SettingsTab } from './components/SettingsTab';
import { StatsTab } from './components/StatsTab';
import { AdminPanel } from './components/AdminPanel';
import { GroupNameSetup, ModePicker, QuotaBlock, SetupData } from './components/SetupOverlay';
import { AddMemberModal } from './components/AddMemberModal';
import { AddCourtModal } from './components/AddCourtModal';
import { ManageProductsModal } from './components/ManageProductsModal';
import { ImportMembersModal } from './components/ImportMembersModal';
import { GettingStarted } from './components/GettingStarted';
import { LogsTab } from './components/LogsTab';
import { PhotoViewer } from './components/Avatar';
import { InstallApp } from './components/InstallApp';
import { QueueView } from './components/QueueView';
import { SignupPage } from './components/SignupPage';
import { MODE_THEME, MODE_LABELS, AutoMatchOpts, DEFAULT_AUTO_OPTS } from './types';
import { chooseAutoPlayers } from './lib/autoMatch';
import { mergeMembersState } from './lib/mergeMembers';
import { useModalHotkeys } from './hooks/useModalHotkeys';

type Tab = 'dashboard' | 'members' | 'courts' | 'settings' | 'logs' | 'stats';

const TAB_SHORTCUTS: Partial<Record<Tab, string>> = { dashboard: 'F1', courts: 'F2', logs: 'F3', members: 'F4' };
const SHORTCUT_TABS: Record<string, Tab> = { F1: 'dashboard', F2: 'courts', F3: 'logs', F4: 'members' };

const mkMember = (id: string, name: string, rank: Rank, gamesPlayed: number, offset: number): Member => ({
  id, name, rank, gamesPlayed,
  checkInTime: Date.now() - offset,
  status: 'waiting',
  balance: 0, courtBalance: 0, shuttleBalance: 0, shuttleCount: 0, snackBalance: 0,
  snackHistory: [],
  paidCourtFee: false,
  totalCourt: 0, totalShuttle: 0, totalSnack: 0,
});

const INITIAL_MEMBERS: Member[] = [];

const INITIAL_COURTS: Court[] = [
  { id: 'c1', name: 'คอร์ด 1', players: [null, null, null, null], status: 'empty', shuttlecocks: 1 },
  { id: 'c2', name: 'คอร์ด 2', players: [null, null, null, null], status: 'empty', shuttlecocks: 1 },
  { id: 'c3', name: 'คอร์ด 3', players: [null, null, null, null], status: 'empty', shuttlecocks: 1 },
  { id: 'c4', name: 'คอร์ด 4', players: [null, null, null, null], status: 'empty', shuttlecocks: 1 },
  { id: 'c5', name: 'คอร์ด 5', players: [null, null, null, null], status: 'empty', shuttlecocks: 1 },
];

// ตัวเลือกหน้า: ยังไม่เลือกก๊วน → หน้าเลือก/สร้างก๊วน · ?queue → จอคิว · ยังไม่ login → เข้าสู่ระบบด้วยบัญชี · อื่นๆ → แอปของก๊วน
export default function App() {
  const gid = getGroupId();
  const [groupName, setGroupName] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<ListingSlot[]>([]);
  const [logoUrl, setLogoUrl] = useState('');
  const [groupMissing, setGroupMissing] = useState(false);
  const [authed, setAuthed] = useState(() => !!getToken(gid));

  useEffect(() => {
    if (!gid || isQueueMode() || isSignupMode()) return;
    fetchGroupInfo(gid).then(info => {
      if (!info) { setGroupMissing(true); return; }
      if (info.suspended) { setGroupMissing(true); return; }
      setGroupName(info.name);
      setLogoUrl(info.logoUrl ?? '');
      setSchedule(info.schedule ?? []);
      rememberGroup({ id: info.id, name: info.name });
    });
  }, [gid]);

  const legal = LEGAL_KEYS.find(k => new URLSearchParams(window.location.search).has(k));
  if (legal) return <LegalPage kind={legal} />;
  if (new URLSearchParams(window.location.search).has('admin')) return <AdminPanel />;
  if (new URLSearchParams(window.location.search).has('find')) return <FindGroups />;
  if (!gid && !groupMissing && !['join', 'account', 'verify'].some(k => new URLSearchParams(window.location.search).has(k))) return <Landing />;
  if (!gid || groupMissing) return <GroupGate notFoundId={groupMissing ? gid : undefined} />;
  if (isQueueMode()) return <QueueView />;
  if (isSignupMode()) return <SignupPage />;
  if (!groupName) return <div className="min-h-screen bg-on-surface" />;
  if (!authed) return <GroupEntry gid={gid} groupName={groupName} schedule={schedule} onEntered={() => setAuthed(true)} />;
  const renameGroup = async (name: string, setup: SetupData | null) => {
    const res = await apiJson('/name', { name }, 'PUT');
    if (!res.ok) return false;
    setGroupName(name);
    rememberGroup({ id: gid, name });
    if (setup && (setup.slots.length > 0 || setup.venue)) {
      // เก็บวัน-เวลา/สถานที่ในข้อมูลประกาศ และเปิดแสดงบนหน้าหาก๊วนเมื่อเจ้าของเลือก — ถ้าบันทึกไม่ได้ ชื่อก๊วนก็ยังบันทึกแล้ว
      try {
        const cur = await (await apiFetch('/listing')).json();
        const { name: _n, updatedAt: _u, ...rest } = cur;
        const body = { ...rest, schedule: setup.slots, venue: setup.venue || rest.venue || '' };
        let put = await apiJson('/listing', { ...body, listed: setup.listed }, 'PUT');
        if (!put.ok && setup.listed) {
          // เปิดประกาศไม่ได้ (เช่นแพ็กเกจไม่รองรับ) → บันทึกข้อมูลไว้เฉยๆ ไม่แสดงสาธารณะ แล้วแจ้งเหตุผล
          const err = await put.json().catch(() => ({}));
          put = await apiJson('/listing', { ...body, listed: false }, 'PUT');
          alert(`บันทึกข้อมูลก๊วนแล้ว แต่ยังไม่แสดงบนหน้าหาก๊วน${err?.message ? `\n${err.message}` : ''}`);
        }
        if (put.ok) setSchedule(setup.slots);
      } catch { /* ignore */ }
    }
    return true;
  };
  return <GroupApp isHelper={getGroupRole(gid) === 'helper'} groupName={groupName} logoUrl={logoUrl} onChangeLogo={setLogoUrl} schedule={schedule} needsName={groupName === gid} onRename={renameGroup} />;
}

function GroupApp({ isHelper, groupName, logoUrl, onChangeLogo, schedule, needsName, onRename }: { isHelper: boolean; groupName: string; logoUrl: string; onChangeLogo: (url: string) => void; schedule: ListingSlot[]; needsName: boolean; onRename: (name: string, setup: SetupData | null) => Promise<boolean> }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [courts, setCourts] = useState<Court[]>([]);
  const [snacks, setSnacks] = useState<Snack[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<PaymentRecord[]>([]);
  const [gameHistory, setGameHistory] = useState<GameRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [focusCourtId, setFocusCourtId] = useState<string | null>(null);
  const [courtFeePerPerson, setCourtFeePerPerson] = useState(40);
  const [shuttlePrice, setShuttlePrice] = useState(25);
  // null = วันนี้ยังไม่ได้เลือกรูปแบบก๊วน (จะขึ้นหน้าเลือกโหมด) · เริ่มวันใหม่แล้วกลับเป็น null
  const [sessionMode, setSessionMode] = useState<SessionMode | null>(null);
  const activeMode: SessionMode = sessionMode ?? 'perGame';

  // ── แพ็กเกจ: ขีดจำกัดของบัญชีเจ้าของก๊วน (ผู้เล่นต่อครั้ง · ครั้งต่อเดือน · โหมด) ──
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [quotaDismissed, setQuotaDismissed] = useState(false);
  const planAlertRef = useRef<{ msg: string; at: number }>({ msg: '', at: 0 });
  useEffect(() => { fetchPlan().then(setPlan); }, []);
  // ข้อมูลติดต่อผู้จัด — ถามครั้งเดียวหลังเข้าก๊วน (ข้ามหรือกรอกก็ได้) เฉพาะเจ้าของที่ล็อกอินด้วยบัญชี
  const [contactMe, setContactMe] = useState<Me | null>(null);
  useEffect(() => {
    if (!getUserToken()) return;
    userApi<Me>('/me').then(r => { if (r.ok && !r.data.contactDone) setContactMe(r.data); }).catch(() => {});
  }, []);
  const isTodayPlayer = (m: Member) => ['waiting', 'playing', 'paid'].includes(m.status) || m.gamesPlayed > 0;
  const quotaReached = !!plan && plan.plan.maxSessionsMonth != null && plan.usage.sessionsThisMonth >= plan.plan.maxSessionsMonth;
  const quotaMessage = plan ? `แพ็กเกจ "${plan.plan.name}" จัดก๊วนได้ ${plan.plan.maxSessionsMonth} ครั้งต่อเดือน และเดือนนี้ครบโควตาแล้ว` : '';
  // เพิ่มผู้เล่นวันนี้ได้อีก n คนไหม — ถ้าไม่ได้จะแจ้งเหตุผลให้ผู้ใช้
  const canAddToday = (n: number) => {
    if (!plan || n <= 0) return true;
    if (quotaReached && !sessionStartDate) { alert(quotaMessage + '\nอัปเกรดแพ็กเกจเพื่อจัดก๊วนเพิ่ม'); return false; }
    const max = plan.plan.maxPlayers;
    if (max == null) return true;
    const cur = members.filter(isTodayPlayer).length;
    if (cur + n > max) {
      alert(`แพ็กเกจ "${plan.plan.name}" รองรับผู้เล่นสูงสุด ${max} คนต่อครั้ง (ตอนนี้มี ${cur} คน)\nอัปเกรดแพ็กเกจเพื่อเพิ่มจำนวนผู้เล่น`);
      return false;
    }
    return true;
  };
  const [modeConfig, setModeConfig] = useState<ModeConfig>(DEFAULT_MODE_CONFIG);
  // ค่าลูกต่อลูก/คน ที่ใช้คิดเงินจริง — เฉพาะโหมดคิดตามเกมเท่านั้นที่คิดรายเกม
  const effShuttlePrice = activeMode === 'perGame' ? shuttlePrice : 0;
  // ค่าสนามที่เรียกเก็บตอนลงเล่นเกมแรกของแต่ละคน
  const entryFee = activeMode === 'perGame' ? courtFeePerPerson : activeMode === 'buffet' ? modeConfig.buffetPrice : 0;
  const [minRankFilter, setMinRankFilter] = useState<Rank>('P+');
  const [maxRankFilter, setMaxRankFilter] = useState<Rank>('VIP1');
  const [sessionHistory, setSessionHistory] = useState<SessionRecord[]>([]);
  const [viewingSession, setViewingSession] = useState<SessionRecord | null>(null);
  const [rankMemory, setRankMemory] = useState<Record<string, Rank>>({});
  // โปรไฟล์ผู้เล่น (รูป/ชื่อเล่น/เบอร์/LINE/หมายเหตุ) คีย์ด้วย member.id — เก็บในข้อมูลก๊วนเดียวกับ state อื่น
  const [playerProfiles, setPlayerProfiles] = useState<Record<string, PlayerProfile>>({});
  // บัญชีพร้อมเพย์รับเงิน (ใช้สร้าง QR พร้อมยอดในหน้าเก็บเงิน)
  const [promptPay, setPromptPay] = useState<{ id: string; name: string }>({ id: '', name: '' });
  // ระดับมือที่ก๊วนตั้งเอง (เปิด/ปิด + ชื่อ) — ต้องตั้งก่อนวาดหน้าจอ เพื่อให้ทุกหน้าใช้ชุดเดียวกัน
  const [rankConfig, setRankConfig] = useState<RankConfig>(DEFAULT_RANK_CONFIG);
  applyRankConfig(rankConfig);
  // ค้างชำระ: รายการวันก่อนหน้าที่กด "ชำระแล้ว" (คีย์ sessionId:memberId) — ซ่อนออกจากรายการค้าง
  const [settledUnpaid, setSettledUnpaid] = useState<string[]>([]);
  const [showUnpaid, setShowUnpaid] = useState(false);
  const [showHof, setShowHof] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [showTheme, setShowTheme] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const saveProfile = (id: string, profile: PlayerProfile) => setPlayerProfiles(prev => {
    const next = { ...prev };
    if (Object.keys(profile).length === 0) delete next[id]; else next[id] = profile;
    return next;
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('sp_sidebar_collapsed') === '1'; } catch { return false; }
  });
  const toggleSidebar = () => setIsSidebarCollapsed(v => {
    try { localStorage.setItem('sp_sidebar_collapsed', v ? '0' : '1'); } catch { /* storage blocked */ }
    return !v;
  });
  // เก็บวันที่เริ่มต้นก๊วน (fix ปัญหาเลยเที่ยงคืน)
  const [sessionStartDate, setSessionStartDate] = useState<number | null>(null);

  // Modal states
  const [showAddMember, setShowAddMember] = useState(false);
  const [showAddCourt, setShowAddCourt] = useState(false);
  const [showManageProducts, setShowManageProducts] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importIsSession, setImportIsSession] = useState(false);
  const [importInitialText, setImportInitialText] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [lastAutoSave, setLastAutoSave] = useState<Date | null>(null);
  const [courtQueues, setCourtQueues] = useState<Record<string, CourtQueueSlot[]>>({});
  const [nextQueuePrompt, setNextQueuePrompt] = useState<{
    courtId: string; courtName: string; slot: CourtQueueSlot; emptyCourts: Court[];
  } | null>(null);

  // เปลี่ยนสีหลักของทั้งแอปตามโหมด (ดู :root[data-mode] ใน index.css)
  useEffect(() => {
    document.documentElement.dataset.mode = activeMode;
    return () => { delete document.documentElement.dataset.mode; };
  }, [activeMode]);

  // โหลดข้อมูลจากเซิร์ฟเวอร์เสร็จหรือยัง — ก่อนเสร็จห้ามบันทึก/เทียบเวอร์ชัน (เน็ตช้าเคยทำให้ขึ้นเตือน "มีการแก้จากอีกเครื่อง" ผิดๆ)
  const loadedRef = useRef(false);
  const [loadFailed, setLoadFailed] = useState(false);

  // Sync to API on startup
  useEffect(() => {
    (async () => {
      try {
        setIsSyncing(true);
        // เน็ตสะดุดตอนเปิดแอป: ลองใหม่ได้ 3 ครั้ง ถ้ายังไม่ได้ให้หยุดและแจ้ง (ห้ามใช้งานต่อด้วยข้อมูลว่าง)
        const fetchState = async (): Promise<any> => {
          for (let i = 0; i < 3; i++) {
            if (i > 0) await new Promise(r => setTimeout(r, 1500 * i));
            try { const res = await apiFetch('/state'); if (res.ok) return await res.json(); } catch { /* ลองใหม่ */ }
          }
          return null;
        };
        const [loadedState, masterRes] = await Promise.all([
          fetchState(),
          apiFetch('/master').catch(() => null)
        ]);
        if (!loadedState) { setLoadFailed(true); return; }
        if (typeof loadedState?._version === 'number') stateVersionRef.current = loadedState._version;

        let loadedMaster: any = null;
        if (masterRes && masterRes.ok) loadedMaster = await masterRes.json();

        // 1) Load basic states
        if (loadedState?.courts && loadedState.courts.length > 0) {
          setCourts(loadedState.courts);
        } else {
          setCourts(INITIAL_COURTS);
        }

        if (loadedState?.gameHistory) setGameHistory(loadedState.gameHistory);
        if (loadedState?.paymentHistory) setPaymentHistory(loadedState.paymentHistory);
        if (loadedState?.sessionHistory) setSessionHistory(loadedState.sessionHistory);
        if (loadedState?.courtFeePerPerson) setCourtFeePerPerson(loadedState.courtFeePerPerson);
        if (loadedState?.shuttlePrice) setShuttlePrice(loadedState.shuttlePrice);
        if (loadedState?.sessionMode) setSessionMode(loadedState.sessionMode);
        if (loadedState?.modeConfig) setModeConfig({ ...DEFAULT_MODE_CONFIG, ...loadedState.modeConfig });
        if (loadedState?.sessionStartDate) setSessionStartDate(loadedState.sessionStartDate);
        if (loadedState?.courtQueues) setCourtQueues(loadedState.courtQueues);
        if (loadedState?.snacks) {
          setSnacks(loadedState.snacks);
        }

        // 2) Load and Merge Master <-> State
        let activeMembers: Member[] = loadedState?.members || [...INITIAL_MEMBERS];
        let combinedRankMemory = loadedState?.rankMemory || {};

        if (loadedMaster?.rankMemory) {
          combinedRankMemory = { ...combinedRankMemory, ...loadedMaster.rankMemory };
        }

        if (loadedMaster?.members) {
          loadedMaster.members.forEach((masterMem: Member) => {
            combinedRankMemory[masterMem.name] = masterMem.rank;
            const existing = activeMembers.find(m => m.name.toLowerCase() === masterMem.name.toLowerCase());
            if (!existing) {
              activeMembers.push({ ...masterMem, status: 'resting' });
            }
          });
        }

        setMembers(activeMembers);
        setRankMemory(combinedRankMemory);
        if (loadedState?.playerProfiles) setPlayerProfiles(loadedState.playerProfiles);
        if (loadedState?.promptPay) setPromptPay({ id: '', name: '', ...loadedState.promptPay });
        setRankConfig(normalizeRankConfig(loadedState?.rankConfig));
        if (Array.isArray(loadedState?.settledUnpaid)) setSettledUnpaid(loadedState.settledUnpaid);
        loadedRef.current = true;

      } catch (err) {
        console.error('Failed to load initial data from DB:', err);
        setLoadFailed(true);
      } finally {
        setIsSyncing(false);
        // Add a slight artificial delay for the premium feel
        setTimeout(() => setIsInitialLoading(false), 1200);
      }
    })();
  }, []);

  // Keep a ref with latest state for the auto-save interval
  const autoSaveStateRef = useRef<object>({});
  useEffect(() => {
    autoSaveStateRef.current = {
      members, courts, gameHistory, paymentHistory, sessionHistory,
      rankMemory, courtFeePerPerson, shuttlePrice, snacks, sessionStartDate, courtQueues, sessionMode, modeConfig, playerProfiles, promptPay, settledUnpaid, rankConfig
    };
  }, [members, courts, gameHistory, paymentHistory, sessionHistory, rankMemory, courtFeePerPerson, shuttlePrice, snacks, sessionStartDate, courtQueues, sessionMode, modeConfig, playerProfiles, promptPay, settledUnpaid, rankConfig]);

  // เวอร์ชันล่าสุดของข้อมูลที่เครื่องนี้รู้จัก (จาก DB) — ใช้กันเครื่อง/แท็บเก่า
  // save ทับข้อมูลใหม่แบบเงียบๆ (root cause ของเคสข้อมูลวันที่ 15/08 หาย)
  const stateVersionRef = useRef<number>(0);

  // Save ขึ้น DB แบบรู้เวอร์ชัน: ถ้าเครื่องอื่น save ไปแล้วหลังจากที่เราโหลดข้อมูลล่าสุด
  // (เซิร์ฟเวอร์ตอบ 409) แปลว่าข้อมูลในเครื่องนี้เก่ากว่าความจริงแล้ว ห้าม save ทับ
  // ให้รีโหลดหน้าใหม่เพื่อดึงข้อมูลล่าสุดมาแทนทันที
  // บันทึกทีละครั้งตามลำดับ (กันสองคำสั่งบันทึกชนกันเอง จนเซิร์ฟเวอร์ตอบ 409 ทั้งที่ไม่มีใครอื่นแก้) และ
  // เมื่อพบว่าอีกเครื่องบันทึกไปก่อนจริงๆ จะ "ไม่รีเฟรชหน้าเอง" แต่แสดงแถบแจ้งให้ผู้ใช้เลือก
  // (รีเฟรชทันทีทำให้งานที่กำลังจัดคอร์ท/กรอกอยู่หาย)
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const inFlightRef = useRef(0);
  const staleRef = useRef(false);
  const [staleVersion, setStaleVersion] = useState<number | null>(null);
  const markStale = (serverVersion: number) => { staleRef.current = true; setStaleVersion(serverVersion); };
  const postState = (body: Record<string, unknown>): Promise<void> => {
    inFlightRef.current++;
    const run = saveChainRef.current.then(() => doPostState(body)).finally(() => { inFlightRef.current--; });
    saveChainRef.current = run.catch(() => {});
    return run;
  };
  const doPostState = async (body: Record<string, unknown>) => {
    if (!loadedRef.current || staleRef.current) return; // ข้อมูลเครื่องนี้เก่ากว่าเซิร์ฟเวอร์อยู่ — รอผู้ใช้เลือกก่อน ไม่บันทึกทับ
    try {
      const res = await apiJson('/state', { ...body, _version: stateVersionRef.current });
      if (res.status === 409) {
        const d = await res.clone().json().catch(() => ({}));
        console.warn('⚠️ มีการบันทึกข้อมูลจากเครื่อง/แท็บอื่นไปแล้ว — รอให้ผู้ใช้เลือกว่าจะโหลดใหม่หรือบันทึกทับ');
        markStale(typeof d.currentVersion === 'number' ? d.currentVersion : stateVersionRef.current + 1);
        return;
      }
      if (res.status === 403) {
        const d = await res.clone().json().catch(() => ({}));
        if (d.error === 'plan_limit') {
          // ไม่ให้เด้งซ้ำทุกครั้งที่ระบบ auto-save ลองใหม่
          const last = planAlertRef.current;
          if (last.msg !== d.message || Date.now() - last.at > 60_000) {
            planAlertRef.current = { msg: d.message, at: Date.now() };
            alert(`${d.message}\nข้อมูลล่าสุดยังไม่ถูกบันทึก — อัปเกรดแพ็กเกจ หรือลดรายการให้อยู่ในขีดจำกัด`);
          }
          fetchPlan().then(setPlan);
        }
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (typeof data.version === 'number') stateVersionRef.current = data.version;
        setLastAutoSave(new Date());
      }
    } catch (err) {
      console.warn('Failed to save state to DB:', err);
    }
  };

  // Auto-save every 2 minutes regardless of state changes
  useEffect(() => {
    const interval = setInterval(() => {
      postState(autoSaveStateRef.current as Record<string, unknown>);
    }, 2 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // เมื่อกลับมาเปิดแท็บ/โฟกัสหน้าต่างนี้อีกครั้ง (เช่น แท็บที่ค้างไว้หลายวัน)
  // เช็คก่อนว่าข้อมูลในเครื่องนี้ตามทันเซิร์ฟเวอร์หรือยัง ถ้าตามไม่ทันให้รีโหลด
  // ทันที ก่อนที่จะมีการ save ทับข้อมูลใหม่กว่าโดยไม่รู้ตัว
  useEffect(() => {
    const checkFreshness = async () => {
      try {
        const res = await apiFetch('/state');
        if (!res.ok) return;
        const data = await res.json();
        // กำลังบันทึกอยู่ (ตัวเลขเวอร์ชันยังไม่ทันอัปเดต) ห้ามนับว่าเป็นการแก้จากที่อื่น
        if (!loadedRef.current || inFlightRef.current > 0 || staleRef.current) return;
        if (typeof data._version === 'number' && data._version !== stateVersionRef.current) {
          console.warn('⚠️ ข้อมูลในเครื่องนี้เก่ากว่าเซิร์ฟเวอร์ (มีการอัปเดตจากที่อื่น)');
          markStale(data._version);
        }
      } catch {}
    };
    const onVisible = () => { if (document.visibilityState === 'visible') checkFreshness(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', checkFreshness);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', checkFreshness);
    };
  }, []);

  // บอกเซิร์ฟเวอร์ว่ามีคนเปิดแอปอยู่ (แอดมินระบบใช้ดูว่าก๊วนไหนยังใช้งาน) — ส่งเฉพาะตอนที่หน้าจอเปิดอยู่จริง
  useEffect(() => {
    const ping = () => { if (document.visibilityState === 'visible') apiFetch('/ping', { method: 'POST' }).catch(() => {}); };
    ping();
    const t = setInterval(ping, 60_000);
    document.addEventListener('visibilitychange', ping);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', ping); };
  }, []);

  // Debounced save EVERYTHING to Database
  useEffect(() => {
    const handler = setTimeout(() => {
      // Don't save empty states over initial real DB states before API finishes pulling
      // if (members.length === 0 && isSyncing) return;

      postState({
        members,
        courts,
        gameHistory,
        paymentHistory,
        sessionHistory,
        rankMemory,
        courtFeePerPerson,
        shuttlePrice,
        snacks,
        sessionStartDate,
        courtQueues,
        sessionMode,
        modeConfig,
        playerProfiles,
        promptPay,
        settledUnpaid,
        rankConfig
      });
    }, 2000);
    return () => clearTimeout(handler);
  }, [members, courts, gameHistory, paymentHistory, sessionHistory, courtFeePerPerson, shuttlePrice, rankMemory, snacks, sessionStartDate, courtQueues, sessionMode, modeConfig, playerProfiles, promptPay, settledUnpaid, rankConfig]);

  // Debounced save MASTER DATA (Permanent members & Settings) to MySQL
  useEffect(() => {
    const handler = setTimeout(async () => {
      if (!loadedRef.current || staleRef.current) return;
      try {
        await apiJson('/master', {
          members: members,
          settings: { courtFeePerPerson, shuttlePrice }
        });
      } catch (err) {
        console.warn('Failed to save master data to DB:', err);
      }
    }, 5000); // Save master data less frequently
    return () => clearTimeout(handler);
  }, [members, courtFeePerPerson, shuttlePrice]);

  // Keyboard shortcuts: F1 ภาพรวม, F2 คอร์ด, F3 บันทึก, F4 สมาชิก
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tab = SHORTCUT_TABS[e.key];
      if (tab) {
        e.preventDefault();
        setActiveTab(tab);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const resetDay = async () => {
    if (!confirm('คุณแน่ใจหรือไม่ว่าต้องการเริ่มวันใหม่? (ล้างประวัติการตีและรีเซ็ตคอร์ด)')) return;

    const archivedSession = saveSession();
    const newSessionHistory = archivedSession ? [archivedSession, ...sessionHistory] : sessionHistory;

    const resetMembers = members.map(m => ({
      ...m,
      gamesPlayed: 0,
      balance: 0,
      courtBalance: 0,
      shuttleBalance: 0,
      shuttleCount: 0,
      snackBalance: 0,
      snackHistory: [],
      paidCourtFee: false,
      status: 'resting' as const,
      checkInTime: Date.now(),
      totalCourt: 0,
      totalShuttle: 0,
      totalSnack: 0
    }));

    // Sync session to the DB (เก็บลง sessions/games/payments ให้ถาวร)
    setIsSyncing(true);
    try {
      await apiJson('/sync', {
        timestamp: Date.now(),
        members: members,
        games: gameHistory,
        payments: paymentHistory
      });
    } catch (err) {
      console.error('Failed to archive session to DB:', err);
    } finally {
      setIsSyncing(false);
    }

    setSessionStartDate(null);
    setGameHistory([]);
    setPaymentHistory([]);
    setCourts(INITIAL_COURTS);
    setMembers(resetMembers);
    setModeConfig(prev => ({ ...prev, splitApplied: undefined, splitCourtTotal: 0, splitShuttleTotal: 0 }));
    setSessionMode(null); // วันใหม่ เลือกรูปแบบก๊วนใหม่ได้

    // เซฟค่าที่รีเซ็ตแล้วขึ้น DB "ทันที" แบบ await ในนี้เลย ไม่รอ debounce 2 วิ
    // ของ effect ทั่วไป — เพราะถ้าผู้ใช้กด refresh เร็วกว่านั้น (เป็นเรื่องปกติมาก
    // หลังกดปุ่ม "จบวัน" แล้วรีเฟรชดูผลทันที) ตัว reset จะไม่ทันถูกบันทึกขึ้น DB เลย
    // ทำให้ข้อมูลเก่าค้างอยู่เหมือนไม่ได้กดจบวันไปเลย (บั๊กที่เจอจริง)
    await postState({
      members: resetMembers,
      courts: INITIAL_COURTS,
      gameHistory: [],
      paymentHistory: [],
      sessionHistory: newSessionHistory,
      rankMemory,
      courtFeePerPerson,
      shuttlePrice,
      snacks,
      sessionStartDate: null,
      courtQueues,
      sessionMode: null,
      modeConfig: { ...modeConfig, splitApplied: undefined, splitCourtTotal: 0, splitShuttleTotal: 0 }
    });
  };

  const clearBoard = () => {
    if (!confirm('ยืนยัน "ล้างกระดาน" หรือไม่? \n(ลบรายการทั้งหมดของวันนี้ทิ้งโดยไม่บันทึกประวัติ)')) return;
    // เงินที่รับจากยอดค้างเก่าถูกล้างไปด้วย → คืนรายการนั้นกลับเป็นค้างชำระ
    const undone = new Set(paymentHistory.flatMap(p => p.settles || []));
    if (undone.size > 0) setSettledUnpaid(prev => prev.filter(k => !undone.has(k)));
    setGameHistory([]);
    setPaymentHistory([]);
    setCourts(INITIAL_COURTS);
    setSessionStartDate(null);
    setMembers(prev => prev.map(m => ({
      ...m,
      gamesPlayed: 0,
      balance: 0,
      courtBalance: 0,
      shuttleBalance: 0,
      shuttleCount: 0,
      snackBalance: 0,
      snackHistory: [],
      paidCourtFee: false,
      status: 'resting',
      checkInTime: Date.now(),
      totalCourt: 0,
      totalShuttle: 0,
      totalSnack: 0
    })));
  };

  // result: 'A' | 'B' | 'draw' = ผลแพ้ชนะ (เก็บเป็น 1-0 / 0-1 / 0-0 เหมือนตอนจบเกม) · null = ไม่บันทึกผล
  const updateGame = (gameId: string, newPlayerIds: string[], newShuttles: number, result: 'A' | 'B' | 'draw' | null = null) => {
    const game = gameHistory.find(g => g.id === gameId);
    if (!game) return;

    const cur = game.scoreA === undefined || game.scoreB === undefined ? null : game.scoreA > game.scoreB ? 'A' : game.scoreB > game.scoreA ? 'B' : 'draw';
    // ผลไม่เปลี่ยน → คงคะแนนเดิมไว้ (เกมเก่าบางเกมมีคะแนนจริง)
    const score = result === cur ? { scoreA: game.scoreA, scoreB: game.scoreB } : result === 'A' ? { scoreA: 1, scoreB: 0 } : result === 'B' ? { scoreA: 0, scoreB: 1 } : result === 'draw' ? { scoreA: 0, scoreB: 0 } : { scoreA: undefined, scoreB: undefined };
    // แก้แค่ผลแพ้ชนะ (ผู้เล่น/ลูกไม่เปลี่ยน) → ไม่ต้องคิดเงินใหม่
    if (newShuttles === game.shuttlesUsed && newPlayerIds.join('|') === game.players.map(p => p.id).join('|')) {
      setGameHistory(prev => prev.map(g => g.id === gameId ? { ...g, ...score } : g));
      return;
    }

    const oldPlayerIds = game.players.map(p => p.id);
    const oldShuttles = game.shuttlesUsed;
    const oldShuttleCost = game.shuttleCostPerPerson;
    const oldCourtFee = game.courtFeePerPerson || 0;

    const newShuttleCost = newShuttles * effShuttlePrice;
    
    setMembers(prev => prev.map(m => {
      let updated = { ...m };
      
      // 1. Refund old players
      if (oldPlayerIds.includes(m.id)) {
        updated.balance -= (oldShuttleCost + oldCourtFee);
        updated.shuttleBalance -= oldShuttleCost;
        updated.courtBalance -= oldCourtFee;
        updated.shuttleCount = Math.max(0, updated.shuttleCount - oldShuttles);
        updated.gamesPlayed = Math.max(0, updated.gamesPlayed - 1);
        updated.totalCourt = Math.max(0, (updated.totalCourt || 0) - oldCourtFee);
        updated.totalShuttle = Math.max(0, (updated.totalShuttle || 0) - oldShuttleCost);
        // Important: if they no longer have any games, reset paidCourtFee
        if (updated.gamesPlayed === 0) updated.paidCourtFee = false;
      }

      // 2. Charge new players
      if (newPlayerIds.includes(m.id)) {
        const chargeField = updated.paidCourtFee ? 0 : entryFee;
        updated.balance += (newShuttleCost + chargeField);
        updated.shuttleBalance += newShuttleCost;
        updated.courtBalance += chargeField;
        updated.shuttleCount += newShuttles;
        updated.gamesPlayed += 1;
        updated.paidCourtFee = true;
        updated.totalCourt = (updated.totalCourt || 0) + chargeField;
        updated.totalShuttle = (updated.totalShuttle || 0) + newShuttleCost;
      }

      return updated;
    }));

    setGameHistory(prev => prev.map(g => {
      if (g.id !== gameId) return g;
      const newPlayers = newPlayerIds.map(pid => {
        const p = members.find(px => px.id === pid)!;
        return { id: pid, name: p.name, rank: p.rank };
      });
      return { 
        ...g, 
        players: newPlayers, 
        shuttlesUsed: newShuttles, 
        shuttleCostPerPerson: newShuttleCost,
        courtFeePerPerson: oldCourtFee, // Keep old charge status or update? safest to keep logic consistent
        ...score
      };
    }));
  };

  // นำรายชื่อที่ลงชื่อล่วงหน้าเข้าเป็นผู้เล่นวันนี้ — ผ่านหน้าตรวจรายชื่อเดียวกับนำเข้าจาก LINE
  // (ถามเมื่อชื่อใกล้เคียงสมาชิกเดิม · เลือกระดับมือก่อนยืนยัน)
  const importSignups = (names: string[]) => {
    setImportIsSession(true);
    setImportInitialText(names.map((n, i) => `${i + 1}. ${n}`).join('\n'));
    setShowImport(true);
  };

  const uniqueMemberName = (base: string) => {
    const taken = new Set(members.map(m => m.name.trim().toLowerCase()));
    let n = 2;
    while (taken.has(`${base.trim()} ${n}`.toLowerCase())) n++;
    return `${base.trim()} ${n}`;
  };

  // keepOpen = ใส่ชื่อต่อเนื่องหลายคน (ไม่ปิดหน้าต่าง) · คืน true เมื่อเพิ่มสำเร็จ
  const addMember = (nameIn: string, rank: Rank, keepOpen = false): boolean => {
    let name = nameIn;
    const dup = members.find(m => m.name.toLowerCase() === name.toLowerCase());
    // มีชื่อนี้อยู่ในก๊วนวันนี้แล้ว (รอคิว/กำลังเล่น/ตีไปแล้ว) → ถามว่าคนเดียวกันหรือคนละคน แทนที่จะไปล้างข้อมูลของคนเดิม
    if (dup && isTodayPlayer(dup)) {
      const next = uniqueMemberName(name);
      const info = dup.gamesPlayed > 0 ? `ตีไปแล้ว ${dup.gamesPlayed} เกม` : 'อยู่ในก๊วนวันนี้แล้ว';
      if (!confirm(`มี “${dup.name}” (${info}) อยู่แล้ว\n\nกด ตกลง = เป็นคนละคน เพิ่มเป็น “${next}”\nกด ยกเลิก = คนเดียวกัน ไม่เพิ่มซ้ำ`)) return;
      name = next;
    }
    const existing = members.find(m => m.name.toLowerCase() === name.toLowerCase());
    if (!(existing && isTodayPlayer(existing)) && !canAddToday(1)) return false;

    // Auto-update rank memory when a member is added manually
    if (rank !== '?') setRankMemory(prev => ({ ...prev, [name]: rank }));
    // บันทึกวันเริ่มต้นก๊วนถ้ายังไม่มี
    setSessionStartDate(prev => prev ?? Date.now());

    if (existing) {
      if (existing.status === 'waiting') {
        alert('ผู้เล่นนี้อยู่ในคิวแล้ว!');
        return false;
      }
      setMembers(prev => prev.map(m => m.name.toLowerCase() === name.toLowerCase()
        ? { 
            ...m, 
            status: 'waiting', 
            checkInTime: Date.now(), 
            rank,
            balance: 0,
            courtBalance: 0,
            shuttleBalance: 0,
            snackBalance: 0,
            shuttleCount: 0,
            gamesPlayed: 0,
            snackHistory: [],
            paidCourtFee: false,
            totalCourt: 0,
            totalShuttle: 0,
            totalSnack: 0
          }
        : m
      ));
    } else {
      setMembers(prev => [...prev, mkMember(`m-${Date.now()}`, name, rank, 0, prev.length * 1000)]);
    }
    if (!keepOpen) setShowAddMember(false);
    return true;
  };

  const checkInMember = (memberId: string) => {
    const target = members.find(m => m.id === memberId);
    if (target && !isTodayPlayer(target) && !canAddToday(1)) return;
    setMembers(prev => prev.map(m => m.id === memberId
      ? { ...m, status: 'waiting', checkInTime: Date.now() }
      : m));
  };

  // ยกเลิกเช็คอิน (กดผิด) — เฉพาะคนที่ยังไม่มีเกม ไม่มียอด และไม่ได้อยู่ในคิวคอร์ทไหน
  const checkOutMember = (memberId: string) => {
    const m = members.find(x => x.id === memberId);
    if (!m || m.status !== 'waiting' || m.gamesPlayed > 0 || m.balance > 0) return;
    if (Object.values(courtQueues).some(q => q.some(s => [...s.teamA, ...s.teamB].some(p => p?.memberId === memberId)))) {
      alert(`${m.name} อยู่ในคิวคอร์ท เอาออกจากคิวก่อนแล้วค่อยยกเลิกเช็คอิน`); return;
    }
    setMembers(prev => prev.map(x => x.id === memberId ? { ...x, status: 'resting' } : x));
  };

  const removeFromSession = (memberId: string) => {
    if (!confirm('ยืนยันการลบรายชื่อออกจากเซสชันวันนี้?')) return;
    setCourts(prev => prev.map(c => ({ ...c, players: c.players.map(p => p === memberId ? null : p) })));
    setMembers(prev => prev.map(m => m.id === memberId ? {
      ...m,
      status: 'resting',
      gamesPlayed: 0,
      balance: 0,
      courtBalance: 0,
      shuttleBalance: 0,
      shuttleCount: 0,
      snackBalance: 0,
      snackHistory: [],
      paidCourtFee: false
    } : m));
  };

  const pullSessionData = async (date: string) => {
    setIsSyncing(true);
    try {
      const res = await apiFetch(`/session?date=${date}`);
      if (!res.ok) throw new Error('API return error');
      const data = await res.json();
      if (data && data.date) {
        const session: SessionRecord = {
          id: data.id,
          date: data.date,
          membersSnapshot: data.membersSnapshot || [],
          gameHistory: data.gameHistory || [],
          paymentHistory: data.paymentHistory || []
        };
        // ประวัติที่ดึงมาใช้รหัสใหม่ → ย้ายสถานะ "ชำระแล้ว" ตามไปด้วย
        const oldIds = sessionHistory.filter(s => format(s.date, 'yyyy-MM-dd') === date).map(s => s.id);
        setSettledUnpaid(prev => [...new Set(prev.map(k => {
          const old = oldIds.find(id => k.startsWith(id + ':'));
          return old ? session.id + k.slice(old.length) : k;
        }))]);
        setSessionHistory(prev => {
          const filtered = prev.filter(s => format(s.date, 'yyyy-MM-dd') !== date);
          return [session, ...filtered];
        });
        setViewingSession(session);
        return session;
      }
    } catch (err) {
      console.error('Pull Session Error:', err);
      alert('ไม่สามารถดึงข้อมูลประวัติจากฐานข้อมูลได้');
    } finally {
      setIsSyncing(false);
    }
  };

  const seedMockHistory = () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(19, 0, 0, 0);

    const mockMembers: Member[] = [
      { id: 'mock-1', name: 'คุณสมชาย (ทดสอบ)', rank: 'S1', gamesPlayed: 4, checkInTime: yesterday.getTime(), status: 'resting', balance: 0, courtBalance: 160, shuttleBalance: 75, snackBalance: 20, shuttleCount: 3, snackHistory: [{ id: 's1', name: 'น้ำเปล่า', price: 20, time: yesterday.getTime() + 100000 }], paidCourtFee: true },
      { id: 'mock-2', name: 'คุณสมศรี (ทดสอบ)', rank: 'P', gamesPlayed: 2, checkInTime: yesterday.getTime(), status: 'resting', balance: 140, courtBalance: 80, shuttleBalance: 50, snackBalance: 10, shuttleCount: 2, snackHistory: [{ id: 's2', name: 'กล้วยทอด', price: 10, time: yesterday.getTime() + 200000 }], paidCourtFee: false }
    ];

    const mockGames: GameRecord[] = [
      { id: 'g-mock-1', courtId: 'c1', courtName: 'คอร์ด 1', playedAt: yesterday.getTime() + 3600000, players: [{ id: 'mock-1', name: 'คุณสมชาย (ทดสอบ)', rank: 'S1' }, { id: 'mock-2', name: 'คุณสมศรี (ทดสอบ)', rank: 'P' }], shuttlesUsed: 2, shuttleCostPerPerson: 25, courtFeePerPerson: 40 }
    ];

    const mockPayments: PaymentRecord[] = [
      { id: 'p-mock-1', memberId: 'mock-1', memberName: 'คุณสมชาย (ทดสอบ)', memberRank: 'S1', amount: 255, timestamp: yesterday.getTime() + 7200000, method: 'Cash', note: '4 เกม' }
    ];

    const newSession: SessionRecord = {
      id: `session-mock-${yesterday.getTime()}`,
      date: yesterday.getTime(),
      membersSnapshot: mockMembers,
      gameHistory: mockGames,
      paymentHistory: mockPayments
    };

    setSessionHistory(prev => [newSession, ...prev]);
    alert('สร้างข้อมูลจำลองของ "เมื่อวาน" เรียบร้อยแล้ว! \nตอนนี้คุณสามารถเลือกวันที่จากเมนูด้านบนเพื่อทดสอบปุ่ม "Sync Now" หรือดูข้อมูลย้อนหลังได้เลยครับ');
  };

  const saveSession = (): SessionRecord | null => {
    // มีคนค้างจ่าย (เช่น ซื้อน้ำแต่ยังไม่ได้ตี) ก็ต้องเก็บประวัติ ไม่งั้นยอดค้างหาย
    if (gameHistory.length === 0 && paymentHistory.length === 0 && !members.some(m => m.balance > 0)) return null;
    // ใช้ sessionStartDate แทน Date.now() เพื่อแก้ปัญหาเลยเที่ยงคืน
    const session: SessionRecord = {
      id: Math.random().toString(36).substr(2, 9),
      date: sessionStartDate || Date.now(),
      gameHistory: [...gameHistory],
      paymentHistory: [...paymentHistory],
      membersSnapshot: [...members],
      mode: activeMode,
      modeConfig
    };
    setSessionHistory(prev => [session, ...prev]);
    return session;
  };

  // ลบข้อมูลทั้งหมดในก๊วน — หน้าตั้งค่าให้พิมพ์ชื่อก๊วนยืนยันก่อนเรียก · คืน false ถ้าลบไม่สำเร็จ
  const factoryReset = async (): Promise<boolean> => {
    staleRef.current = true; // หยุดบันทึกอัตโนมัติ ไม่ให้ข้อมูลเดิมถูกเขียนกลับ
    try {
      await saveChainRef.current;
      const res = await apiJson('/factory-reset', { confirm: groupName });
      if (res.ok) { location.reload(); return true; }
    } catch { /* เชื่อมต่อไม่ได้ */ }
    staleRef.current = false;
    return false;
  };

  // รับเงินยอดค้างของวันก่อนหน้า: ปิดรายการค้าง + เก็บรายการรับเงินไว้ (ไม่นับรวมในยอดของวันนี้ เพราะยอดนั้นอยู่ในวันที่ตีแล้ว)
  const settlePastDebt = (keys: string[]) => {
    const fresh = keys.filter(k => !settledUnpaid.includes(k));
    const records: PaymentRecord[] = [];
    for (const p of unpaidPeople) {
      const items = p.items.filter(i => !i.today && fresh.includes(i.key));
      if (items.length === 0) continue;
      const memberId = items[0].key.slice(items[0].key.indexOf(':') + 1);
      records.push({
        id: Math.random().toString(36).substr(2, 9),
        memberId, memberName: p.name, memberRank: members.find(m => m.id === memberId)?.rank ?? '?',
        amount: items.reduce((s, i) => s + i.amount, 0), timestamp: Date.now(), method: 'Cash',
        note: `ชำระยอดค้างวันที่ ${items.map(i => format(i.date, 'dd/MM/yyyy')).join(', ')}`,
        settles: items.map(i => i.key),
      });
    }
    if (records.length === 0) return;
    setPaymentHistory(prev => [...records, ...prev]);
    setSettledUnpaid(prev => [...new Set([...prev, ...records.flatMap(r => r.settles!)])]);
  };

  // ออกจากระบบทั้งบัญชี: ล้างทั้งโทเคนก๊วนและโทเคนเจ้าของก๊วน แล้วกลับหน้าแรก
  // เปลี่ยนโหมดก๊วนกลางวัน (จากแบนเนอร์หน้าหลัก) — เตือนก่อนถ้ามีการคิดเงินไปแล้ว เพราะระบบไม่คำนวณย้อนหลัง
  const switchMode = (m: SessionMode) => {
    if (m === activeMode) return;
    const charged = gameHistory.length > 0 || members.some(x => x.balance > 0 || x.paidCourtFee);
    if (charged && !confirm(`เปลี่ยนเป็นโหมด "${MODE_LABELS[m]}" ใช่ไหม?\n\nวันนี้คิดเงินไปแล้วบางส่วน ยอดเดิมจะไม่ถูกคำนวณใหม่ มีผลกับเกมที่จบหลังจากนี้เท่านั้น`)) return;
    setSessionMode(m);
  };

  const logout = () => {
    if (!confirm('ออกจากระบบใช่ไหม?')) return;
    clearToken();
    clearUserToken();
    location.href = window.location.pathname;
  };

  const switchGroup = () => {
    location.href = window.location.pathname;
  };

  const getWaitingList = useMemo(() => {
    const minW = rankWeight(minRankFilter);
    const maxW = rankWeight(maxRankFilter);
    const lower = Math.min(minW, maxW);
    const upper = Math.max(minW, maxW);

    return members
      .filter(m => m.status === 'waiting')
      .filter(m => {
        const w = rankWeight(m.rank);
        return w >= lower && w <= upper;
      })
      .sort((a, b) => a.gamesPlayed !== b.gamesPlayed ? a.gamesPlayed - b.gamesPlayed : a.checkInTime - b.checkInTime);
  }, [members, minRankFilter, maxRankFilter, rankConfig]);
  // ── AUTO MATCH ──────────────────────────────────────────────────────────────
  // กฎ: คนเล่นน้อยลงก่อน | มือเดียวกันได้ ต่างกันได้ไม่เกิน 2 ระดับ | จัดทีมสมดุล
  const autoMatch = (courtId: string, opts: AutoMatchOpts = DEFAULT_AUTO_OPTS) => {
    const court = courts.find(c => c.id === courtId);
    if (!court) return;

    const emptySlotIndices = court.players.map((p, i) => p === null ? i : -1).filter(i => i !== -1);
    if (emptySlotIndices.length === 0) { alert('คอร์ดเต็มแล้ว!'); return; }

    const needed = emptySlotIndices.length;
    const scoped = opts.ranks.length > 0;
    // getWaitingList เรียงตาม gamesPlayed น้อย→มาก อยู่แล้ว · ถ้าเลือกระดับมือไว้ เอาเฉพาะระดับนั้น
    const waiting = getWaitingList
      .filter(m => !court.players.includes(m.id))
      .filter(m => !scoped || opts.ranks.includes(m.rank));

    if (waiting.length < needed) {
      alert(`คนในคิว${scoped ? `ที่อยู่ในระดับมือที่เลือก` : ''}ไม่พอ (ต้องการ ${needed} คน มีแค่ ${waiting.length} คน)`);
      return;
    }

    const place = (ids: string[]) => {
      const newPlayers = [...court.players];
      emptySlotIndices.forEach((idx, i) => { newPlayers[idx] = ids[i]; });
      setCourts(prev => prev.map(c => c.id === courtId ? { ...c, players: newPlayers } : c));
      setMembers(prev => prev.map(m => ids.includes(m.id) ? { ...m, status: 'playing' } : m));
    };

    // เลือกคนตามตัวเลือก (ตรรกะกลางอยู่ใน lib/autoMatch.ts ใช้ร่วมกับหน้าต่างเพิ่มคิว)
    const existing = court.players.map(pid => members.find(x => x.id === pid)).filter((m): m is Member => !!m);
    place(chooseAutoPlayers(waiting, existing, needed, opts));
  };

  // ── START GAME: commit 4 players, auto-count 1 shuttle ────────────────────
  const startGame = (courtId: string) => {
    const court = courts.find(c => c.id === courtId);
    if (!court) return;
    const playerIds = court.players.filter(Boolean) as string[];
    if (playerIds.length !== 4) { alert('ต้องมีผู้เล่นครบ 4 คนพอดี'); return; }
    setCourts(prev => prev.map(c =>
      c.id === courtId ? { ...c, status: 'active' } : c
    ));
  };

  // ── RESET COURT: record game, charge costs, clear ─────────────────────────
  const resetCourt = (courtId: string, score?: { scoreA: number; scoreB: number }) => {
    const court = courts.find(c => c.id === courtId);
    if (!court) return;
    const playerIds = court.players.filter(Boolean) as string[];
    // ค่าลูก = ลูก × shuttlePrice ต่อคน (ไม่หาร 4 เพราะ shuttlePrice คือราคาต่อคนอยู่แล้ว)
    const shuttleCostPerPerson = court.shuttlecocks * effShuttlePrice;

    const playerSnapshots = playerIds.map(pid => {
      const m = members.find(m => m.id === pid)!;
      return { id: pid, name: m.name, rank: m.rank };
    });
    const gameRec: GameRecord = {
      id: Math.random().toString(36).substr(2, 9),
      courtId, courtName: court.name,
      playedAt: Date.now(),
      players: playerSnapshots,
      shuttlesUsed: court.shuttlecocks,
      shuttleCostPerPerson,
      courtFeePerPerson: 0,
      ...(score ? { scoreA: score.scoreA, scoreB: score.scoreB } : {}),
    };

    setMembers(prev => prev.map(m => {
      if (!playerIds.includes(m.id)) return m;
      const courtCharge = m.paidCourtFee ? 0 : entryFee;
      return {
        ...m,
        status: 'waiting',
        gamesPlayed: m.gamesPlayed + 1,
        balance: m.balance + shuttleCostPerPerson + courtCharge,
        courtBalance: m.courtBalance + courtCharge,
        shuttleBalance: m.shuttleBalance + shuttleCostPerPerson,
        shuttleCount: m.shuttleCount + court.shuttlecocks,
        paidCourtFee: true,
        checkInTime: Date.now(),
        totalCourt: (m.totalCourt || 0) + courtCharge,
        totalShuttle: (m.totalShuttle || 0) + shuttleCostPerPerson,
      };
    }));

    const clearedCourts = courts.map(c =>
      c.id === courtId ? { ...c, players: [null, null, null, null], status: 'empty' as const, shuttlecocks: 1 } : c
    );
    setCourts(clearedCourts);
    setGameHistory(prev => [gameRec, ...prev]);
    confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } });

    // ตรวจสอบ next queue slot
    const nextSlot = courtQueues[courtId]?.[0];
    if (nextSlot) {
      const emptyCourts = clearedCourts.filter(c => c.status === 'empty');
      setTimeout(() => setNextQueuePrompt({
        courtId,
        courtName: court.name,
        slot: nextSlot,
        emptyCourts,
      }), 400);
    }
  };

  // ── หารเท่า: เรียกเก็บ (ค่าสนาม + ค่าลูก) ÷ จำนวนคนที่ได้ลงเล่น ──────────────
  // เรียกซ้ำได้ — ย้อนยอดที่เคยเรียกเก็บไปก่อนแล้วค่อยคิดใหม่ (เช่นมีคนมาเพิ่มทีหลัง)
  const applySplit = () => {
    const prevApplied = modeConfig.splitApplied || {};
    const playing = members.filter(m => m.gamesPlayed > 0);
    if (playing.length === 0) { alert('ยังไม่มีผู้เล่นที่ได้ตี'); return; }
    const courtShare = Math.ceil(modeConfig.splitCourtTotal / playing.length);
    const shuttleShare = Math.ceil(modeConfig.splitShuttleTotal / playing.length);
    const applied: Record<string, { court: number; shuttle: number }> = {};
    playing.forEach(m => { applied[m.id] = { court: courtShare, shuttle: shuttleShare }; });
    // ยอด "ที่ถูกคิดไปแล้วทั้งหมด" ของแต่ละคน (รวมที่จ่ายแล้ว) — ใช้ค่านี้เป็นฐาน ไม่พึ่งแค่บันทึกการเรียกเก็บครั้งก่อน
    // เพราะถ้าบางคนมียอดคิดมาจากโหมดอื่น/เรียกเก็บครั้งก่อนไม่ครบ ยอดจะไม่เท่ากัน ต้องปรับทุกคนให้เท่ากับยอดหารเท่า
    const baseOf = (m: Member) => ({ court: m.totalCourt ?? m.courtBalance, shuttle: m.totalShuttle ?? m.shuttleBalance });
    const mismatched = playing.filter(m => { const b = baseOf(m); const old = prevApplied[m.id] || { court: 0, shuttle: 0 }; return (b.court !== old.court || b.shuttle !== old.shuttle) && (b.court + b.shuttle > 0); });
    if (mismatched.length > 0 && !confirm(`มี ${mismatched.length} คนที่ยอดค่าสนาม/ค่าลูกไม่ตรงกับยอดหารเท่าที่เรียกเก็บไว้ (เช่นถูกคิดแบบนับเกมไว้ก่อนเปลี่ยนโหมด)
(${mismatched.slice(0, 5).map(m => m.name).join(', ')}${mismatched.length > 5 ? ' …' : ''})

จะปรับให้ทุกคนมียอดเท่ากับยอดหารเท่า ฿${courtShare + shuttleShare}/คน (ค่าสนาม ฿${courtShare} + ค่าลูก ฿${shuttleShare}) ตกลงไหม?
คนที่จ่ายไปแล้วจะไม่ถูกแตะส่วนที่จ่าย ถ้าจ่ายไม่ครบจะค้างเฉพาะส่วนต่าง`)) return;
    const deltaOf = (m: Member) => {
      const old = prevApplied[m.id] || { court: 0, shuttle: 0 };
      const isPlaying = m.gamesPlayed > 0;
      const b = baseOf(m);
      // คนที่ได้ตี: ยอดรวมต้องเท่ากับยอดหารเท่า · คนที่ไม่ได้ตีแล้ว (เช่นยกเลิกเกม): คืนยอดที่เคยเรียกเก็บ
      return { b, dCourt: isPlaying ? courtShare - b.court : -old.court, dShuttle: isPlaying ? shuttleShare - b.shuttle : -old.shuttle };
    };
    // คนที่จ่ายไปแล้วบางส่วนตอนยอดยังเป็นยอดเก่า (เช่นจ่าย ฿7 ตอนที่ยอดหารยังเป็น ฿7) แล้วหลังคำนวณใหม่ยังมียอดค้าง
    // ถามว่าจะให้ค้างเต็ม (ไม่หักส่วนที่จ่ายแล้ว) หรือหักส่วนที่จ่ายแล้วออก
    const prepaidOf = (m: Member) => { const bb = baseOf(m); return Math.max(0, bb.court + bb.shuttle - (m.courtBalance + m.shuttleBalance)); };
    const partial = playing.filter(m => { const d = deltaOf(m); return prepaidOf(m) > 0 && (m.courtBalance + m.shuttleBalance) + d.dCourt + d.dShuttle > 0; });
    const fullIds = new Set<string>();
    if (partial.length > 0 && confirm(`มี ${partial.length} คนที่จ่ายไปแล้วบางส่วน (${partial.slice(0, 5).map(m => `${m.name} จ่ายแล้ว ฿${prepaidOf(m)}`).join(', ')}${partial.length > 5 ? ' …' : ''})

ตกลง = ให้ค้างเต็ม ฿${courtShare + shuttleShare} (ไม่หักส่วนที่จ่ายแล้ว)
ยกเลิก = หักส่วนที่จ่ายแล้วออก ค้างเฉพาะส่วนต่าง`)) partial.forEach(m => fullIds.add(m.id));
    const changed = members.filter(m => { const d = deltaOf(m); return d.dCourt || d.dShuttle || fullIds.has(m.id) || (m.status === 'paid' && m.balance > 0); });
    setMembers(prev => prev.map(m => {
      const { b, dCourt, dShuttle } = deltaOf(m);
      if (fullIds.has(m.id)) {
        const dc = courtShare - m.courtBalance, ds = shuttleShare - m.shuttleBalance;
        return {
          ...m,
          status: m.status === 'paid' ? 'resting' as const : m.status,
          courtBalance: courtShare,
          shuttleBalance: shuttleShare,
          balance: Math.max(0, m.balance + dc + ds),
          totalCourt: courtShare,
          totalShuttle: shuttleShare,
          paidCourtFee: true,
        };
      }
      // คนที่ชำระแล้วแต่ยอดหารเท่าใหม่ทำให้มียอดค้าง (balance > 0) ต้องกลับมาเป็น "ยังไม่ชำระ" ไม่งั้นจะโชว์ว่าชำระแล้วทั้งที่ยังค้าง
      const reopen = m.status === 'paid' && Math.max(0, m.balance + dCourt + dShuttle) > 0;
      if (!dCourt && !dShuttle) return m.status === 'paid' && m.balance > 0 ? { ...m, status: 'resting' as const } : m;
      return {
        ...m,
        ...(reopen ? { status: 'resting' as const } : {}),
        courtBalance: Math.max(0, m.courtBalance + dCourt),
        shuttleBalance: Math.max(0, m.shuttleBalance + dShuttle),
        balance: Math.max(0, m.balance + dCourt + dShuttle),
        totalCourt: Math.max(0, b.court + dCourt),
        totalShuttle: Math.max(0, b.shuttle + dShuttle),
        paidCourtFee: true,
      };
    }));
    // บอกผลให้เห็นทุกครั้ง (ถ้ายอดตรงอยู่แล้ว กดแล้วไม่มีอะไรเปลี่ยน คนกดจะนึกว่าปุ่มเสีย)
    alert(changed.length > 0
      ? `เรียกเก็บแล้ว: ทุกคนที่ได้ตี ${playing.length} คน คนละ ฿${courtShare + shuttleShare} (ค่าสนาม ฿${courtShare} + ค่าลูก ฿${shuttleShare})
ปรับยอดให้ ${changed.length} คน`
      : `ยอดถูกต้องอยู่แล้ว: ทุกคนที่ได้ตี ${playing.length} คน คนละ ฿${courtShare + shuttleShare}
ไม่มีใครต้องปรับยอด`);
    setModeConfig(prev => ({ ...prev, splitApplied: applied }));
  };

  // ── COURT QUEUE MANAGEMENT ──────────────────────────────────────────────────
  const addToCourtQueue = (courtId: string, slot: CourtQueueSlot) => {
    setCourtQueues(prev => ({ ...prev, [courtId]: [...(prev[courtId] || []), slot] }));
  };

  const removeFromCourtQueue = (courtId: string, slotId: string) => {
    setCourtQueues(prev => ({ ...prev, [courtId]: (prev[courtId] || []).filter(s => s.id !== slotId) }));
  };

  const updateCourtQueueSlot = (courtId: string, slot: CourtQueueSlot) => {
    setCourtQueues(prev => ({
      ...prev,
      [courtId]: (prev[courtId] || []).map(s => s.id === slot.id ? slot : s),
    }));
  };

  const moveCourtQueueSlot = (courtId: string, slotId: string, dir: 'up' | 'down') => {
    setCourtQueues(prev => {
      const slots = [...(prev[courtId] || [])];
      const idx = slots.findIndex(s => s.id === slotId);
      if (idx === -1) return prev;
      const next = dir === 'up' ? idx - 1 : idx + 1;
      if (next < 0 || next >= slots.length) return prev;
      [slots[idx], slots[next]] = [slots[next], slots[idx]];
      return { ...prev, [courtId]: slots };
    });
  };

  const confirmNextQueue = (targetCourtId: string, slot: CourtQueueSlot, sourceCourtId: string) => {
    const court = courts.find(c => c.id === targetCourtId);
    if (!court) return;
    const allPlayers = [...slot.teamA, ...slot.teamB];
    const playerIds = allPlayers.map(p => p.memberId).filter(Boolean) as string[];
    const newPlayers: (string | null)[] = [
      slot.teamA[0]?.memberId || null,
      slot.teamA[1]?.memberId || null,
      slot.teamB[0]?.memberId || null,
      slot.teamB[1]?.memberId || null,
    ];
    setCourts(prev => prev.map(c =>
      c.id === targetCourtId ? { ...c, players: newPlayers, status: 'active' } : c
    ));
    setMembers(prev => prev.map(m =>
      playerIds.includes(m.id) ? { ...m, status: 'playing' } : m
    ));
    setCourtQueues(prev => ({
      ...prev,
      [sourceCourtId]: (prev[sourceCourtId] || []).filter(s => s.id !== slot.id),
    }));
    setNextQueuePrompt(null);
  };

  // ลัดคิว: ย้ายผู้เล่นของคิวที่เลือก (คิวไหนก็ได้ ไม่ต้องเป็นคิวแรก) ลงคอร์ทนี้ทันที แล้วเอาคิวนั้นออก
  // ไม่เริ่มเกมให้ — ผู้จัดยังปรับได้ก่อนกดเริ่ม · คนเดิมที่ถูกจัดไว้ในคอร์ทนี้กลับไปรอคิว
  const useQueueSlotOnCourt = (courtId: string, slot: CourtQueueSlot, sourceCourtId: string = courtId) => {
    const court = courts.find(c => c.id === courtId);
    if (!court || court.status === 'active') return;
    const ids = [slot.teamA[0], slot.teamA[1], slot.teamB[0], slot.teamB[1]].map(p => p?.memberId || null);
    const busy = ids.filter((id): id is string => !!id).map(id => members.find(m => m.id === id))
      .filter(m => !m || (m.status !== 'waiting' && !court.players.includes(m.id)));
    if (busy.length > 0) {
      alert(`ลงสนามด้วยคิวนี้ไม่ได้ — ${busy.map(m => m?.name ?? 'ผู้เล่นที่ถูกลบแล้ว').join(', ')} ไม่ว่างหรือไม่ได้อยู่ในรายการรอ`);
      return;
    }
    const slotIds = ids.filter((id): id is string => !!id);
    const released = court.players.filter((id): id is string => !!id && !slotIds.includes(id));
    setCourts(prev => prev.map(c => c.id === courtId ? { ...c, players: ids } : c));
    setMembers(prev => prev.map(m => slotIds.includes(m.id) ? { ...m, status: 'playing' } : released.includes(m.id) ? { ...m, status: 'waiting' } : m));
    setCourtQueues(prev => ({ ...prev, [sourceCourtId]: (prev[sourceCourtId] || []).filter(s => s.id !== slot.id) }));
  };

  // Next-queue prompt: Esc dismisses, Enter starts at the suggested court (the default action)
  useModalHotkeys({
    onClose: () => setNextQueuePrompt(null),
    onSubmit: () => { if (nextQueuePrompt) confirmNextQueue(nextQueuePrompt.courtId, nextQueuePrompt.slot, nextQueuePrompt.courtId); },
    enabled: !!nextQueuePrompt,
  });

  // ── PLAYER MANAGEMENT ─────────────────────────────────────────────────────
  const removePlayerFromCourt = (courtId: string, slotIndex: number) => {
    const court = courts.find(c => c.id === courtId);
    if (!court) return;
    const pid = court.players[slotIndex];
    if (!pid) return;
    setCourts(prev => prev.map(c => c.id === courtId
      ? { ...c, players: c.players.map((p, i) => i === slotIndex ? null : p) } : c));
    setMembers(prev => prev.map(m => m.id === pid ? { ...m, status: 'waiting' } : m));
  };

  const addPlayerToCourt = (courtId: string, slotIndex: number, playerId: string) => {
    const court = courts.find(c => c.id === courtId);
    if (!court) return;

    // ผู้เล่นที่อยู่ในช่องปลายทางอยู่แล้ว
    const oldPlayerId = court.players[slotIndex];
    // ถ้าคนที่ลากอยู่ในคอร์ทนี้อยู่แล้ว (ย้ายข้ามทีม/ช่อง) = สลับที่กัน ไม่ให้ซ้ำ 2 ช่อง
    const fromSlot = court.players.indexOf(playerId);
    const swapped = fromSlot !== -1 && fromSlot !== slotIndex;

    setCourts(prev => prev.map(c => ({
      ...c,
      players: c.id === courtId
        ? c.players.map((p, i) => i === slotIndex ? playerId : (swapped && i === fromSlot ? (oldPlayerId ?? null) : p))
        : c.players.map(p => p === playerId ? null : p),
    })));

    setMembers(prev => prev.map(m => {
      // New player going in
      if (m.id === playerId) return { ...m, status: 'playing' };
      // Old player being kicked out of THIS slot (ถ้าสลับที่กัน เขายังอยู่ในคอร์ท = ยังเล่นอยู่)
      if (m.id === oldPlayerId && !swapped) return { ...m, status: 'waiting' };
      return m;
    }));
  };

  const addSnacksToMember = (memberId: string, addedSnacks: Snack[]) => {
    if (addedSnacks.length === 0) return;
    const totalExtraBalance = addedSnacks.reduce((sum, s) => sum + s.price, 0);
    const historyEntries = addedSnacks.map(s => ({ ...s, time: Date.now() }));

    setMembers(prev => prev.map(m => m.id === memberId ? {
      ...m,
      balance: m.balance + totalExtraBalance,
      snackBalance: m.snackBalance + totalExtraBalance,
      snackHistory: [...(m.snackHistory || []), ...historyEntries],
      totalSnack: (m.totalSnack || 0) + totalExtraBalance
    } : m));
  };

  const addSnackToMember = (memberId: string, snack: Snack) => {
    setMembers(prev => prev.map(m => m.id === memberId
      ? {
        ...m,
        balance: m.balance + snack.price,
        snackBalance: m.snackBalance + snack.price,
        snackHistory: [...m.snackHistory, { ...snack, time: Date.now() }],
        totalSnack: (m.totalSnack || 0) + snack.price
      }
      : m));
  };

  const removeSnackFromMember = (memberId: string, snackItemIndex: number) => {
    setMembers(prev => prev.map(m => {
      if (m.id !== memberId) return m;
      const snackToRemove = m.snackHistory[snackItemIndex];
      if (!snackToRemove) return m;
      const newHistory = [...m.snackHistory];
      newHistory.splice(snackItemIndex, 1);
      return {
        ...m,
        balance: m.balance - snackToRemove.price,
        snackBalance: m.snackBalance - snackToRemove.price,
        snackHistory: newHistory,
        totalSnack: Math.max(0, (m.totalSnack || 0) - snackToRemove.price)
      };
    }));
  };

  const updateSnackPrice = (memberId: string, itemIndex: number, newPrice: number) => {
    setMembers(prev => prev.map(m => {
      if (m.id !== memberId) return m;
      const snack = m.snackHistory[itemIndex];
      if (!snack) return m;
      const diff = newPrice - snack.price;
      const newHistory = [...m.snackHistory];
      newHistory[itemIndex] = { ...snack, price: newPrice };
      return {
        ...m,
        balance: m.balance + diff,
        snackBalance: m.snackBalance + diff,
        snackHistory: newHistory,
        totalSnack: (m.totalSnack || 0) + diff
      };
    }));
  };

  // ── EDIT GAME: ปรับลูกย้อนหลัง (คืนเงินส่วนต่าง/เรียกเก็บเพิ่ม) ──────────────
  const editGame = (gameId: string, newShuttles: number) => {
    const game = gameHistory.find(g => g.id === gameId);
    if (!game || newShuttles < 1) return;
    const oldShuttles = game.shuttlesUsed;
    const shuttleDiff = newShuttles - oldShuttles;
    const delta = shuttleDiff * effShuttlePrice;
    const playerIds = game.players.map(p => p.id);
    setMembers(prev => prev.map(m =>
      playerIds.includes(m.id)
        ? {
          ...m,
          balance: m.balance + delta,
          shuttleBalance: m.shuttleBalance + delta,
          shuttleCount: m.shuttleCount + shuttleDiff,
          totalShuttle: (m.totalShuttle || 0) + delta
        }
        : m
    ));
    setGameHistory(prev => prev.map(g =>
      g.id === gameId
        ? { ...g, shuttlesUsed: newShuttles, shuttleCostPerPerson: newShuttles * effShuttlePrice }
        : g
    ));
  };

  const updateMemberShuttles = (memberId: string, delta: number) => {
    setMembers(prev => prev.map(m => {
      if (m.id !== memberId) return m;
      const newCount = Math.max(0, m.shuttleCount + delta);
      const actualDelta = newCount - m.shuttleCount;
      const costChange = actualDelta * effShuttlePrice;
      return {
        ...m,
        shuttleCount: newCount,
        shuttleBalance: m.shuttleBalance + costChange,
        balance: m.balance + costChange,
        totalShuttle: (m.totalShuttle || 0) + costChange
      };
    }));
  };

  const undoGame = (gameId: string) => {
    const game = gameHistory.find(g => g.id === gameId);
    if (!game) return;
    if (!confirm(`ต้องการยกเลิกเกม "${game.courtName}" เมื่อเวลา ${format(game.playedAt, 'HH:mm')} ใช่หรือไม่?\n(ระบบจะคืนค่าลูกและค่าสนามให้ผู้เล่นทุกคน)`)) return;

    const playerIds = game.players.map(p => p.id);
    const numPlayers = game.players.length;
    const shuttleCost = game.shuttleCostPerPerson;
    const shuttlesPerPerson = game.shuttlesUsed / numPlayers;

    setMembers(prev => prev.map(m => {
      if (!playerIds.includes(m.id)) return m;

      const courtRefund = game.courtFeePerPerson || 0;

      return {
        ...m,
        gamesPlayed: Math.max(0, m.gamesPlayed - 1),
        balance: m.balance - shuttleCost - courtRefund,
        shuttleBalance: m.shuttleBalance - shuttleCost,
        shuttleCount: Math.max(0, m.shuttleCount - shuttlesPerPerson),
        courtBalance: m.courtBalance - courtRefund,
        paidCourtFee: (m.courtBalance - courtRefund) > 0,
        totalShuttle: Math.max(0, (m.totalShuttle || 0) - shuttleCost),
        totalCourt: Math.max(0, (m.totalCourt || 0) - courtRefund)
      };
    }));

    setGameHistory(prev => prev.filter(g => g.id !== gameId));

    // ถ้าคอร์ดว่าง เราอาจจะคืนผู้เล่นลงคอร์ด? 
    // แต่เพื่อความง่าย เราแค่คืนเงินและลบประวัติพอ
  };

  const updateMemberRank = (memberId: string, rank: Rank) => {
    setMembers(prev => prev.map(m => {
      if (m.id === memberId) {
        if (rank !== '?') setRankMemory(prevMem => ({ ...prevMem, [m.name]: rank }));
        return { ...m, rank };
      }
      return m;
    }));
  };

  const updateMemberName = (memberId: string, name: string) => {
    setMembers(prev => prev.map(m => m.id === memberId ? { ...m, name } : m));
  };


  const processPayment = (memberId: string, amount: number, method: string = 'Cash', otherMemberIds: string[] = []) => {
    const member = members.find(m => m.id === memberId);
    if (!member) return;

    const allMemberIds = [memberId, ...otherMemberIds];
    const otherMembers = members.filter(m => otherMemberIds.includes(m.id));
    const otherNames = otherMembers.map(m => m.name).join(', ');

    // Check if partial
    const totalDebt = member.balance + otherMembers.reduce((sum, m) => sum + m.balance, 0);
    const isFullPayment = amount >= totalDebt;

    const note = otherMemberIds.length > 0
      ? `จ่ายรวม${isFullPayment ? '' : ' (บางส่วน)'}: ${otherNames}`
      : `${member.gamesPlayed} เกม${isFullPayment ? '' : ' (จ่ายบางส่วน)'}`;

    const recordDetails = {
      courtBalance: member.courtBalance + otherMembers.reduce((sum, m) => sum + m.courtBalance, 0),
      shuttleBalance: member.shuttleBalance + otherMembers.reduce((sum, m) => sum + m.shuttleBalance, 0),
      snackHistory: [
        ...member.snackHistory,
        ...otherMembers.flatMap(m => m.snackHistory)
      ]
    };

    const record: PaymentRecord = {
      id: Math.random().toString(36).substr(2, 9),
      memberId,
      memberName: member.name,
      memberRank: member.rank,
      amount,
      timestamp: Date.now(),
      method,
      note,
      ...(otherMemberIds.length > 0 ? (() => {
        let left = amount;
        const covers = allMemberIds.map(id => members.find(x => x.id === id)).filter((m): m is Member => !!m).map(m => {
          const a = Math.max(0, Math.min(m.balance, left));
          left -= a;
          return { id: m.id, name: m.name, amount: a };
        });
        return { covers };
      })() : {}),
      details: recordDetails
    };

    setPaymentHistory(prev => [record, ...prev]);

    setMembers(prev => {
      let remainingPayment = amount;
      const next = [...prev];

      for (const id of allMemberIds) {
        const idx = next.findIndex(m => m.id === id);
        if (idx === -1) continue;
        const m = { ...next[idx] };

        if (remainingPayment <= 0) break;

        const debtToClear = Math.min(m.balance, remainingPayment);
        m.balance -= debtToClear;
        remainingPayment -= debtToClear;

        // Track who paid for whom
        if (id !== memberId && debtToClear > 0) {
          m.paidBy = memberId;
          m.paidByName = member.name;
        }

        if (m.balance <= 0) {
          m.balance = 0;
          m.courtBalance = 0;
          m.shuttleBalance = 0;
          m.snackBalance = 0;
          m.snackHistory = [];
          m.shuttleCount = 0;
          m.paidCourtFee = true;
          m.status = 'paid';
        } else {
          // Adjust granular balances down
          let leftToClear = debtToClear;

          const snackClear = Math.min(m.snackBalance, leftToClear);
          m.snackBalance -= snackClear;
          leftToClear -= snackClear;

          const courtClear = Math.min(m.courtBalance, leftToClear);
          m.courtBalance -= courtClear;
          leftToClear -= courtClear;

          const shuttleClear = Math.min(m.shuttleBalance, leftToClear);
          m.shuttleBalance -= shuttleClear;
          leftToClear -= shuttleClear;
        }

        next[idx] = m;
      }
      return next;
    });
  };

  const reOpenSession = (memberId: string) => {
    setMembers(prev => prev.map(m => m.id === memberId
      ? { ...m, status: 'waiting', checkInTime: Date.now() }
      : m));
  };

  const addCourt = (name: string) => {
    setCourts(prev => [...prev, { id: `c${Date.now()}`, name, players: [null, null, null, null], status: 'empty', shuttlecocks: 0 }]);
  };

  const deleteCourt = (courtId: string) => {
    const court = courts.find(c => c.id === courtId);
    const playerIds = (court?.players.filter(Boolean) as string[]) || [];
    if (playerIds.length > 0) setMembers(prev => prev.map(m => playerIds.includes(m.id) ? { ...m, status: 'waiting' } : m));
    setCourts(prev => prev.filter(c => c.id !== courtId));
  };



  const importMembers = (list: { name: string; rank: Rank }[], isSessionImport = false) => {
    if (isSessionImport) {
      const todayNames = new Set(members.filter(isTodayPlayer).map(m => m.name.trim().toLowerCase()));
      const fresh = new Set(list.map(i => i.name.trim().toLowerCase()).filter(n => !todayNames.has(n))).size;
      if (!canAddToday(fresh)) return;
    }
    // บันทึกวันเริ่มต้นก๊วนถ้ายังไม่มีและเป็น session import
    if (isSessionImport) setSessionStartDate(prev => prev ?? Date.now());
    const status: Member['status'] = isSessionImport ? 'waiting' : 'resting';

    setRankMemory(prev => {
      const next = { ...prev };
      list.forEach(item => { if (item.rank !== '?') next[item.name] = item.rank; });
      return next;
    });

    setMembers(prev => {
      const now = Date.now();
      const current = [...prev];

      list.forEach((item, i) => {
        const existingIndex = current.findIndex(m => m.name.trim().toLowerCase() === item.name.trim().toLowerCase());
        // กันพลาด: คนที่อยู่ในก๊วนวันนี้แล้ว (เล่น/มียอดค้าง) ไม่ถูกรีเซ็ตด้วยการนำเข้าซ้ำ
        if (existingIndex !== -1 && isSessionImport && isTodayPlayer(current[existingIndex])) return;
        if (existingIndex !== -1) {
          // Update details and check-in if it's a session import
          current[existingIndex] = {
            ...current[existingIndex],
            rank: item.rank,
            status: isSessionImport ? 'waiting' : current[existingIndex].status,
            checkInTime: isSessionImport ? (now + i) : current[existingIndex].checkInTime,
            ...(isSessionImport ? {
              balance: 0,
              courtBalance: 0,
              shuttleBalance: 0,
              snackBalance: 0,
              shuttleCount: 0,
              gamesPlayed: 0,
              snackHistory: [],
              paidCourtFee: false,
              totalCourt: 0,
              totalShuttle: 0,
              totalSnack: 0
            } : {})
          };
        } else {
          // New member
          current.push({
            id: Math.random().toString(36).substr(2, 9),
            name: item.name,
            rank: item.rank,
            gamesPlayed: 0,
            checkInTime: now + i,
            status: status,
            balance: 0, courtBalance: 0, shuttleBalance: 0, snackBalance: 0,
            shuttleCount: 0,
            snackHistory: [],
            paidCourtFee: false,
            totalCourt: 0, totalShuttle: 0, totalSnack: 0,
          });
        }
      });
      // Sync to cloud removed
      return current;
    });
  };

  const removeMember = (memberId: string) => {
    if (!confirm('ยืนยันการลบสมาชิกออกจากฐานข้อมูลถาวร? (จะหายไปจาก Cloud ด้วย)')) return;
    setCourts(prev => prev.map(c => ({ ...c, players: c.players.map(p => p === memberId ? null : p) })));
    setMembers(prev => {
      const next = prev.filter(m => m.id !== memberId);
      return next;
    });
    apiJson('/members/delete', { ids: [memberId] }).catch(() => {});
  };

  const bulkCheckIn = (memberIds: string[]) => {
    // เฉพาะคนที่ยังไม่เข้า — คนที่รอคิว/กำลังตีอยู่ ไม่แตะ
    const ids = members.filter(m => memberIds.includes(m.id) && (m.status === 'resting' || m.status === 'paid')).map(m => m.id);
    if (!canAddToday(members.filter(m => ids.includes(m.id) && !isTodayPlayer(m)).length)) return;
    setMembers(prev => prev.map(m => ids.includes(m.id) ? { ...m, status: 'waiting', checkInTime: Date.now() } : m));
  };

  const bulkRemove = (memberIds: string[]) => {
    if (!confirm(`ยืนยันการลบสมาชิก ${memberIds.length} คนออกจากฐานข้อมูลถาวร? (จะหายไปจาก Cloud ด้วย)`)) return;
    setCourts(prev => prev.map(c => ({ ...c, players: c.players.map(p => memberIds.includes(p as string) ? null : p) })));
    setMembers(prev => {
      const next = prev.filter(m => !memberIds.includes(m.id));
      return next;
    });
    apiJson('/members/delete', { ids: memberIds }).catch(() => {});
  };

  const bulkUpdateRank = (memberIds: string[], rank: Rank) => {
    setMembers(prev => {
      const next = prev.map(m => memberIds.includes(m.id) ? { ...m, rank } : m);
      return next;
    });
    const names = members.filter(m => memberIds.includes(m.id)).map(m => m.name);
    setRankMemory(prev => {
      const next = { ...prev };
      names.forEach(n => next[n] = rank);
      return next;
    });
  };

  const mergeMembers = async (targetId: string, sourceIds: string[], finalName: string, finalRank: Rank): Promise<boolean> => {
    const baked = bakeSettled(sessionHistory, settledUnpaid, [targetId, ...sourceIds]);
    const next = mergeMembersState({
      members,
      courts,
      courtQueues,
      gameHistory,
      paymentHistory,
      sessionHistory: baked.sessionHistory,
      playerProfiles,
      rankMemory,
      modeConfig,
      targetId,
      sourceIds,
      finalName,
      finalRank,
    });
    if (!next) return false;
    try {
      const res = await apiJson('/members/merge', { targetId, sourceIds, targetName: finalName, targetRank: finalRank });
      if (!res.ok) {
        alert('รวมสมาชิกในฐานข้อมูลไม่สำเร็จ ลองใหม่อีกครั้ง');
        return false;
      }
    } catch {
      alert('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง');
      return false;
    }

    setMembers(next.members);
    setCourts(next.courts);
    setCourtQueues(next.courtQueues);
    setGameHistory(next.gameHistory);
    setPaymentHistory(next.paymentHistory);
    setSessionHistory(next.sessionHistory);
    setSettledUnpaid(baked.settled);
    setPlayerProfiles(next.playerProfiles);
    setRankMemory(next.rankMemory);
    setModeConfig(next.modeConfig);

    await postState({
      ...autoSaveStateRef.current,
      members: next.members,
      courts: next.courts,
      courtQueues: next.courtQueues,
      gameHistory: next.gameHistory,
      paymentHistory: next.paymentHistory,
      sessionHistory: next.sessionHistory,
      playerProfiles: next.playerProfiles,
      rankMemory: next.rankMemory,
      modeConfig: next.modeConfig,
      settledUnpaid: baked.settled,
    });
    return true;
  };

  const feat = plan?.plan.features;
  const productsOn = feat?.products !== false, promptPayOn = feat?.promptPay !== false, historyOn = feat?.history !== false, signupOn = feat?.signup !== false;
  const unpaidOn = feat?.unpaid !== false, hofOn = feat?.hallOfFame !== false, themesOn = feat?.themes !== false;
  const adminContact = contactLink();
  const unpaidPeople = computeUnpaid(members, sessionHistory, settledUnpaid, sessionStartDate);
  const extraItems: { key: string; icon: any; label: string; badge: number; run: () => void }[] = [
    unpaidOn && { key: 'unpaid', icon: ClockIcon, label: 'ค้างชำระ', badge: unpaidPeople.length, run: () => setShowUnpaid(true) },
    hofOn && historyOn && { key: 'hof', icon: Award, label: 'Hall of Fame', badge: 0, run: () => setShowHof(true) },
    themesOn && { key: 'theme', icon: Palette, label: 'ธีมสี', badge: 0, run: () => setShowTheme(true) },
    themesOn && { key: 'cmd', icon: CommandIcon, label: 'ค้นหาคำสั่ง (Ctrl+K)', badge: 0, run: () => setShowPalette(true) },
  ].filter(Boolean) as any;

  // ธีมสีที่เลือกไว้ (เฉพาะก๊วนที่เปิดฟีเจอร์ธีม) · ปุ่มลัด Ctrl/⌘+K เปิดช่องค้นหาคำสั่ง
  useEffect(() => { applyTheme(themesOn ? getTheme() : 'auto'); }, [themesOn]);
  useEffect(() => {
    if (!themesOn) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setShowPalette(v => !v); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [themesOn]);

  const allTabs = [
    { id: 'dashboard', icon: LayoutDashboard, label: 'หน้าหลัก', hint: 'ดูยอดเงินและคนที่มาตีวันนี้' },
    { id: 'courts', icon: Trophy, label: 'จัดคอร์ท', hint: 'จัดคนลงสนาม เริ่ม/จบเกม' },
    { id: 'logs', icon: History, label: 'ประวัติ', hint: 'เกมที่ตีไปแล้ว' },
    { id: 'stats', icon: BarChart3, label: 'สถิติ', hint: 'แพ้-ชนะ อันดับ' },
    { id: 'members', icon: Users, label: 'สมาชิก', hint: 'เพิ่ม/แก้ไขรายชื่อคนในก๊วน' },
    { id: 'settings', icon: Settings, label: 'ตั้งค่า', hint: 'ราคา ค่าสนาม ประกาศหาสมาชิก' },
  ];
  const tabs = allTabs.filter(t => historyOn || (t.id !== 'logs' && t.id !== 'stats'));
  // มือถือ/แท็บเล็ต: แถบเมนูมีแค่ปุ่มที่ใช้ตอนจัดก๊วน ที่เหลืออยู่ในเมนู ☰
  const mainTabs = ['dashboard', 'courts', 'members'].map(id => tabs.find(t => t.id === id)!);
  const menuTabs = tabs.filter(t => !mainTabs.includes(t));
  const inMenu = menuTabs.some(t => t.id === activeTab);

  return (
    <>
      <PhotoViewer />
      {loadFailed && (
        <div className="fixed inset-0 z-[1100] bg-background flex items-center justify-center p-6 text-center">
          <div className="max-w-sm space-y-4">
            <TriangleAlert size={40} className="mx-auto text-amber-500" />
            <h2 className="font-headline font-black text-2xl text-on-surface">โหลดข้อมูลก๊วนไม่สำเร็จ</h2>
            <p className="text-sm font-medium text-on-surface/60">อินเทอร์เน็ตอาจช้าหรือหลุด ข้อมูลของคุณยังอยู่ครบบนระบบ</p>
            <button onClick={() => location.reload()} className="px-6 py-3 rounded-xl bg-primary text-white font-black">ลองใหม่</button>
          </div>
        </div>
      )}
      {contactMe && <ContactModal me={contactMe} onClose={() => setContactMe(null)} />}
      {showUnpaid && unpaidOn && <UnpaidModal people={unpaidPeople} onSettle={settlePastDebt} onGoCollect={() => setActiveTab('dashboard')} onClose={() => setShowUnpaid(false)} />}
      {showHof && hofOn && <HallOfFame gameHistory={gameHistory} sessionHistory={sessionHistory} paymentHistory={paymentHistory} onClose={() => setShowHof(false)} />}
      {showTheme && themesOn && <ThemePicker onClose={() => setShowTheme(false)} />}
      {showMore && (
        <div className="fixed inset-0 z-[540] bg-black/50 flex items-end md:items-start md:justify-end md:p-4" onClick={() => setShowMore(false)}>
          <div className="w-full md:w-80 bg-white rounded-t-3xl md:rounded-3xl p-4 pb-8 md:pb-4 space-y-1 shadow-2xl max-h-[88vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-2 pb-1">
              <p className="font-headline font-black text-lg">เมนู</p>
              <button onClick={() => setShowMore(false)} aria-label="ปิดเมนู" className="w-10 h-10 -mr-2 rounded-full hover:bg-background flex items-center justify-center text-on-surface/50"><X size={20} /></button>
            </div>
            {[...menuTabs.map(t => ({ key: t.id, icon: t.icon, label: t.label, on: activeTab === t.id, run: () => setActiveTab(t.id as Tab) })),
              { key: 'products', icon: ShoppingCart, label: 'จัดการสินค้า', on: false, run: () => setShowManageProducts(true) },
              { key: 'import', icon: FileText, label: 'นำเข้ารายชื่อ', on: false, run: () => { setImportIsSession(false); setShowImport(true); } },
            ].map(it => (
              <button key={it.key} onClick={() => { setShowMore(false); it.run(); }} aria-current={it.on ? 'page' : undefined}
                className={cn('w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left font-bold', it.on ? 'bg-primary/10 text-primary' : 'text-on-surface hover:bg-background')}>
                <it.icon size={20} className="text-primary shrink-0" /> {it.label}
              </button>
            ))}
            {extraItems.length > 0 && <div className="border-t border-on-surface/10 !my-2" />}
            {extraItems.map(it => (
              <button key={it.key} onClick={() => { setShowMore(false); it.run(); }} className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-background text-left font-bold text-on-surface">
                <it.icon size={20} className="text-primary shrink-0" /> <span className="flex-1">{it.label}</span>
                {it.badge > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-black flex items-center justify-center">{it.badge}</span>}
              </button>
            ))}
            {adminContact && (
              <a href={adminContact.href} target="_blank" rel="noreferrer" className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-background font-bold text-on-surface">
                <Headset size={20} className="text-primary shrink-0" /> ติดต่อแอดมิน ({adminContact.label})
              </a>
            )}
            <button onClick={logout} className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-red-50 text-left font-bold text-red-600">
              <LogOut size={20} className="shrink-0" /> ออกจากระบบ
            </button>
          </div>
        </div>
      )}
      {showPalette && themesOn && <CommandPalette onClose={() => setShowPalette(false)} commands={[
        ...tabs.map(t => ({ id: `tab-${t.id}`, group: 'ไปที่', label: t.label, hint: t.hint, keywords: t.id, run: () => setActiveTab(t.id as Tab) })),
        ...(unpaidOn ? [{ id: 'unpaid', group: 'เครื่องมือ', label: 'ค้างชำระ', hint: unpaidPeople.length > 0 ? `${unpaidPeople.length} คน` : undefined, keywords: 'ค้าง ค้างชำระ ยังไม่จ่าย หนี้ unpaid', run: () => setShowUnpaid(true) }] : []),
        ...(hofOn && historyOn ? [{ id: 'hof', group: 'เครื่องมือ', label: 'Hall of Fame (หอเกียรติยศ)', keywords: 'hall of fame อันดับ ราชา', run: () => setShowHof(true) }] : []),
        { id: 'theme', group: 'เครื่องมือ', label: 'เลือกธีมสี…', keywords: 'theme สี', run: () => setShowTheme(true) },
        ...THEMES.map(t => ({ id: `theme-${t.id}`, group: 'ธีม', label: `ธีม ${t.label}`, keywords: `theme ${t.id}`, run: () => setTheme(t.id) })),
        { id: 'theme-auto', group: 'ธีม', label: 'ธีมตามโหมดก๊วน (อัตโนมัติ)', keywords: 'theme auto', run: () => setTheme('auto') },
        ...(adminContact ? [{ id: 'contact', group: 'ช่วยเหลือ', label: `ติดต่อแอดมิน (${adminContact.label})`, keywords: 'ติดต่อ แอดมิน admin support', run: () => { window.open(adminContact.href, '_blank', 'noreferrer'); } }] : []),
      ] as Command[]} />}
      {staleVersion !== null && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[600] w-[min(92vw,34rem)] bg-amber-50 border-2 border-amber-300 rounded-2xl shadow-2xl p-4 space-y-2">
          <p className="font-black text-amber-800 text-sm"><Ico i={TriangleAlert} /> มีการแก้ข้อมูลจากอีกเครื่อง/แท็บ</p>
          <p className="text-xs font-semibold text-amber-800/80">ข้อมูลในหน้านี้อาจไม่ใช่ล่าสุด และยังไม่ถูกบันทึกขึ้นระบบ จนกว่าจะเลือกด้านล่าง (ระบบไม่รีเฟรชให้เองแล้ว งานที่กำลังทำอยู่จะไม่หาย)</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => location.reload()} className="px-4 py-2 rounded-xl bg-amber-500 text-white text-sm font-black hover:bg-amber-600 active:scale-95">โหลดข้อมูลล่าสุด</button>
            <button onClick={() => { stateVersionRef.current = staleVersion; staleRef.current = false; setStaleVersion(null); postState(autoSaveStateRef.current as Record<string, unknown>); }}
              className="px-4 py-2 rounded-xl bg-white border border-amber-300 text-amber-800 text-sm font-black hover:bg-amber-100 active:scale-95">บันทึกทับด้วยข้อมูลเครื่องนี้</button>
          </div>
        </div>
      )}
      <AnimatePresence>
        {isInitialLoading && <SplashScreen key="splash" groupName={groupName} />}
      </AnimatePresence>
      {!isInitialLoading && needsName && !isHelper && <GroupNameSetup onSave={onRename} />}
      {!isInitialLoading && !needsName && sessionMode === null && quotaReached && !sessionStartDate && !quotaDismissed && (
        <QuotaBlock message={quotaMessage} onDismiss={() => setQuotaDismissed(true)} onLogout={logout} />
      )}
      {!isInitialLoading && !needsName && sessionMode === null && !(quotaReached && !sessionStartDate && !quotaDismissed) && (
        <ModePicker allowedModes={plan?.plan.modes} initialConfig={modeConfig} onPick={(m, cfg) => { setModeConfig(prev => ({ ...prev, ...cfg })); setSessionMode(m); }} />
      )}

      {/* Next Queue Prompt Overlay */}
      <AnimatePresence>
        {nextQueuePrompt && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center p-4"
          >
            <motion.div className="absolute inset-0 bg-on-surface/50 backdrop-blur-sm" onClick={() => setNextQueuePrompt(null)} />
            <motion.div
              initial={{ y: 60, opacity: 0, scale: 0.95 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 60, opacity: 0, scale: 0.95 }}
              className="relative bg-white rounded-[2rem] p-6 w-full max-w-md shadow-2xl z-10"
            >
              <div className="text-center mb-5">
                <div className="w-14 h-14 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-3">
                  <ListStart size={28} className="text-primary" />
                </div>
                <h3 className="font-headline font-black text-2xl">มีคิวถัดไป!</h3>
                <p className="text-sm text-on-surface/50 mt-1">{nextQueuePrompt.courtName}</p>
              </div>

              {/* Players preview */}
              <div className="bg-background rounded-2xl p-4 mb-5">
                <div className="grid grid-cols-[1fr_auto_1fr] gap-2 items-center">
                  <div className="space-y-1.5">
                    {nextQueuePrompt.slot.teamA.map((p, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className={cn('w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-bold shrink-0', RANK_COLORS[p.rank])}>{rankLabel(p.rank)}</span>
                        <span className="font-bold text-sm truncate">{p.name}</span>
                      </div>
                    ))}
                  </div>
                  <span className="text-on-surface/20 font-black text-xs text-center">VS</span>
                  <div className="space-y-1.5">
                    {nextQueuePrompt.slot.teamB.map((p, i) => (
                      <div key={i} className="flex items-center justify-end gap-2">
                        <span className="font-bold text-sm truncate">{p.name}</span>
                        <span className={cn('w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-bold shrink-0', RANK_COLORS[p.rank])}>{rankLabel(p.rank)}</span>
                      </div>
                    ))}
                  </div>
                </div>
                {nextQueuePrompt.slot.note && (
                  <p className="text-xs text-on-surface/40 text-center mt-2 border-t border-on-surface/5 pt-2">{nextQueuePrompt.slot.note}</p>
                )}
              </div>

              {/* Action buttons */}
              <div className="space-y-2">
                <button
                  onClick={() => confirmNextQueue(nextQueuePrompt.courtId, nextQueuePrompt.slot, nextQueuePrompt.courtId)}
                  className="w-full bg-primary text-white py-4 rounded-2xl font-bold text-base shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-95 transition-all"
                >
                  เริ่มตีที่{nextQueuePrompt.courtName}เลย
                </button>
                {nextQueuePrompt.emptyCourts.filter(c => c.id !== nextQueuePrompt.courtId).map(c => (
                  <button key={c.id}
                    onClick={() => confirmNextQueue(c.id, nextQueuePrompt.slot, nextQueuePrompt.courtId)}
                    className="w-full bg-secondary/10 text-secondary py-3 rounded-2xl font-bold text-sm hover:bg-secondary/20 transition-all"
                  >
                    ย้ายไปตีที่ {c.name} แทน
                  </button>
                ))}
                <button
                  onClick={() => setNextQueuePrompt(null)}
                  className="w-full py-3 rounded-2xl font-bold text-sm text-on-surface/40 hover:bg-on-surface/5 transition-all"
                >
                  ข้ามไปก่อน
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="min-h-screen bg-background flex flex-col lg:flex-row">
        {/* Sidebar */}
        <aside className={cn(
          "hidden lg:flex flex-col fixed left-0 top-0 h-screen bg-primary text-on-primary transition-all duration-300 z-[100] overflow-y-auto overflow-x-hidden [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.25)_transparent]",
          isSidebarCollapsed ? "w-20 p-3" : "w-72 p-5"
        )}>
          <div className={cn("mb-6 flex transition-all", isSidebarCollapsed ? "flex-col items-center gap-3 pt-3" : "items-center gap-3 px-1 pt-5")}>
            <GroupLogo name={groupName} url={logoUrl} className="w-12 h-12 bg-white/15 rounded-2xl text-white italic text-2xl" />
            {!isSidebarCollapsed && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="min-w-0 flex-1">
                <h4 className="font-headline font-black text-xl text-white tracking-tight line-clamp-2 break-words">{groupName}</h4>
                <p className="text-xs font-semibold text-white/60">SmashPang</p>
                {schedule.map((s, i) => <p key={i} className="text-xs font-bold text-white/60">{formatSlot(s)}</p>)}
                {sessionMode && <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-white text-primary text-[11px] font-black"><ModeIcon mode={activeMode} /> โหมด{MODE_LABELS[activeMode]}</span>}
              </motion.div>
            )}
            <button onClick={toggleSidebar}
              title={isSidebarCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'} aria-label={isSidebarCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
              className="w-9 h-9 shrink-0 rounded-xl bg-white/10 text-white hover:bg-white/20 flex items-center justify-center transition-colors">
              {isSidebarCollapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
            </button>
          </div>

          <nav className="flex-1 shrink-0 space-y-1.5" aria-label="เมนูหลัก">
            {tabs.map(item => {
              const on = activeTab === item.id;
              return (
                <button key={item.id} onClick={() => setActiveTab(item.id as Tab)}
                  title={isSidebarCollapsed ? `${item.label} — ${item.hint}` : item.hint}
                  aria-current={on ? 'page' : undefined}
                  className={cn('relative w-full flex items-center rounded-xl transition-all duration-200',
                    isSidebarCollapsed ? "justify-center p-2.5" : "gap-3 px-3 py-2.5",
                    on ? 'bg-white text-primary shadow-md' : 'text-white/75 hover:text-white hover:bg-white/10')}>
                  {on && <span className="absolute -left-3 top-2 bottom-2 w-1.5 rounded-r-full bg-primary-container" />}
                  <span className={cn('w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-colors', on ? 'bg-primary text-white' : 'bg-white/10')}>
                    <item.icon size={21} />
                  </span>
                  {!isSidebarCollapsed && (
                    <span className="flex-1 min-w-0 text-left leading-tight">
                      <span className="block font-headline font-black text-base">{item.label}</span>
                      <span className={cn('block text-[11px] font-semibold truncate', on ? 'text-primary/60' : 'text-white/50')}>{item.hint}</span>
                    </span>
                  )}
                  {!isSidebarCollapsed && TAB_SHORTCUTS[item.id as Tab] && (
                    <span className={cn('text-[10px] font-bold px-1.5 py-0.5 rounded-md border shrink-0',
                      on ? 'border-primary/25 text-primary/60' : 'border-white/25 text-white/50')}>
                      {TAB_SHORTCUTS[item.id as Tab]}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-auto pt-4 border-t border-white/15 space-y-3">
            {!isSidebarCollapsed ? (
              <div className="bg-white/10 p-4 rounded-2xl">
                <p className="text-xs font-bold text-white/70 mb-1">รายรับวันนี้</p>
                <p className="text-2xl font-headline font-black text-white">
                  ฿{(members.reduce((a, m) => a + m.balance, 0) + sumPayments(dayPayments(paymentHistory))).toLocaleString()}
                </p>
              </div>
            ) : (
              <div className="flex justify-center text-white" title="รายรับวันนี้">
                <Banknote size={22} />
              </div>
            )}

            <button onClick={() => setShowManageProducts(true)}
              title={isSidebarCollapsed ? "จัดการสินค้า" : ""}
              className={cn("w-full flex items-center text-white/75 font-semibold text-[15px] hover:bg-white/10 rounded-xl transition-colors",
                isSidebarCollapsed ? "justify-center p-3.5" : "gap-3.5 px-4 py-3")}>
              <ShoppingCart size={20} className="shrink-0" />
              {!isSidebarCollapsed && <span>จัดการสินค้า</span>}
            </button>

            {extraItems.map((it) => (
              <button key={it.key} onClick={it.run} title={isSidebarCollapsed ? it.label : ''}
                className={cn("relative w-full flex items-center text-white/75 font-semibold text-[15px] hover:bg-white/10 rounded-xl transition-colors",
                  isSidebarCollapsed ? "justify-center p-3.5" : "gap-3.5 px-4 py-3")}>
                <it.icon size={20} className="shrink-0" />
                {!isSidebarCollapsed && <span>{it.label}</span>}
                {it.badge > 0 && <span className={cn('min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-black flex items-center justify-center', isSidebarCollapsed ? 'absolute top-1.5 right-1.5' : 'ml-auto')}>{it.badge}</span>}
              </button>
            ))}
            {adminContact && (
              <a href={adminContact.href} target="_blank" rel="noreferrer" title={isSidebarCollapsed ? 'ติดต่อแอดมิน' : ''}
                className={cn("w-full flex items-center text-white/75 font-semibold text-[15px] hover:bg-white/10 rounded-xl transition-colors",
                  isSidebarCollapsed ? "justify-center p-3.5" : "gap-3.5 px-4 py-3")}>
                <Headset size={20} className="shrink-0" />
                {!isSidebarCollapsed && <span>ติดต่อแอดมิน ({adminContact.label})</span>}
              </a>
            )}

            <InstallApp variant="dark" collapsed={isSidebarCollapsed} />

            <button onClick={logout}
              title={isSidebarCollapsed ? "ออกจากระบบ" : ""}
              className={cn("w-full flex items-center text-white/75 font-semibold text-[15px] hover:bg-red-500/30 hover:text-white rounded-xl transition-colors",
                isSidebarCollapsed ? "justify-center p-3.5" : "gap-3.5 px-4 py-3")}>
              <LogOut size={20} className="shrink-0" />
              {!isSidebarCollapsed && <span>ออกจากระบบ</span>}
            </button>


            {/* Cloud Status Indicator */}
            <div className="px-4 pb-5">
              <div className="flex items-center gap-2.5">
                <div className="relative flex items-center justify-center shrink-0">
                  <div className={cn("w-3 h-3 rounded-full transition-all duration-500", isSyncing ? "bg-primary animate-pulse scale-110" : "bg-green-500")} />
                  {isSyncing && <div className="absolute inset-0 w-3 h-3 rounded-full bg-primary animate-ping opacity-40" />}
                </div>
                {!isSidebarCollapsed && (
                  <div className="flex flex-col">
                    <span className={cn("text-[11px] font-semibold transition-colors duration-300", isSyncing ? "text-white" : "text-white/60")}>
                      {isSyncing ? "กำลังซิงค์ข้อมูล..." : "เชื่อมต่อแล้ว"}
                    </span>
                    {lastAutoSave && !isSyncing && (
                      <span className="text-[10px] text-white/40">
                        บันทึกล่าสุด {lastAutoSave.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

          </div>
        </aside>

        {/* Main Container */}
        <div className={cn(
          "flex-1 transition-all duration-300",
          isSidebarCollapsed ? "lg:ml-20" : "lg:ml-72"
        )}>
          {/* Modals */}
          <AddMemberModal
            open={showAddMember}
            onClose={() => setShowAddMember(false)}
            onAdd={addMember}
            existingNames={members.map(m => m.name)}
            rankMemory={rankMemory}
          />
          {!viewingSession && (
            <GettingStarted gid={getGroupId()} ready={!isInitialLoading && !needsName && !isHelper && sessionMode !== null} established={members.length > 0 || gameHistory.length > 0 || paymentHistory.length > 0 || sessionHistory.length > 0} steps={[
              { id: 'members', title: 'เพิ่มสมาชิกที่มาเล่นวันนี้', desc: 'กดปุ่ม "เพิ่มสมาชิก" ที่หน้าหลัก มี 2 วิธี: (1) พิมพ์ชื่อบรรทัดละ 1 คน เพิ่มได้หลายคนพร้อมกัน (2) กดปุ่มเขียว "ลงชื่อจากไลน์" แล้ววางรายชื่อที่ก๊อปจากกลุ่มไลน์ จากนั้นเลือกระดับมือของแต่ละคน ระบบจะจำระดับมือไว้ให้ครั้งหน้า', cta: 'เพิ่มสมาชิกเลย', go: () => { setActiveTab('dashboard'); setImportIsSession(true); setShowImport(true); }, auto: members.length > 0 },
              { id: 'arrange', title: 'จัดคนลงคอร์ทแล้วเริ่มเกม', desc: 'ไปที่ "จัดคอร์ท" เลือกคอร์ท แล้วกด + เลือกผู้เล่นให้ครบ 4 คน (หรือกด "จัดอัตโนมัติ" ให้ระบบจับคู่ให้) แล้วกด "เริ่มเกม" อยากจัดคนตีต่อไปไว้ล่วงหน้าให้กด "เพิ่มคิว"', cta: 'ไปจัดคอร์ท', go: () => setActiveTab('courts'), auto: gameHistory.length > 0 || courts.some(c => c.status === 'active') },
              { id: 'finish', title: 'จบเกมและใส่จำนวนลูก', desc: 'ตีเสร็จกด "จบเกม" ระบบจะคิดค่าสนามและค่าลูกเข้าบิลของแต่ละคนให้เอง ถ้าใส่ผิดแก้ย้อนหลังได้ที่ "เกมที่ผ่านมา" ใต้คอร์ท', cta: 'ไปที่คอร์ท', go: () => setActiveTab('courts'), auto: gameHistory.length > 0 },
              { id: 'pay', title: 'เก็บเงินผู้เล่น', desc: 'ที่หน้าหลัก กดปุ่มรถเข็นของแต่ละคนเพื่อชำระเงิน เลือกเงินสดหรือโอน ติ๊กหลายคนเพื่อจ่ายรวมได้ คนที่ยังไม่จ่ายจะขึ้นเป็น "ค้างชำระ"', cta: 'ไปหน้าหลัก', go: () => setActiveTab('dashboard'), auto: paymentHistory.length > 0 },
              { id: 'endday', title: 'จบวันและสรุปยอด', desc: 'เก็บเงินครบแล้วกด "จบวันและสรุปยอด" ที่หน้าหลัก ระบบจะเก็บสรุปไว้ในหน้า "ประวัติ" และ "สถิติ" ให้ดูย้อนหลัง', cta: 'ไปหน้าหลัก', go: () => setActiveTab('dashboard') },
            ]} />
          )}
          <AddCourtModal open={showAddCourt} onClose={() => setShowAddCourt(false)} onAdd={addCourt} />
          <ManageProductsModal open={showManageProducts} onClose={() => setShowManageProducts(false)} snacks={snacks} onSave={setSnacks} />
          <ImportMembersModal
            open={showImport}
            onClose={() => { setShowImport(false); setImportInitialText(''); }}
            onImport={importMembers}
            rankMemory={rankMemory}
            existingNames={members.map(m => m.name)}
            existingRanks={Object.fromEntries(members.map(m => [m.name.trim().toLowerCase(), m.rank]))}
            capacity={plan?.plan.maxPlayers != null ? { max: plan.plan.maxPlayers, current: members.filter(isTodayPlayer).length } : undefined}
            todayGames={Object.fromEntries(members.filter(isTodayPlayer).map(m => [m.name.trim().toLowerCase(), m.gamesPlayed]))}
            isSessionMode={importIsSession}
            initialText={importInitialText}
          />

          {/* Main Content Area */}
          <main className="p-4 md:p-6 court-texture pb-24 md:pb-6 md:pt-[4.5rem] lg:pt-6 min-h-screen">
            <AnimatePresence mode="wait">
              <motion.div key={activeTab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
                {activeTab === 'dashboard' && (
                  <DashboardTab 
                    groupName={groupName}
                    onNewMember={(n, r) => addMember(n, r, true)}
                    mode={activeMode} modeConfig={modeConfig} courtFeePerPerson={courtFeePerPerson} shuttlePrice={shuttlePrice}
                    onChangeConfig={patch => setModeConfig(prev => ({ ...prev, ...patch }))} onApplySplit={applySplit}
                    onOpenCourt={(id) => { setFocusCourtId(id); setActiveTab('courts'); }}
                    allowedModes={plan?.plan.modes}
                    onSwitchMode={switchMode}
                    profiles={playerProfiles}
                    promptPay={promptPay}
                    onChangePromptPay={setPromptPay}
                    promptPayOn={promptPayOn}
                    onChangeCourtFee={setCourtFeePerPerson}
                    onChangeShuttlePrice={setShuttlePrice}
                    productsOn={productsOn}
                    canEditPromptPay={!isHelper}
                    members={members} courts={courts} snacks={snacks} 
                    paymentHistory={paymentHistory} gameHistory={gameHistory}
                    onUpdateRank={updateMemberRank}
                    onRemoveSnack={removeSnackFromMember}
                    onUpdateSnackPrice={updateSnackPrice}
                    viewingSession={viewingSession && applySettled(viewingSession, settledUnpaid)}
                    onCloseSession={() => setViewingSession(null)}
                    sessionHistory={sessionHistory}
                    onViewSession={(s) => setViewingSession(s)}
                    onProcessPayment={processPayment}
                    quickActions={extraItems}
                    onReOpen={reOpenSession}
                    onPullSession={pullSessionData}
                    isSyncing={isSyncing}
                    onAddCourt={() => setShowAddCourt(true)}
                    isSidebarCollapsed={isSidebarCollapsed}
                    onCheckIn={checkInMember}
                    onRemove={removeFromSession}
                    onResetDay={resetDay}
                    onClearBoard={clearBoard}
                    onUpdateGame={updateGame}
                    onAddSnack={addSnacksToMember}
                    onImportLine={() => { setImportIsSession(true); setShowImport(true); }}
                    sessionStartDate={sessionStartDate}
                  />
                )}
                {activeTab === 'logs' && historyOn && (
                  <LogsTab
                    gameHistory={gameHistory}
                    sessionHistory={sessionHistory}
                    members={members}
                    paymentHistory={paymentHistory}
                    onViewSession={setViewingSession}
                    onActiveTab={setActiveTab}
                    onUpdateGame={updateGame}
                    onPullSession={pullSessionData}
                    profiles={playerProfiles}
                  />
                )}
                {activeTab === 'stats' && historyOn && (
                  <StatsTab
                    groupName={groupName}
                    members={members}
                    gameHistory={gameHistory}
                    sessionHistory={sessionHistory}
                    paymentHistory={paymentHistory}
                    sessionStartDate={sessionStartDate}
                    mode={activeMode}
                    modeConfig={modeConfig}
                    onApplySplit={applySplit}
                    onChangeConfig={patch => setModeConfig(prev => ({ ...prev, ...patch }))}
                    profiles={playerProfiles}
                    onSaveProfile={saveProfile}
                  />
                )}
                {activeTab === 'members' && (
                  <MembersTab
                    members={members}
                    groupName={groupName}
                    gameHistory={gameHistory}
                    sessionHistory={sessionHistory}
                    profiles={playerProfiles}
                    onSaveProfile={saveProfile}
                    searchQuery={searchQuery}
                    onSearch={setSearchQuery}
                    onRemove={removeMember}
                    onAddMember={() => { setImportIsSession(false); setShowAddMember(true); }}
                    onNewMember={(n, r) => addMember(n, r, true)}
                    onImportLine={() => { setImportIsSession(false); setShowImport(true); }}
                    onUpdateRank={updateMemberRank}
                    onUpdateName={updateMemberName}
                    onAddCourt={() => setShowAddCourt(true)}
                    onCheckIn={checkInMember}
                    onCheckOut={checkOutMember}
                    onBulkCheckIn={bulkCheckIn}
                    onBulkRemove={bulkRemove}
                    onBulkUpdateRank={bulkUpdateRank}
                    onMergeMembers={mergeMembers}
                  />
                )}
                {activeTab === 'courts' && (
                  <CourtsTab
                    focusCourtId={focusCourtId}
                    profiles={playerProfiles}
                    members={members} courts={courts} snacks={snacks}
                    searchQuery={searchQuery} gameHistory={gameHistory}
                    onUseQueueSlot={useQueueSlotOnCourt}
                    onAutoMatch={autoMatch} onStartGame={startGame} onResetCourt={resetCourt}
                    onRemovePlayer={removePlayerFromCourt} onAddPlayer={addPlayerToCourt}
                    onNewMember={(n, r) => addMember(n, r, true)}
                    onDeleteCourt={deleteCourt} onAddSnack={addSnacksToMember}
                    onEditGame={editGame} onUndoGame={undoGame} onUpdateCourt={setCourts}
                    minRankFilter={minRankFilter} setMinRankFilter={setMinRankFilter}
                    maxRankFilter={maxRankFilter} setMaxRankFilter={setMaxRankFilter}
                    onAddCourt={() => setShowAddCourt(true)}
                    courtQueues={courtQueues}
                    onAddCourtQueue={addToCourtQueue}
                    onRemoveCourtQueue={removeFromCourtQueue}
                    onUpdateCourtQueue={updateCourtQueueSlot}
                    onMoveCourtQueue={moveCourtQueueSlot}
                    productsOn={productsOn}
                    sessionMode={activeMode}
                    askScore={activeMode === 'fun' || modeConfig.trackScore}
                    shuttleChargePerShuttle={effShuttlePrice}
                  />
                )}
                {activeTab === 'settings' && (
                  <SettingsTab
                    isHelper={isHelper}
                    groupName={groupName}
                    logoUrl={logoUrl}
                    onChangeLogo={onChangeLogo}
                    onRename={onRename}
                    onImportSignups={signupOn ? importSignups : undefined}
                    plan={plan}
                    promptPay={promptPay}
                    onChangePromptPay={promptPayOn ? setPromptPay : undefined}
                    courtFeePerPerson={courtFeePerPerson}
                    setCourtFeePerPerson={setCourtFeePerPerson}
                    shuttlePrice={shuttlePrice}
                    setShuttlePrice={setShuttlePrice}
                    sessionMode={activeMode}
                    setSessionMode={switchMode}
                    modeConfig={modeConfig}
                    setModeConfig={setModeConfig}
                    onSeedMockHistory={seedMockHistory}
                    onResetDay={resetDay}
                    onFactoryReset={factoryReset}
                    rankMemory={rankMemory}
                    rankConfig={rankConfig}
                    onChangeRankConfig={setRankConfig}
                    members={members}
                    onMoveRank={bulkUpdateRank}
                    onLogout={logout}
                    onSwitchGroup={switchGroup}
                    queueUrl={`${window.location.origin}${groupUrl(getGroupId(), '&queue')}`}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* Tablet Nav — md to lg */}
        <nav className="hidden md:flex lg:hidden fixed top-0 left-0 right-0 z-[100] bg-white/95 backdrop-blur-xl border-b border-on-surface/8 shadow-sm h-14 items-center px-4 gap-2">
          {/* Logo */}
          <div className="flex items-center gap-2.5 shrink-0 mr-3">
            <GroupLogo name={groupName} url={logoUrl} className="w-8 h-8 bg-primary rounded-xl text-white italic text-sm shadow-md shadow-primary/25" />
            <span className="font-headline font-black text-base text-on-surface truncate max-w-[10rem]">{groupName}</span>
          </div>

          {/* Tabs */}
          <div className="flex flex-1 gap-1 overflow-x-auto no-scrollbar">
            {mainTabs.map(item => (
              <button key={item.id} onClick={() => setActiveTab(item.id as Tab)}
                className={cn(
                  'flex items-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm transition-all whitespace-nowrap shrink-0',
                  activeTab === item.id
                    ? 'bg-primary/10 text-primary'
                    : 'text-on-surface/50 hover:text-on-surface hover:bg-on-surface/5'
                )}>
                <item.icon size={17} className="shrink-0" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-1 shrink-0 ml-2">
            <button onClick={() => setShowMore(true)}
              className={cn('relative flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all whitespace-nowrap',
                inMenu ? 'bg-primary/10 text-primary' : 'text-on-surface/60 hover:text-primary hover:bg-primary/5')}>
              <Menu size={18} /> {inMenu ? menuTabs.find(t => t.id === activeTab)!.label : 'เมนู'}
              {unpaidOn && unpaidPeople.length > 0 && <span className="w-2 h-2 rounded-full bg-red-500" />}
            </button>
            <div className="flex items-center gap-1.5 px-3 py-2">
              <div className={cn('w-2 h-2 rounded-full', isSyncing ? 'bg-primary animate-pulse' : 'bg-green-500')} />
            </div>
          </div>
        </nav>

        {/* Mobile Nav — below md: 3 ปุ่มหลัก + เมนู ☰ */}
        <nav aria-label="เมนูหลัก" className="md:hidden fixed bottom-0 left-0 w-full bg-white/95 backdrop-blur-xl grid grid-cols-4 gap-1 px-2 pb-6 pt-2 z-50 border-t border-on-surface/8 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
          {mainTabs.map(item => (
            <button key={item.id} onClick={() => setActiveTab(item.id as Tab)} aria-current={activeTab === item.id ? 'page' : undefined}
              className={cn('flex flex-col items-center gap-1 py-2 rounded-2xl transition-all', activeTab === item.id ? 'text-primary bg-primary/10' : 'text-on-surface/55')}>
              <item.icon size={24} />
              <span className="text-xs font-bold whitespace-nowrap">{item.label}</span>
            </button>
          ))}
          <button onClick={() => setShowMore(true)}
            className={cn('relative flex flex-col items-center gap-1 py-2 rounded-2xl transition-all', inMenu ? 'text-primary bg-primary/10' : 'text-on-surface/55')}>
            <Menu size={24} />
            <span className="text-xs font-bold whitespace-nowrap">{inMenu ? menuTabs.find(t => t.id === activeTab)!.label : 'เมนู'}</span>
            {unpaidOn && unpaidPeople.length > 0 && <span className="absolute top-1.5 left-1/2 ml-2.5 w-2.5 h-2.5 rounded-full bg-red-500" />}
          </button>
        </nav>
      </div>
    </>
  );
}

// ── SplashScreen Component ───────────────────────────────────────────────────
function SplashScreen({ groupName }: { groupName: string }) {
  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.8, ease: "easeInOut" }}
      className="fixed inset-0 z-[1000] bg-[#fdfefe] flex flex-col items-center justify-center overflow-hidden px-6"
      style={{ backgroundImage: 'url(/splash-bg.webp)', backgroundSize: 'cover', backgroundPosition: 'center bottom' }}
    >
      <div className="relative flex flex-col items-center w-full max-w-xl text-center">
        <motion.img src="/splash-logo.webp" alt="SmashPang" draggable={false}
          initial={{ y: -12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6 }}
          className="w-48 sm:w-64 h-auto select-none" />

        <motion.img src="/splash-mascot.webp" alt="" draggable={false}
          initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1, y: [0, -8, 0] }}
          transition={{ scale: { duration: 0.7, type: 'spring' }, opacity: { duration: 0.5 }, y: { duration: 2.4, repeat: Infinity, ease: 'easeInOut', delay: 0.7 } }}
          className="h-[34vh] max-h-80 w-auto -mt-2 select-none drop-shadow-xl" />

        <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.5, delay: 0.3 }} className="mt-4 space-y-1.5">
          {groupName && <p className="text-xs font-black text-emerald-600 tracking-widest uppercase">ก๊วน {groupName}</p>}
          <h1 className="font-headline font-black text-3xl sm:text-5xl text-[#0f1f5c] tracking-tight">เตรียมคอร์ทให้พร้อม</h1>
          <p className="text-base sm:text-xl font-semibold text-slate-500">กำลังเชื่อมต่อระบบ รอสักครู่นะ</p>
        </motion.div>

        <div className="mt-8 w-full max-w-[32rem] h-3.5 rounded-full bg-slate-200/80 overflow-hidden relative">
          <motion.div
            initial={{ left: '-40%' }}
            animate={{ left: '100%' }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute top-0 bottom-0 w-2/5 rounded-full bg-gradient-to-r from-transparent via-emerald-400 to-emerald-400"
          />
        </div>

        <p className="mt-5 text-sm sm:text-base font-bold text-[#0f1f5c]">เดี๋ยวก็ได้ลงสนามแล้ว</p>
        <p className="mt-8 text-xs sm:text-sm font-semibold text-slate-400">SmashPang · เล่นด้วยกัน สนุกกว่า</p>
      </div>
    </motion.div>
  );
}
