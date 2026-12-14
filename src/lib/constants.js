export const STATUS_STICKERS = [
  {
    id: 'pending',
    emoji: '⏳',
    label: 'Pending',
    shortLabel: 'Pending',
    bgClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35 hover:bg-amber-500/25',
    lightBgClass: 'bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200',
    dotColor: '#f59e0b',
  },
  {
    id: 'working',
    emoji: '🔄',
    label: 'Working',
    shortLabel: 'Working',
    bgClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35 hover:bg-sky-500/25',
    lightBgClass: 'bg-sky-100 text-sky-800 border-sky-300 hover:bg-sky-200',
    dotColor: '#0ea5e9',
  },
  {
    id: 'done',
    emoji: '✅',
    label: 'Done',
    shortLabel: 'Done',
    bgClass: 'bg-emerald-500/18 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/28',
    lightBgClass: 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200',
    dotColor: '#10b981',
  },
  {
    id: 'due',
    emoji: '⏰',
    label: 'Due',
    shortLabel: 'Due',
    bgClass: 'bg-rose-500/18 text-rose-300 border-rose-500/40 hover:bg-rose-500/28',
    lightBgClass: 'bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-200',
    dotColor: '#f43f5e',
  },
  {
    id: 'later',
    emoji: '🚧',
    label: 'Later',
    shortLabel: 'Later',
    bgClass: 'bg-violet-500/15 text-violet-300 border-violet-500/35 hover:bg-violet-500/25',
    lightBgClass: 'bg-violet-100 text-violet-800 border-violet-300 hover:bg-violet-200',
    dotColor: '#8b5cf6',
  },
  {
    id: 'not_happened',
    emoji: '❌',
    label: 'Not Happened',
    shortLabel: 'Not Happened',
    bgClass: 'bg-slate-500/20 text-slate-300 border-slate-500/40 hover:bg-slate-500/30',
    lightBgClass: 'bg-slate-200 text-slate-700 border-slate-300 hover:bg-slate-300',
    dotColor: '#64748b',
  },
  {
    id: 'note',
    emoji: '💬',
    label: 'Note',
    shortLabel: 'Note',
    bgClass: 'bg-teal-500/15 text-teal-300 border-teal-500/30 hover:bg-teal-500/25',
    lightBgClass: 'bg-teal-100 text-teal-800 border-teal-300 hover:bg-teal-200',
    dotColor: '#14b8a6',
  },
];

export const STATUS_MAP = Object.fromEntries(STATUS_STICKERS.map((s) => [s.id, s]));

export const CATEGORY_ICONS = [
  '💼', '🏠', '🚀', '📚', '💰', '🛒', '🛠️', '🎯', '🤝', '🎨', '🧪', '📂',
];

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

export function formatDurationMs(ms) {
  const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function getDateKey(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function formatDateDivider(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  const key = getDateKey(iso);
  if (key === getDateKey(today.toISOString())) return 'Today';
  if (key === getDateKey(yesterday.toISOString())) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function todayIsoDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function offsetIsoDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function isOverdueDate(dueAt, status) {
  if (!dueAt || status === 'done' || status === 'not_happened' || status === 'note') return false;
  return dueAt < todayIsoDate();
}

export function formatDueLabel(dueAt) {
  if (!dueAt) return '';
  if (dueAt === todayIsoDate()) return 'Today';
  if (dueAt === offsetIsoDate(1)) return 'Tomorrow';
  const d = new Date(`${dueAt}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dueAt;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function reminderPresetIso(preset) {
  const now = new Date();
  if (preset === '15m') {
    return new Date(now.getTime() + 15 * 60 * 1000).toISOString();
  }
  if (preset === '1h') {
    return new Date(now.getTime() + 60 * 60 * 1000).toISOString();
  }
  if (preset === 'today6pm') {
    const d = new Date();
    d.setHours(18, 0, 0, 0);
    if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
    return d.toISOString();
  }
  if (preset === 'tomorrow9am') {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    return d.toISOString();
  }
  return null;
}

export function toLocalDateTimeInputValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

export function formatRemindAt(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const key = getDateKey(iso);
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (key === todayIsoDate()) return `Today ${timeStr}`;
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (key === getDateKey(tomorrow.toISOString())) return `Tomorrow ${timeStr}`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${timeStr}`;
}

export function isReminderDue(remindAt, status) {
  if (!remindAt || status === 'done' || status === 'not_happened') return false;
  const t = new Date(remindAt).getTime();
  return Number.isFinite(t) && t <= Date.now();
}
