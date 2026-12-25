// ธีมสี 10 แบบ — เก็บการเลือกไว้ที่เครื่อง (localStorage) 'auto' = สีตามโหมดก๊วนวันนี้
export interface Theme { id: string; label: string; primary: string; container: string }
export const THEMES: Theme[] = [
  { id: 'navy', label: 'กรมท่า', primary: '#1b2a6b', container: '#7ac70c' },
  { id: 'ocean', label: 'ทะเลฟ้า', primary: '#0369a1', container: '#38bdf8' },
  { id: 'emerald', label: 'เขียวมรกต', primary: '#047857', container: '#34d399' },
  { id: 'sunset', label: 'ส้มพระอาทิตย์', primary: '#c2410c', container: '#fb923c' },
  { id: 'rose', label: 'ชมพูกุหลาบ', primary: '#be185d', container: '#f472b6' },
  { id: 'violet', label: 'ม่วงอเมทิสต์', primary: '#5b21b6', container: '#a78bfa' },
  { id: 'teal', label: 'เขียวน้ำทะเล', primary: '#0f766e', container: '#2dd4bf' },
  { id: 'crimson', label: 'แดงเข้ม', primary: '#b91c1c', container: '#f87171' },
  { id: 'gold', label: 'ทองอำพัน', primary: '#a16207', container: '#facc15' },
  { id: 'slate', label: 'เทาสเลท', primary: '#334155', container: '#94a3b8' },
];
const KEY = 'sp_theme';
export const getTheme = (): string => { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } };
export function applyTheme(id: string) {
  const root = document.documentElement;
  if (id === 'auto' || !THEMES.some(t => t.id === id)) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', id);
}
export function setTheme(id: string) {
  try { if (id === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, id); } catch { /* ignore */ }
  applyTheme(id);
}
