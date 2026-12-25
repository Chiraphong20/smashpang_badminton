import React, { useEffect, useState } from 'react';
import { AuthShell, authField, authPrimary } from './AuthShell';
import { API_BASE, fetchConfig, setUserToken, userApi } from '../lib/api';

const ERRORS: Record<string, string> = {
  invalid_email: 'อีเมลไม่ถูกต้อง (เช่น name@example.com)',
  invalid_username: 'Username ใช้ได้เฉพาะ a-z, 0-9 และ . _ - ยาว 3–20 ตัว',
  username_taken: 'Username นี้ถูกใช้แล้ว ลองชื่ออื่น',
  weak_password: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร',
  email_taken: 'อีเมลนี้สมัครไว้แล้ว ลองเข้าสู่ระบบ',
  wrong_credentials: 'Username/อีเมล หรือรหัสผ่านไม่ถูกต้อง',
  suspended: 'บัญชีนี้ถูกระงับ ติดต่อแอดมิน',
  too_many_attempts: 'ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่',
  invalid_code: 'รหัสไม่ถูกต้อง ลองอีกครั้ง',
  code_expired: 'รหัสหมดอายุหรือยังไม่ได้ขอรหัส — กด "ส่งรหัสใหม่"',
  too_many_codes: 'กรอกผิดหลายครั้งเกินไป — กด "ส่งรหัสใหม่" เพื่อรับรหัสใหม่',
  email_failed: 'ส่งอีเมลไม่สำเร็จ ลองกด "ส่งรหัสใหม่" อีกครั้ง',
  cooldown: 'เพิ่งส่งรหัสไป รอสักครู่แล้วกดใหม่',
  email_disabled: 'ระบบยังไม่เปิดส่งอีเมล ติดต่อแอดมินเพื่อรีเซ็ตรหัสผ่าน',
  missing_identifier: 'กรอก Username หรืออีเมลของบัญชี',
  invalid_phone: 'เบอร์โทรไม่ถูกต้อง (ตัวเลข 9–15 หลัก)',
  password_mismatch: 'รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน',
  oauth_denied: 'ยกเลิกการเข้าสู่ระบบแล้ว',
  oauth_state: 'การเข้าสู่ระบบหมดอายุหรือไม่ถูกต้อง ลองกดใหม่อีกครั้ง',
  oauth_failed: 'เข้าสู่ระบบด้วยช่องทางนี้ไม่สำเร็จ ลองใหม่อีกครั้ง',
  oauth_disabled: 'ช่องทางนี้ยังไม่เปิดใช้งาน',
  network: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้',
};
const err = (code?: string) => ERRORS[code || ''] || 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง';

const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,20}$/;

type Flow = 'login' | 'register';

interface Props {
  notice?: string;
  onBack: () => void;
  onDone: () => void;
}

const field = authField;
const primary = authPrimary;

