import type { Sticker, TaskStatus, ThemeMode } from './types';

export interface ThemePalette {
  mode: ThemeMode;
  bgApp: string;
  bgSidebar: string;
  bgHeader: string;
  bgChat: string;
  bgBubble: string;
  bgBubbleDone: string;
  bgBubbleDue: string;
  bgInput: string;
  bgInputField: string;
  bgHover: string;
  bgActive: string;
  bgModal: string;
  borderSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  fgEmerald: string;
  fgAmber: string;
  fgSky: string;
  fgRose: string;
  fgViolet: string;
  surfaceElevated: string;
}

export const DARK_THEME: ThemePalette = {
  mode: 'dark',
  bgApp: '#0b141a',
  bgSidebar: '#111b21',
  bgHeader: '#202c33',
  bgChat: '#0b141a',
  bgBubble: '#1f2c34',
  bgBubbleDone: '#132c27',
  bgBubbleDue: '#2d1b20',
  bgInput: '#202c33',
  bgInputField: '#2a3942',
  bgHover: '#202c33',
  bgActive: '#2a3942',
  bgModal: '#182229',
  borderSubtle: 'rgba(134, 150, 160, 0.2)',
  textPrimary: '#e9edef',
  textSecondary: '#8696a0',
  textMuted: '#667781',
  accent: '#00a884',
  accentHover: '#06cf9c',
  fgEmerald: '#6ee7b7',
  fgAmber: '#fcd34d',
  fgSky: '#7dd3fc',
  fgRose: '#fda4af',
  fgViolet: '#c4b5fd',
  surfaceElevated: 'rgba(0, 0, 0, 0.28)',
};

export const LIGHT_THEME: ThemePalette = {
  mode: 'light',
  bgApp: '#eae6df',
  bgSidebar: '#ffffff',
  bgHeader: '#f0f2f5',
  bgChat: '#efeae2',
  bgBubble: '#ffffff',
  bgBubbleDone: '#e7fce9',
  bgBubbleDue: '#fff1f2',
  bgInput: '#f0f2f5',
  bgInputField: '#ffffff',
  bgHover: '#f5f6f6',
  bgActive: '#e4e8ec',
  bgModal: '#ffffff',
  borderSubtle: 'rgba(15, 23, 42, 0.14)',
  textPrimary: '#111b21',
  textSecondary: '#54656f',
  textMuted: '#667781',
  accent: '#008069',
  accentHover: '#00a884',
  fgEmerald: '#047857',
  fgAmber: '#b45309',
  fgSky: '#0369a1',
  fgRose: '#be123c',
  fgViolet: '#6d28d9',
  surfaceElevated: 'rgba(15, 23, 42, 0.06)',
};

export function getThemePalette(mode: ThemeMode): ThemePalette {
  return mode === 'light' ? LIGHT_THEME : DARK_THEME;
}

export const BUILTIN_STICKERS: Sticker[] = [
  { id: 'priority', emoji: '🔥', label: 'Priority', color: '#ef4444', is_builtin: true },
  { id: 'important', emoji: '⭐', label: 'Important', color: '#f59e0b', is_builtin: true },
  { id: 'bug', emoji: '🐛', label: 'Bug', color: '#ec4899', is_builtin: true },
  { id: 'idea', emoji: '💡', label: 'Idea', color: '#eab308', is_builtin: true },
  { id: 'call', emoji: '📞', label: 'Follow-up', color: '#06b6d4', is_builtin: true },
  { id: 'review', emoji: '👀', label: 'Review', color: '#8b5cf6', is_builtin: true },
  { id: 'goal', emoji: '🎯', label: 'Goal', color: '#10b981', is_builtin: true },
  { id: 'thumbsup', emoji: '👍', label: 'Approved', color: '#3b82f6', is_builtin: true },
  { id: 'shipped', emoji: '🎉', label: 'Shipped', color: '#22c55e', is_builtin: true },
];

export interface StatusMeta {
  id: TaskStatus;
  emoji: string;
  label: string;
  shortLabel: string;
  dotColor: string;
  darkBg: string;
  darkText: string;
  darkBorder: string;
  lightBg: string;
  lightText: string;
  lightBorder: string;
}

export const STATUS_STICKERS: StatusMeta[] = [
  {
    id: 'pending',
    emoji: '⏳',
    label: 'Pending',
    shortLabel: 'Pending',
    dotColor: '#f59e0b',
    darkBg: 'rgba(245, 158, 11, 0.16)',
    darkText: '#fcd34d',
    darkBorder: 'rgba(245, 158, 11, 0.35)',
    lightBg: '#fef3c7',
    lightText: '#92400e',
    lightBorder: '#fcd34d',
  },
  {
    id: 'working',
    emoji: '🔄',
    label: 'Working',
    shortLabel: 'Working',
    dotColor: '#0ea5e9',
    darkBg: 'rgba(14, 165, 233, 0.16)',
    darkText: '#7dd3fc',
    darkBorder: 'rgba(14, 165, 233, 0.35)',
    lightBg: '#e0f2fe',
    lightText: '#075985',
    lightBorder: '#7dd3fc',
  },
  {
    id: 'done',
    emoji: '✅',
    label: 'Done',
    shortLabel: 'Done',
    dotColor: '#10b981',
    darkBg: 'rgba(16, 185, 129, 0.18)',
    darkText: '#6ee7b7',
    darkBorder: 'rgba(16, 185, 129, 0.4)',
    lightBg: '#d1fae5',
    lightText: '#065f46',
    lightBorder: '#6ee7b7',
  },
  {
    id: 'due',
    emoji: '⏰',
    label: 'Due',
    shortLabel: 'Due',
    dotColor: '#f43f5e',
    darkBg: 'rgba(244, 63, 94, 0.18)',
    darkText: '#fda4af',
    darkBorder: 'rgba(244, 63, 94, 0.4)',
    lightBg: '#ffe4e6',
    lightText: '#9f1239',
    lightBorder: '#fda4af',
  },
  {
    id: 'later',
    emoji: '🚧',
    label: 'Later',
    shortLabel: 'Later',
    dotColor: '#8b5cf6',
    darkBg: 'rgba(139, 92, 246, 0.16)',
    darkText: '#c4b5fd',
    darkBorder: 'rgba(139, 92, 246, 0.35)',
    lightBg: '#ede9fe',
    lightText: '#5b21b6',
    lightBorder: '#c4b5fd',
  },
  {
    id: 'not_happened',
    emoji: '❌',
    label: 'Not Happened',
    shortLabel: 'Not Happened',
    dotColor: '#64748b',
    darkBg: 'rgba(100, 116, 139, 0.2)',
    darkText: '#cbd5e1',
    darkBorder: 'rgba(100, 116, 139, 0.4)',
    lightBg: '#e2e8f0',
    lightText: '#334155',
    lightBorder: '#cbd5e1',
  },
  {
    id: 'note',
    emoji: '💬',
    label: 'Note',
    shortLabel: 'Note',
    dotColor: '#14b8a6',
    darkBg: 'rgba(20, 184, 166, 0.16)',
    darkText: '#5eead4',
    darkBorder: 'rgba(20, 184, 166, 0.3)',
    lightBg: '#ccfbf1',
    lightText: '#115e59',
    lightBorder: '#5eead4',
  },
];

export const STATUS_MAP: Record<string, StatusMeta> = Object.fromEntries(
  STATUS_STICKERS.map((s) => [s.id, s])
);

export const CATEGORY_ICONS = ['💼', '🏠', '🚀', '📚', '💰', '🛒', '🛠️', '🎯', '🤝', '🎨', '🧪', '📂'];
export const PROJECT_ICONS = [
  '📁', '🚀', '💼', '🛠️', '📱', '💡', '🎯', '🏠',
  '🛒', '🎨', '📚', '💰', '🔥', '🧪', '🧾', '📥',
];
export const PROJECT_COLORS = [
  '#10b981', '#0ea5e9', '#8b5cf6', '#f59e0b',
  '#ef4444', '#ec4899', '#14b8a6', '#6366f1',
];
export const STICKER_QUICK_EMOJIS = [
  '🔥', '⭐', '🐛', '💡', '📞', '👀', '🎯', '👍',
  '🎉', '⚠️', '❤️', '📌', '💸', '🧠', '🛑', '⚡',
];

export function formatDurationMs(ms?: number | null): string {
  const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function getDateKey(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function formatDateDivider(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const key = getDateKey(iso);
  if (key === getDateKey(today.toISOString())) return 'Today';
  if (key === getDateKey(yesterday.toISOString())) return 'Yesterday';
  return d.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatRemindBadge(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const sameDay = getDateKey(iso) === getDateKey(new Date().toISOString());
  if (sameDay) return `Today ${formatTime(iso)}`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${formatTime(iso)}`;
}

export function reminderPresetIso(preset: string): string | null {
  const now = new Date();
  if (preset === '15m') return new Date(now.getTime() + 15 * 60 * 1000).toISOString();
  if (preset === '1h') return new Date(now.getTime() + 60 * 60 * 1000).toISOString();
  if (preset === '3h') return new Date(now.getTime() + 3 * 60 * 60 * 1000).toISOString();
  if (preset === 'tonight') {
    const t = new Date(now);
    t.setHours(20, 0, 0, 0);
    if (t.getTime() <= now.getTime()) t.setDate(t.getDate() + 1);
    return t.toISOString();
  }
  if (preset === 'tomorrow_9') {
    const t = new Date(now);
    t.setDate(t.getDate() + 1);
    t.setHours(9, 0, 0, 0);
    return t.toISOString();
  }
  return null;
}

export const APP_VERSION = '3.0.0';