export function AuthPage({ notice, onBack, onDone }: Props) {
  const [flow, setFlow] = useState<Flow>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [emailOn, setEmailOn] = useState(false);
  const [social, setSocial] = useState({ line: false, facebook: false });
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [info, setInfo] = useState('');
  // ลืมรหัสผ่าน: ขั้น 1 = กรอกบัญชีเพื่อรับรหัสทางอีเมล · ขั้น 2 = กรอกรหัส 6 หลัก + ตั้งรหัสใหม่
  const [forgot, setForgot] = useState<null | 'ask' | 'reset'>(null);
  const [newPw, setNewPw] = useState('');

  const startForgot = () => { setForgot('ask'); setError(''); setInfo(''); setCode(''); setNewPw(''); setPassword(''); };
  const sendReset = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!identifier.trim() || cooldown > 0) return;
    setBusy(true); setError(''); setInfo('');
    const r = await userApi<{ error?: string }>('/auth/forgot', 'POST', { identifier: identifier.trim() });
    setBusy(false);
    if (!r.ok) { setError(err(r.data.error)); return; }
    setForgot('reset'); setCooldown(60);
    setInfo('ถ้าบัญชีนี้มีในระบบ เราส่งรหัส 6 หลักไปที่อีเมลที่สมัครไว้แล้ว (เช็กกล่องสแปมด้วย)');
  };
  const doReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) return;
    if (newPw.length < 6) { setError(ERRORS.weak_password); return; }
    setBusy(true); setError('');
    const r = await userApi<{ token: string; error?: string; left?: number }>('/auth/reset', 'POST', { identifier: identifier.trim(), code, password: newPw });
    setBusy(false);
    if (r.ok) { setUserToken(r.data.token); onDone(); return; }
    setError(r.data.error === 'invalid_code' && typeof r.data.left === 'number' ? `รหัสไม่ถูกต้อง (เหลืออีก ${r.data.left} ครั้ง)` : err(r.data.error));
    setCode('');
  };

  useEffect(() => {
    fetchConfig().then(c => { setEmailOn(c.emailEnabled); setSocial({ line: !!c.lineLogin, facebook: !!c.facebookLogin }); });
    // กลับมาจาก LINE/Facebook แล้วมีข้อผิดพลาด
    const q = new URLSearchParams(window.location.search).get('autherr');
    if (q) { setError(err(q)); window.history.replaceState(null, '', `${window.location.pathname}?account`); }
  }, []);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const switchFlow = (f: Flow) => { setFlow(f); setError(''); setPassword(''); setForgot(null); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (flow === 'register') {
      if (!USERNAME_RE.test(username.trim())) return setError(ERRORS.invalid_username);
      if (password.length < 6) return setError(ERRORS.weak_password);
      if (password !== confirmPw) return setError(ERRORS.password_mismatch);
      setBusy(true);
      const r = await userApi<{ token?: string; error?: string }>('/auth/register', 'POST', { username: username.trim(), password, phone: phone.trim() || undefined });
      setBusy(false);
      if (r.ok && r.data.token) { setUserToken(r.data.token); onDone(); return; }
      setError(err(r.data.error));
    } else {
      if (!identifier.trim() || !password) return;
      setBusy(true);
      const r = await userApi<{ token: string; error?: string }>('/auth/login', 'POST', { identifier: identifier.trim(), password });
      setBusy(false);
      if (r.ok) { setUserToken(r.data.token); onDone(); return; }
      setError(err(r.data.error));
    }
  };

  return (
    <AuthShell
      topLeft={<button onClick={onBack} className="text-sm font-bold text-gray-500 hover:text-gray-900">← หน้าแรก</button>}
      topRight={<>
        {flow === 'login' ? 'ยังไม่มีบัญชี?' : 'มีบัญชีแล้ว?'}{' '}
        <button onClick={() => switchFlow(flow === 'login' ? 'register' : 'login')} className="font-black text-primary hover:underline">
          {flow === 'login' ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ'}
        </button>
      </>}
    >
      {notice && <p className="px-4 py-3 bg-amber-50 text-amber-700 rounded-xl text-sm font-bold">{notice}</p>}

      {forgot ? (
        <form onSubmit={forgot === 'ask' ? sendReset : doReset} className="space-y-6">
          <div className="space-y-2">
            <h2 className="font-headline font-black text-3xl text-gray-900">ลืมรหัสผ่าน</h2>
            <p className="text-gray-500 text-sm">
              {forgot === 'ask' ? 'กรอก Username หรืออีเมลของบัญชี เราจะส่งรหัส 6 หลักไปที่อีเมลที่สมัครไว้ เพื่อให้คุณตั้งรหัสผ่านใหม่' : 'กรอกรหัส 6 หลักจากอีเมล แล้วตั้งรหัสผ่านใหม่'}
            </p>
          </div>
          {forgot === 'ask' ? (
            <input autoFocus className={field} placeholder="Username หรืออีเมล" aria-label="Username หรืออีเมลของบัญชี" value={identifier} onChange={e => setIdentifier(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="username" />
          ) : (
            <div className="space-y-4">
              <input autoFocus className={`${field} text-center text-3xl font-black tracking-[0.5em] pl-[0.5em]`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••" aria-label="รหัส 6 หลักจากอีเมล"
                value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
              <PasswordInput value={newPw} onChange={setNewPw} show={showPw} setShow={setShowPw} placeholder="รหัสผ่านใหม่ (อย่างน้อย 6 ตัว)" autoComplete="new-password" />
            </div>
          )}
          {info && <p className="text-sm font-bold text-emerald-600">{info}</p>}
          {error && <p className="text-sm font-bold text-red-500">{error}</p>}
          <button disabled={busy || (forgot === 'ask' ? !identifier.trim() : code.length !== 6 || newPw.length < 6)} className={`${primary} w-full`}>
            {busy ? 'กำลังดำเนินการ...' : forgot === 'ask' ? 'ส่งรหัสไปที่อีเมล' : 'ตั้งรหัสผ่านใหม่และเข้าสู่ระบบ'}
          </button>
          <div className="flex items-center justify-between text-sm font-bold">
            <button type="button" onClick={() => { setForgot(null); setError(''); setInfo(''); }} className="text-gray-400 hover:text-gray-700">← กลับไปเข้าสู่ระบบ</button>
            {forgot === 'reset' && <button type="button" onClick={() => sendReset()} disabled={cooldown > 0} className="text-primary disabled:text-gray-400">{cooldown > 0 ? `ส่งรหัสใหม่ได้ใน ${cooldown} วินาที` : 'ส่งรหัสใหม่'}</button>}
          </div>
        </form>
      ) : (
      <form onSubmit={submit} className="space-y-6">
        <div className="space-y-2">
          <h2 className="font-headline font-black text-3xl text-gray-900">{flow === 'login' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}</h2>
          <p className="text-gray-500 text-sm">
            {flow === 'login'
              ? 'ใช้ Username พร้อมรหัสผ่าน เพื่อสร้างและจัดการก๊วนของคุณ'
              : 'กรอกแค่ Username กับรหัสผ่าน ใช้งานได้ทันที ไม่ต้องยืนยัน OTP'}
          </p>
        </div>

        {flow === 'login' ? (
          <div className="space-y-4">
            <input autoFocus className={field} placeholder="Username หรืออีเมล" value={identifier} onChange={e => setIdentifier(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="username" />
            <PasswordInput value={password} onChange={setPassword} show={showPw} setShow={setShowPw} placeholder="รหัสผ่าน" autoComplete="current-password" />
            {emailOn && <button type="button" onClick={startForgot} className="text-sm font-bold text-primary hover:underline">ลืมรหัสผ่าน?</button>}
          </div>
        ) : (
          <div className="space-y-4">
            <input autoFocus className={field} placeholder="Username (a-z, 0-9 ยาว 3–20 ตัว)" value={username} onChange={e => setUsername(e.target.value)} autoCapitalize="none" autoCorrect="off" maxLength={20} autoComplete="username" />
            <PasswordInput value={password} onChange={setPassword} show={showPw} setShow={setShowPw} placeholder="รหัสผ่าน (อย่างน้อย 6 ตัว)" autoComplete="new-password" />
            <PasswordInput value={confirmPw} onChange={setConfirmPw} show={showPw} setShow={setShowPw} placeholder="ยืนยันรหัสผ่านอีกครั้ง" autoComplete="new-password" />
            <input className={field} type="tel" inputMode="tel" placeholder="เบอร์โทร (ไม่บังคับ)" value={phone} onChange={e => setPhone(e.target.value)} maxLength={20} autoComplete="tel" />
          </div>
        )}

        {error && <p className="text-sm font-bold text-red-500">{error}</p>}

        <button disabled={busy} className={`${primary} w-full`}>
          {busy ? 'กำลังดำเนินการ...' : flow === 'login' ? 'เข้าสู่ระบบ' : 'สมัครและเริ่มใช้งานฟรี'}
        </button>

        {(social.line || social.facebook) && (
          <div className="space-y-3">
            <div className="flex items-center gap-3 text-xs font-bold text-gray-400"><span className="flex-1 h-px bg-gray-200" />หรือเข้าใช้งานด่วน<span className="flex-1 h-px bg-gray-200" /></div>
            {social.line && (
              <a href={`${API_BASE}/api/auth/line`} className="flex items-center justify-center gap-2.5 w-full py-3.5 rounded-xl bg-[#06C755] text-white font-black hover:brightness-95 transition-all">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff" aria-hidden><path d="M12 2C6.48 2 2 5.64 2 10.1c0 4 3.55 7.35 8.35 7.98.33.07.77.22.88.5.1.25.07.65.03.9l-.14.85c-.04.25-.2.98.86.53 1.06-.45 5.72-3.37 7.8-5.77C21.2 13.4 22 11.85 22 10.1 22 5.64 17.52 2 12 2z"/></svg>
                เข้าสู่ระบบด้วย LINE (1 คลิก)
              </a>
            )}
            {social.facebook && (
              <a href={`${API_BASE}/api/auth/facebook`} className="flex items-center justify-center gap-2.5 w-full py-3.5 rounded-xl bg-[#1877F2] text-white font-black hover:brightness-95 transition-all">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff" aria-hidden><path d="M24 12a12 12 0 1 0-13.9 11.85v-8.38H7.08V12h3.02V9.36c0-3 1.79-4.67 4.53-4.67 1.31 0 2.69.23 2.69.23v2.95h-1.51c-1.49 0-1.96.93-1.96 1.88V12h3.33l-.53 3.47h-2.8v8.38A12 12 0 0 0 24 12z"/></svg>
                เข้าสู่ระบบด้วย Facebook
              </a>
            )}
          </div>
        )}
      </form>
      )}
    </AuthShell>
  );
}

function PasswordInput({ value, onChange, show, setShow, placeholder, autoComplete }: {
  value: string; onChange: (v: string) => void; show: boolean; setShow: (b: boolean) => void; placeholder: string; autoComplete?: string;
}) {
  return (
    <div className="relative">
      <input className={`${field} pr-20`} type={show ? 'text' : 'password'} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} autoComplete={autoComplete} />
      <button type="button" onClick={() => setShow(!show)} className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-black text-gray-400 hover:text-gray-700">
        {show ? 'ซ่อน' : 'แสดง'}
      </button>
    </div>
  );
}
