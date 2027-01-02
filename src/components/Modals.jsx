import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Bell,
  Bookmark,
  Check,
  CheckSquare,
  Cloud,
  Download,
  Eraser,
  HardDrive,
  Image as ImageIcon,
  Info,
  KeyRound,
  Lock,
  Moon,
  NotebookPen,
  RotateCcw,
  Search,
  ShieldCheck,
  Sun,
  Trash2,
  Unlock,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  CATEGORY_ICONS,
  PROJECT_COLORS,
  PROJECT_ICONS,
  STATUS_MAP,
  formatDurationMs,
} from '../lib/constants.js';
import {
  CURRENCIES,
  DEFAULT_HUB_TAB_COLORS,
  HUB_ACCENT_COLOR_IDS,
  HUB_ACCENT_PALETTES,
  HUB_TAB_IDS,
  HUB_TABS_META,
  getHubTabAccent,
  moveHubTabInOrder,
  normalizeDefaultHubTab,
  normalizeHubTabColors,
  normalizeHubTabOrder,
} from '../lib/superFeatures.js';
import {
  checkExactAlarmStatus,
  checkFullScreenAlarmStatus,
  checkOverlayAlarmStatus,
  getDefaultRemindType,
  getNotificationPermissionStatus,
  isNativeApp,
  openExactAlarmSettings,
  openFullScreenAlarmSettings,
  openOemPopupSettings,
  openOverlayAlarmSettings,
  requestNotificationPermission,
  setDefaultRemindType,
} from '../lib/reminders.js';
import { DICTATION_LANGS } from '../lib/transliterate.js';
import { formatBackupStatusText, readBackupPrefs, saveBackupPrefs } from '../lib/backup.js';
import { APP_LOGO_PRESETS, useAppIcon } from '../lib/appIcon.js';
import { ResponsiveModal, ThemedConfirmModal } from './MobileSheet.jsx';

export function CategoryModal({ category, showInAll = true, onSave, onDelete, onClose }) {
  const [name, setName] = useState(category?.name || '');
  const [icon, setIcon] = useState(category?.icon || '📂');
  const [color, setColor] = useState(category?.color || '#10b981');
  const [includeInAll, setIncludeInAll] = useState(Boolean(showInAll));
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({ name: name.trim(), icon, color, showInAll: includeInAll });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ResponsiveModal
        open
        onClose={onClose}
        title={category ? 'Edit Category' : 'Create Category'}
        maxWidthClass="md:max-w-md"
        maxHeightClass="max-h-[90dvh] md:max-h-[85vh]"
        bodyClassName="p-0"
      >
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3 sm:space-y-4">

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Category Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Client Work, Study, Office, Personal"
              autoFocus
              required
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Icon
            </label>
            <div className="grid grid-cols-6 gap-1.5">
              {CATEGORY_ICONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setIcon(em)}
                  style={icon === em ? { borderColor: color, backgroundColor: `${color}26` } : undefined}
                  className={`w-full aspect-square max-w-[44px] rounded-xl text-lg flex items-center justify-center border cursor-pointer ${
                    icon === em
                      ? ''
                      : 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Color
            </label>
            <div className="flex items-center gap-2">
              {PROJECT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Select color ${c}`}
                  style={{ backgroundColor: c }}
                  className={`w-7 h-7 rounded-full cursor-pointer transition ${
                    color === c ? 'ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-modal)]' : ''
                  }`}
                />
              ))}
            </div>
          </div>

          {category && (
            <label className="flex items-start justify-between gap-3 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/45 cursor-pointer">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Show in &quot;All&quot; tab
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  {includeInAll
                    ? 'Projects appear in both All and this category tab'
                    : 'Hidden from All — visible only inside this category tab'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={includeInAll}
                onChange={(e) => setIncludeInAll(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-emerald-500 cursor-pointer shrink-0"
              />
            </label>
          )}
        </div>

          <div className="pt-2 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)]">
            <div>
              {category && onDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-[var(--fg-rose)] text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!name.trim() || saving}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 disabled:opacity-60 disabled:bg-[var(--bg-active)] disabled:text-[var(--text-secondary)] disabled:hover:bg-[var(--bg-active)] disabled:cursor-not-allowed cursor-pointer"
              >
                {saving ? 'Saving...' : category ? 'Save Category' : 'Create Category'}
              </button>
            </div>
          </div>
        </form>
      </ResponsiveModal>
      <ThemedConfirmModal
        open={confirmDeleteOpen}
        title="Delete category?"
        message={`Projects & folders inside "${category?.name || ''}" will remain uncategorized.`}
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={async () => {
          setConfirmDeleteOpen(false);
          await onDelete?.(category);
          onClose();
        }}
      />
    </>
  );
}

const FOLDER_ICONS = ['🔖', '🛍️', '🎬', '🔗', '📌', '🗂️', '💡', '📚', '🎧', '🍔', '✈️', '🏷️', '🎵', '📰', '🏠', '🎯'];

export function ProjectModal({
  project,
  categories = [],
  hiddenCategoryIds = [],
  defaultCategoryId = null,
  showInAll = true,
  isFolder: initialIsFolder = false,
  lockThreadType = false,
  onSave,
  onClearChat,
  onExportChat,
  onToggleArchive,
  onDeleteProject,
  onClose,
}) {
  const [name, setName] = useState(project?.name || '');
  const [description, setDescription] = useState(project?.description || '');
  const [categoryId, setCategoryId] = useState(
    project?.category_id ?? defaultCategoryId ?? ''
  );
  const [isFolder, setIsFolder] = useState(Boolean(initialIsFolder));
  const [icon, setIcon] = useState(project?.icon || (initialIsFolder ? '🔖' : '📁'));
  const [color, setColor] = useState(project?.color || (initialIsFolder ? '#0ea5e9' : '#10b981'));
  const [isPinned, setIsPinned] = useState(Boolean(project?.is_pinned));
  const [includeInAll, setIncludeInAll] = useState(Boolean(showInAll));
  const [saving, setSaving] = useState(false);

  const iconChoices = isFolder ? FOLDER_ICONS : PROJECT_ICONS;
  const parentCategoryHidden =
    !isFolder && Boolean(categoryId) && Array.isArray(hiddenCategoryIds) && hiddenCategoryIds.includes(categoryId);
  const savedCount = project ? (project.message_count ?? project.total_tasks ?? 0) : 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        category_id: categoryId === '' ? null : categoryId,
        icon,
        color,
        is_pinned: isPinned,
        showInAll: includeInAll,
        isFolder,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ResponsiveModal
      open
      onClose={onClose}
      maxWidthClass="md:max-w-md"
      maxHeightClass="max-h-[92dvh] md:max-h-[86vh]"
      bodyClassName="p-0"
      headerIcon={project ? <Info className="w-4 h-4 text-[var(--fg-emerald)]" /> : undefined}
      title={
        project
          ? isFolder
            ? 'Folder Info & Edit'
            : 'Project Info & Edit'
          : isFolder
            ? 'Create New Folder'
            : 'Create New Project'
      }
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-3 sm:space-y-4">

        {project && (
          isFolder ? (
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30">
              <div className="flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-[var(--fg-sky)]" />
                <span className="text-xs font-semibold text-[var(--text-primary)]">Saved Folder</span>
              </div>
              <span className="text-xs font-bold text-[var(--fg-sky)] tabular-nums">
                {savedCount} {savedCount === 1 ? 'saved item' : 'saved items'}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2 p-2.5 rounded-xl bg-[var(--bg-hover)]/60 border border-[var(--border-subtle)] text-center">
              <div>
                <div className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {project.total_tasks || 0}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">Total</div>
              </div>
              <div>
                <div className="text-sm font-bold text-[var(--fg-amber)] tabular-nums">
                  {project.pending_count || 0}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">Active</div>
              </div>
              <div>
                <div className="text-sm font-bold text-[var(--fg-emerald)] tabular-nums">
                  {project.done_count || 0}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">Done</div>
              </div>
              <div>
                <div className="text-sm font-bold text-[var(--fg-sky)] tabular-nums">
                  {project.voice_count || 0}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">Voice</div>
              </div>
            </div>
          )
        )}

        <div className="space-y-3">
          {!lockThreadType && (
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Thread Type
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input-field)]">
                <button
                  type="button"
                  onClick={() => {
                    setIsFolder(false);
                    if (!project) {
                      if (icon === '🔖') setIcon('📁');
                      if (color === '#0ea5e9') setColor('#10b981');
                    }
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    !isFolder
                      ? 'bg-emerald-500 text-slate-950 shadow-xs'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>Task Project</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsFolder(true);
                    if (!project) {
                      if (icon === '📁') setIcon('🔖');
                      if (color === '#10b981') setColor('#0ea5e9');
                    }
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    isFolder
                      ? 'bg-sky-500 text-slate-950 shadow-xs'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  <span>Saved Folder</span>
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              {isFolder ? 'Folder Name' : 'Project Name'}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                isFolder
                  ? 'e.g. Shopping Links, Reels to Watch, Tech Ideas'
                  : 'e.g. Project A, Website Redesign, Client Follow-ups'
              }
              autoFocus
              required
              className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] outline-none ${
                isFolder ? 'focus:border-sky-500' : 'focus:border-emerald-500'
              }`}
            />
          </div>

          {!isFolder && (
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Category
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] outline-none focus:border-emerald-500"
              >
                <option value="">General (No Category)</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.icon} {cat.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Short Note / Description (optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                isFolder
                  ? 'Reels, product links, articles saved for later'
                  : 'What tasks belong in this group?'
              }
              className={`w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] outline-none ${
                isFolder ? 'focus:border-sky-500' : 'focus:border-emerald-500'
              }`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Icon
            </label>
            <div className="grid grid-cols-8 gap-1.5">
              {iconChoices.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setIcon(em)}
                  style={icon === em ? { borderColor: color, backgroundColor: `${color}26` } : undefined}
                  className={`w-full aspect-square rounded-xl text-lg flex items-center justify-center border overflow-hidden cursor-pointer ${
                    icon === em
                      ? ''
                      : 'border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {em === '📁' ? (
                    <img src="/icon.svg?v=2" alt="SelfSpace default" className="w-6 h-6 rounded-md" />
                  ) : (
                    em
                  )}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Accent Color
            </label>
            <div className="flex items-center gap-2">
              {PROJECT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Select color ${c}`}
                  style={{ backgroundColor: c }}
                  className={`w-7 h-7 rounded-full cursor-pointer transition ${
                    color === c ? 'ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-modal)]' : ''
                  }`}
                />
              ))}
            </div>
          </div>

          {!isFolder && (
            <>
              <label
                className={`flex items-start justify-between gap-3 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/45 ${
                  parentCategoryHidden ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Show in &quot;All&quot; tab
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    {parentCategoryHidden
                      ? 'Hidden from All because its category is hidden.'
                      : includeInAll
                        ? 'Visible in both All and its category tab'
                        : 'Hidden from All — visible only inside its category tab'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={parentCategoryHidden ? false : includeInAll}
                  disabled={parentCategoryHidden}
                  onChange={(e) => setIncludeInAll(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-emerald-500 cursor-pointer disabled:cursor-not-allowed shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/45 cursor-pointer">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Pin to top
                </span>
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500 cursor-pointer shrink-0"
                />
              </label>
            </>
          )}
        </div>

        <div className="sticky bottom-0 -mx-4 px-4 sm:mx-0 sm:px-0 pt-2.5 pb-0.5 bg-[var(--bg-modal)] border-t border-[var(--border-subtle)] sm:border-t-0 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim() || saving}
            className={`px-4 py-2 rounded-xl text-xs font-semibold text-slate-950 disabled:opacity-60 disabled:bg-[var(--bg-active)] disabled:text-[var(--text-secondary)] disabled:hover:bg-[var(--bg-active)] disabled:cursor-not-allowed cursor-pointer ${
              isFolder
                ? 'bg-sky-500 hover:bg-sky-400'
                : 'bg-emerald-500 hover:bg-emerald-400'
            }`}
          >
            {saving
              ? 'Saving...'
              : project
                ? isFolder
                  ? 'Save Folder'
                  : 'Save Project'
                : isFolder
                  ? 'Create Folder'
                  : 'Create Project'}
          </button>
        </div>

        {project && (
          <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Chat &amp; Project Actions
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => onExportChat?.(project)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/60 hover:bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-sky-400" />
                <span>Export Chat (.txt)</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onToggleArchive?.(project);
                  onClose();
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/60 hover:bg-[var(--bg-hover)] text-[var(--text-primary)] font-medium cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span>{project.is_archived ? 'Unarchive Project' : 'Archive Project'}</span>
              </button>
              {!isFolder && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await onClearChat?.(project, { onlyDone: true });
                    if (ok) onClose();
                  }}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-[var(--fg-amber)] font-medium cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Clear Done Tasks</span>
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  const ok = await onClearChat?.(project, { onlyDone: false });
                  if (ok) onClose();
                }}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-[var(--fg-amber)] font-semibold cursor-pointer ${
                  isFolder ? 'col-span-2' : ''
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>{isFolder ? 'Clear Folder' : 'Clear Chat'}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={async () => {
                const ok = await onDeleteProject?.(project);
                if (ok) onClose();
              }}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/35 bg-rose-500/15 hover:bg-rose-500/25 text-[var(--fg-rose)] text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isFolder ? 'Delete Folder' : 'Delete Project'}</span>
            </button>
          </div>
        )}
      </form>
    </ResponsiveModal>
  );
}

export function GlobalSearchModal({ projects = [], onSearch, onJumpToProject, onClose }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const trimmed = q.trim().toLowerCase();
  const matchingProjects = trimmed
    ? projects.filter(
        (p) =>
          !p.is_archived &&
          (p.name?.toLowerCase().includes(trimmed) ||
            p.description?.toLowerCase().includes(trimmed))
      )
    : [];

  useEffect(() => {
    let cancelled = false;
    const query = q.trim();
    if (!query) {
      setResults([]);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const list = await onSearch(query);
        if (!cancelled) {
          setResults(list || []);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, onSearch]);

  return (
    <ResponsiveModal
      open
      onClose={onClose}
      title="Search Notes"
      maxWidthClass="md:max-w-xl"
      maxHeightClass="max-h-[90dvh] md:max-h-[78vh]"
      bodyClassName="p-0 flex flex-col min-h-0"
    >
      <div className="flex flex-col flex-1 min-h-0">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-subtle)] shrink-0">
          <Search className="w-4 h-4 text-[var(--fg-emerald)] shrink-0" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search Notes projects, tasks & voice notes..."
            autoFocus
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] outline-none"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ('')}
              aria-label="Clear search"
              className="p-1 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--border-subtle)]">
          {!q.trim() ? (
            <div className="p-6 text-center text-xs text-[var(--text-secondary)]">
              Type a keyword to find any project folder, task, or voice note.
            </div>
          ) : loading && matchingProjects.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--text-secondary)]">Searching...</div>
          ) : matchingProjects.length === 0 && results.length === 0 ? (
            <div className="p-6 text-center text-xs text-[var(--text-secondary)]">
              No matching projects or tasks found for &quot;{q}&quot;.
            </div>
          ) : (
            <>
              {matchingProjects.length > 0 && (
                <div className="p-2 space-y-1 bg-[var(--bg-hover)]/35">
                  <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Projects ({matchingProjects.length})
                  </div>
                  {matchingProjects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onJumpToProject(p.id, null);
                        onClose();
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--bg-hover)] transition flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-base shrink-0">{p.icon || '📁'}</span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {p.name}
                          </div>
                          {p.description && (
                            <div className="text-[11px] text-[var(--text-secondary)] truncate">
                              {p.description}
                            </div>
                          )}
                        </div>
                      </div>
                      {Number(p.pending_count || 0) > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-[var(--fg-emerald)] text-[10px] font-bold tabular-nums shrink-0">
                          {p.pending_count} active
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {results.map((m) => {
                const st = STATUS_MAP[m.status] || STATUS_MAP.pending;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onJumpToProject(m.project_id, m.id);
                      onClose();
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-[var(--bg-hover)] transition flex items-start justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                        <span>{m.project_icon || '📁'}</span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {m.project_name}
                        </span>
                        <span>·</span>
                        <span>
                          {st.emoji} {st.shortLabel}
                        </span>
                      </div>
                      <div className="text-sm text-[var(--text-primary)] line-clamp-2">
                        {m.type === 'voice'
                          ? `🎤 Voice (${formatDurationMs(m.duration_ms)})${m.content ? ` — ${m.content}` : ''}`
                          : m.content || m.attachment_name || 'Attachment'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </>
          )}
        </div>
      </div>
    </ResponsiveModal>
  );
}

export function SettingsModal({
  isCloudConnected,
  authRecord,
  theme,
  hubTabOrder = ['chats', 'saves', 'spend'],
  hubTabColors = DEFAULT_HUB_TAB_COLORS,
  defaultHubTab = 'auto',
  onSaveHubNavPrefs,
  defaultCurrency = '₹',
  onSaveDefaultCurrency,
  dictationLangId = 'en-IN',
  onChangeDictationLang,
  onToggleTheme,
  onOpenWallpaper,
  stickers = [],
  onDeleteSticker,
  onOpenStorage,
  onOpenCloud,
  onSetPassword,
  onChangePassword,
  onRemovePassword,
  onLockNow,
  onExportBackup,
  onExportScopedBackup,
  onBackupAllThreeNow,
  onImportBackup,
  onImportScopedBackup,
  onResetLocalData,
  onClose,
}) {
  const [notifState, setNotifState] = useState(
    isNativeApp()
      ? 'default'
      : typeof Notification !== 'undefined'
        ? Notification.permission
        : 'unsupported'
  );
  const [exactAlarmState, setExactAlarmState] = useState('web');
  const [fullScreenAlarmGranted, setFullScreenAlarmGranted] = useState(true);
  const [overlayAlarmState, setOverlayAlarmState] = useState({ granted: true, isXiaomiOem: false });
  const [defaultRemindMode, setDefaultRemindMode] = useState(() => getDefaultRemindType());
  const [backupMsg, setBackupMsg] = useState('');
  const [backupIsError, setBackupIsError] = useState(false);
  const [importing, setImporting] = useState(false);
  const [backupPrefs, setBackupPrefs] = useState(() => readBackupPrefs());
  const [appIconId, setAppIconId] = useAppIcon();
  const [iconNote, setIconNote] = useState('');
  const importRef = useRef(null);

  useEffect(() => {
    let active = true;
    getNotificationPermissionStatus().then((status) => {
      if (active) setNotifState(status);
    });
    if (isNativeApp()) {
      const refreshAndroidPerms = () => {
        checkExactAlarmStatus().then((status) => {
          if (active) setExactAlarmState(status);
        });
        checkFullScreenAlarmStatus().then((granted) => {
          if (active) setFullScreenAlarmGranted(granted);
        });
        checkOverlayAlarmStatus().then((st) => {
          if (active) setOverlayAlarmState(st);
        });
      };
      refreshAndroidPerms();
      window.addEventListener('focus', refreshAndroidPerms);
      return () => {
        active = false;
        window.removeEventListener('focus', refreshAndroidPerms);
      };
    }
    return () => {
      active = false;
    };
  }, []);

  // Database Login & Password state
  const hasPassword = Boolean(authRecord?.password_hash);
  const [authTab, setAuthTab] = useState('change'); // 'change' | 'remove'
  const [usernameInput, setUsernameInput] = useState(authRecord?.username || 'owner');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [hintInput, setHintInput] = useState(authRecord?.hint || '');
  const [authMsg, setAuthMsg] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const customStickers = stickers.filter((s) => !s.is_builtin);

  const handleEnableNotifications = async () => {
    const res = await requestNotificationPermission();
    setNotifState(res);
    if (isNativeApp()) {
      const alarm = await checkExactAlarmStatus();
      setExactAlarmState(alarm);
    }
  };

  const handleOpenExactAlarm = async () => {
    const res = await openExactAlarmSettings();
    setExactAlarmState(res);
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || importing) return;
    setImporting(true);
    setBackupMsg('');
    setBackupIsError(false);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      if (onImportScopedBackup) {
        const parsed = await onImportScopedBackup(json);
        setBackupIsError(false);
        setBackupMsg(`Restored ${String(parsed?.scope || 'all').toUpperCase()} backup successfully!`);
      } else {
        await onImportBackup(json);
        setBackupIsError(false);
        setBackupMsg('Backup imported successfully!');
      }
    } catch (err) {
      setBackupIsError(true);
      setBackupMsg(err?.message || 'Invalid backup file');
    } finally {
      setImporting(false);
    }
  };

  const handleEnablePasswordSubmit = async (e) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthError('');
    setAuthMsg('');
    if (newPassword.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      await onSetPassword({
        username: usernameInput.trim() || 'owner',
        password: newPassword,
        hint: hintInput.trim(),
      });
      setNewPassword('');
      setConfirmPassword('');
      setAuthMsg('Login password saved to database!');
    } catch (err) {
      setAuthError(err.message || 'Could not save password');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleChangePasswordSubmit = async (e) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthError('');
    setAuthMsg('');
    if (newPassword.length < 6) {
      setAuthError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setAuthError('New passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      await onChangePassword({
        currentPassword,
        username: usernameInput.trim() || 'owner',
        newPassword,
        hint: hintInput.trim(),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setAuthMsg('Database password updated! Other devices will require the new password.');
    } catch (err) {
      setAuthError(err.message || 'Could not change password');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRemovePasswordSubmit = async (e) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthError('');
    setAuthMsg('');
    setAuthBusy(true);
    try {
      await onRemovePassword({ currentPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setAuthMsg('Password lock removed from database.');
    } catch (err) {
      setAuthError(err.message || 'Incorrect current password');
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <ResponsiveModal
      open
      onClose={onClose}
      title="Settings & Backup"
      maxWidthClass="md:max-w-md"
      maxHeightClass="max-h-[92dvh] md:max-h-[88vh]"
      bodyClassName="p-4 sm:p-5 space-y-4"
    >

        {/* Theme & Chat Wallpaper */}
        <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/50 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-[var(--text-primary)]">Theme &amp; Wallpaper</div>
              <div className="text-xs text-[var(--text-secondary)]">
                Dark / Light mode, chat wallpaper, photo &amp; opacity
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-active)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          </div>
          {onOpenWallpaper && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWallpaper();
              }}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/25 text-[var(--fg-emerald)] text-xs font-semibold cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Customize Chat Wallpaper &amp; Opacity</span>
            </button>
          )}
        </div>

        {/* Navigation Order, Section Colors & Startup Tab */}
        {(() => {
          const orderedTabs = normalizeHubTabOrder(hubTabOrder);
          const normColors = normalizeHubTabColors(hubTabColors);
          const normDefault = normalizeDefaultHubTab(defaultHubTab);
          const isDefaultOrder = orderedTabs.every((id, i) => id === HUB_TAB_IDS[i]);
          const isDefaultColors =
            normColors.chats === DEFAULT_HUB_TAB_COLORS.chats &&
            normColors.saves === DEFAULT_HUB_TAB_COLORS.saves &&
            normColors.spend === DEFAULT_HUB_TAB_COLORS.spend;
          const isLightTheme = theme === 'light';
          const iconMap = {
            chats: NotebookPen,
            saves: Bookmark,
            spend: Wallet,
          };
          return (
            <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/50 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                    <ArrowLeftRight className="w-4 h-4 text-[var(--fg-emerald)] shrink-0" />
                    <span>Navigation, Colors &amp; Startup Tab</span>
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Reorder tabs, customize Notes / Saves / Spend colors &amp; startup view
                  </div>
                </div>
                {(!isDefaultOrder || !isDefaultColors || normDefault !== 'auto') && (
                  <button
                    type="button"
                    onClick={() =>
                      onSaveHubNavPrefs?.({
                        hubTabOrder: [...HUB_TAB_IDS],
                        hubTabColors: { ...DEFAULT_HUB_TAB_COLORS },
                        defaultHubTab: 'auto',
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-active)] text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {orderedTabs.map((id, idx) => {
                  const meta = HUB_TABS_META[id];
                  const Icon = iconMap[id];
                  const accent = getHubTabAccent(id, normColors, isLightTheme);
                  return (
                    <div
                      key={id}
                      className="px-2.5 py-2 rounded-xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[11px] font-bold text-[var(--text-muted)] w-4 tabular-nums">
                            {idx + 1}.
                          </span>
                          <Icon style={{ color: accent.fg }} className="w-4 h-4 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                              {meta.label}
                            </div>
                            <div className="text-[10.5px] text-[var(--text-muted)] truncate">
                              {meta.shortDesc}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              onSaveHubNavPrefs?.({
                                hubTabOrder: moveHubTabInOrder(orderedTabs, id, -1),
                              })
                            }
                            aria-label={`Move ${meta.label} up`}
                            className="p-1.5 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-[var(--text-primary)] disabled:opacity-25 cursor-pointer disabled:cursor-default"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === orderedTabs.length - 1}
                            onClick={() =>
                              onSaveHubNavPrefs?.({
                                hubTabOrder: moveHubTabInOrder(orderedTabs, id, 1),
                              })
                            }
                            aria-label={`Move ${meta.label} down`}
                            className="p-1.5 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-[var(--text-primary)] disabled:opacity-25 cursor-pointer disabled:cursor-default"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pl-6 gap-2">
                        <span className="text-[10.5px] font-semibold text-[var(--text-muted)]">
                          Color: <span style={{ color: accent.fg }}>{accent.label}</span>
                        </span>
                        <div className="flex items-center gap-1.5">
                          {HUB_ACCENT_COLOR_IDS.map((cid) => {
                            const sw = HUB_ACCENT_PALETTES[cid];
                            const selected = normColors[id] === cid;
                            return (
                              <button
                                key={cid}
                                type="button"
                                onClick={() =>
                                  onSaveHubNavPrefs?.({
                                    hubTabColors: { ...normColors, [id]: cid },
                                  })
                                }
                                aria-label={`Set ${meta.label} color to ${sw.label}`}
                                style={{
                                  backgroundColor: isLightTheme ? sw.solidLight : sw.hex,
                                  color: isLightTheme ? sw.onSolidLight : sw.onSolid,
                                }}
                                className={`w-5 h-5 rounded-full flex items-center justify-center cursor-pointer transition ${
                                  selected
                                    ? 'ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-sidebar)] scale-105'
                                    : 'opacity-85 hover:opacity-100'
                                }`}
                              >
                                {selected && <Check className="w-3 h-3 stroke-[3]" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1.5 pt-0.5">
                <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Open First When SelfSpace Starts
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'auto', label: `1st Tab (${HUB_TABS_META[orderedTabs[0]].label})` },
                    { id: 'chats', label: 'Notes' },
                    { id: 'saves', label: 'Saves' },
                    { id: 'spend', label: 'Spend' },
                  ].map((opt) => {
                    const active = normDefault === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSaveHubNavPrefs?.({ defaultHubTab: opt.id })}
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer transition ${
                          active
                            ? 'bg-emerald-500/20 border-emerald-500/60 text-[var(--fg-emerald)]'
                            : 'bg-[var(--bg-sidebar)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Default Currency (moved out of Spend) */}
        <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/50 space-y-2.5">
          <div>
            <div className="text-sm font-medium text-[var(--text-primary)]">Default Currency</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Used across Spend, Stats, Accounts &amp; Excel/CSV imports
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { sym: '₹', name: 'INR' },
              { sym: '$', name: 'USD' },
              { sym: '€', name: 'EUR' },
            ].map(({ sym, name }) => {
              const active = defaultCurrency === sym;
              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => onSaveDefaultCurrency?.(sym)}
                  className={`py-2.5 rounded-xl border text-xs font-bold cursor-pointer transition flex items-center justify-center gap-1.5 ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-500/60 text-[var(--fg-emerald)]'
                      : 'bg-[var(--bg-sidebar)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="text-base">{sym}</span>
                  <span>{name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Voice Dictation Language (only shown when SpeechRecognition is supported) */}
        {typeof window !== 'undefined' &&
          Boolean(window.SpeechRecognition || window.webkitSpeechRecognition) && (
            <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/50 space-y-2">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                  <span>Voice Dictation Language</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[var(--text-secondary)] font-semibold uppercase tracking-wide">
                    Beta
                  </span>
                </div>
                <div className="text-xs text-[var(--text-secondary)]">
                  Speech-to-text language used by live dictation (direct voice recording works in any language)
                </div>
              </div>
              <select
                value={dictationLangId}
                onChange={(e) => onChangeDictationLang?.(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500 cursor-pointer"
              >
                {DICTATION_LANGS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.fullLabel}
                  </option>
                ))}
              </select>
            </div>
          )}

        {/* Default Reminder Alert Mode */}
        <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/50 space-y-2">
          <div className="text-sm font-medium text-[var(--text-primary)]">
            Default Reminder Alert
          </div>
          <div className={`grid gap-1.5 ${isNativeApp() ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {[
              { id: 'in_app', label: 'In-App Only' },
              { id: 'notification', label: 'Notification' },
              ...(isNativeApp() ? [{ id: 'alarm', label: 'Lock Alarm' }] : []),
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setDefaultRemindMode(opt.id);
                  setDefaultRemindType(opt.id);
                }}
                className={`py-2 rounded-xl border text-[11px] font-bold cursor-pointer transition ${
                  defaultRemindMode === opt.id
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-[var(--fg-emerald)]'
                    : 'bg-[var(--bg-input-field)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Notifications & Android Alarms */}
        <div className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/50 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-[var(--text-primary)]">Reminder Alerts</div>
              <div className="text-xs text-[var(--text-secondary)]">
                {notifState === 'granted'
                  ? isNativeApp()
                    ? 'Android notifications & alarm channel enabled'
                    : 'Desktop/mobile browser notifications enabled'
                  : notifState === 'denied'
                    ? 'Blocked in system settings (in-app banner still works)'
                    : 'Enable OS alerts when task reminders fire'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleEnableNotifications}
              disabled={notifState === 'granted' || notifState === 'unsupported'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-[var(--fg-amber)] text-xs font-semibold disabled:opacity-60 cursor-pointer shrink-0"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{notifState === 'granted' ? 'Enabled' : 'Enable'}</span>
            </button>
          </div>

          {isNativeApp() && (
            <>
              <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    Exact Alarm Access (Android)
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    {exactAlarmState === 'granted'
                      ? 'Granted — fires on exact minute even when app is closed'
                      : 'Allow Alarms & reminders so battery saver never delays alerts'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleOpenExactAlarm}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0 ${
                    exactAlarmState === 'granted'
                      ? 'bg-emerald-500/20 text-[var(--fg-emerald)]'
                      : 'bg-amber-500/20 hover:bg-amber-500/30 text-[var(--fg-amber)]'
                  }`}
                >
                  {exactAlarmState === 'granted' ? 'Exact On' : 'Configure'}
                </button>
              </div>

              <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    Lock-Screen Full-Screen Alarm
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    {fullScreenAlarmGranted
                      ? 'Allowed — alarm pops up automatically over your lock screen'
                      : 'Required on Android 14+ so Alarm mode opens over your lock screen'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openFullScreenAlarmSettings()}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0 ${
                    fullScreenAlarmGranted
                      ? 'bg-emerald-500/20 text-[var(--fg-emerald)]'
                      : 'bg-amber-500/20 hover:bg-amber-500/30 text-[var(--fg-amber)]'
                  }`}
                >
                  {fullScreenAlarmGranted ? 'Allowed' : 'Allow'}
                </button>
              </div>

              <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    Auto-Open Alarm Over Any Screen
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    {overlayAlarmState.granted
                      ? 'Allowed — alarm opens automatically even when phone is unlocked'
                      : 'Allow "Display over other apps" so Alarm opens automatically without tapping'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openOverlayAlarmSettings()}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0 ${
                    overlayAlarmState.granted
                      ? 'bg-emerald-500/20 text-[var(--fg-emerald)]'
                      : 'bg-amber-500/20 hover:bg-amber-500/30 text-[var(--fg-amber)]'
                  }`}
                >
                  {overlayAlarmState.granted ? 'Allowed' : 'Allow'}
                </button>
              </div>

              {overlayAlarmState.isXiaomiOem && (
                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-[var(--text-primary)]">
                      Xiaomi / HyperOS Pop-up Permissions
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      Enable &quot;Show on Lock screen&quot; &amp; &quot;Display pop-up windows in background&quot;
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openOemPopupSettings()}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0 bg-sky-500/20 hover:bg-sky-500/30 text-[var(--fg-sky)]"
                  >
                    Open
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Storage Analyzer shortcut */}
        <div className="flex items-center justify-between p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/50">
          <div>
            <div className="text-sm font-medium text-[var(--text-primary)]">Storage Analyzer</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Inspect &amp; clean voice notes and attachments by project or category
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenStorage?.();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-[var(--fg-emerald)] text-xs font-semibold cursor-pointer"
          >
            <HardDrive className="w-4 h-4" />
            Manage
          </button>
        </div>

        {/* Personal Cloud Setup shortcut */}
        <div className="flex items-center justify-between p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/50">
          <div>
            <div className="text-sm font-medium text-[var(--text-primary)]">Personal Supabase Cloud</div>
            <div className="text-xs text-[var(--text-secondary)]">
              {isCloudConnected
                ? 'Connected — open QR code or dashboard links'
                : 'Using Local IndexedDB — connect free cloud sync'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCloud();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-[var(--fg-sky)] text-xs font-semibold cursor-pointer"
          >
            <Cloud className="w-4 h-4" />
            {isCloudConnected ? 'Manage' : 'Connect'}
          </button>
        </div>

        {/* Database Login & Change Password */}
        <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)]/50 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {hasPassword ? (
                <ShieldCheck className="w-4 h-4 text-[var(--fg-emerald)]" />
              ) : (
                <KeyRound className="w-4 h-4 text-[var(--fg-sky)]" />
              )}
              <div>
                <div className="text-sm font-medium text-[var(--text-primary)]">
                  {isCloudConnected ? 'Database Login & Password' : 'App Lock Password'}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {hasPassword
                    ? isCloudConnected
                      ? `Protected (@${authRecord.username}) in Supabase app_auth`
                      : `Protected (@${authRecord.username}) locally on this browser`
                    : isCloudConnected
                      ? 'Set a login password stored inside your database'
                      : 'Protect SelfSpace on this browser with a password'}
                </div>
              </div>
            </div>

            {hasPassword && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLockNow?.();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-[var(--fg-amber)] text-xs font-semibold cursor-pointer"
              >
                <Lock className="w-3 h-3" />
                Lock Now
              </button>
            )}
          </div>

          {!hasPassword ? (
            <form onSubmit={handleEnablePasswordSubmit} className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-medium text-[var(--text-muted)] mb-0.5">
                    Username
                  </label>
                  <input
                    type="text"
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="e.g. aniket"
                    required
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-[var(--text-muted)] mb-0.5">
                    Password Hint (optional)
                  </label>
                  <input
                    type="text"
                    value={hintInput}
                    onChange={(e) => setHintInput(e.target.value)}
                    placeholder="Optional hint"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  required
                  minLength={6}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm password"
                  required
                  minLength={6}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {authBusy ? 'Saving...' : 'Enable Login Password'}
              </button>
            </form>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('change');
                    setAuthError('');
                    setAuthMsg('');
                  }}
                  className={`py-1 rounded-md font-semibold cursor-pointer ${
                    authTab === 'change'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Change Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('remove');
                    setAuthError('');
                    setAuthMsg('');
                  }}
                  className={`py-1 rounded-md font-semibold cursor-pointer ${
                    authTab === 'remove'
                      ? 'bg-rose-500/80 text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Remove Lock
                </button>
              </div>

              {authTab === 'change' ? (
                <form onSubmit={handleChangePasswordSubmit} className="space-y-2">
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    required
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      placeholder="Username"
                      required
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                    />
                    <input
                      type="text"
                      value={hintInput}
                      onChange={(e) => setHintInput(e.target.value)}
                      placeholder="Hint (optional)"
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (min 6 chars)"
                      required
                      minLength={6}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                    />
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm new password"
                      required
                      minLength={6}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {authBusy ? 'Updating...' : 'Update Password in Database'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRemovePasswordSubmit} className="space-y-2">
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password to remove lock"
                    required
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-rose-500"
                  />
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full py-1.5 rounded-lg bg-rose-500/80 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>{authBusy ? 'Removing...' : 'Remove Password Lock'}</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {authError && <div className="text-xs text-[var(--fg-rose)]">{authError}</div>}
          {authMsg && <div className="text-xs text-[var(--fg-emerald)]">{authMsg}</div>}
        </div>

        {/* Custom Stickers */}
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Your Custom Stickers ({customStickers.length})
          </div>
          {customStickers.length === 0 ? (
            <div className="text-xs text-[var(--text-muted)]">
              Create custom stickers right from any card&apos;s + reaction picker.
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {customStickers.map((st) => (
                <div
                  key={st.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-hover)] text-xs"
                >
                  <span>{st.emoji}</span>
                  <span>{st.label}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteSticker(st.id)}
                    className="text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                    aria-label={`Delete sticker ${st.label}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* App Logo & Favicon (This Device Only) */}
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
          <div>
            <div className="text-xs font-bold text-[var(--text-primary)]">
              App Logo &amp; Favicon (This Device Only)
            </div>
            <div className="text-[10.5px] text-[var(--text-muted)]">
              Changes your header logo &amp; browser tab icon here. Not synced to cloud.
            </div>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {APP_LOGO_PRESETS.map((preset) => {
              const active = appIconId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setAppIconId(preset.id);
                    setIconNote(`Logo updated to ${preset.label} on this device.`);
                  }}
                  aria-pressed={active}
                  className={`relative flex flex-col items-center gap-1.5 p-2 rounded-xl border transition cursor-pointer ${
                    active
                      ? 'bg-emerald-500/15 border-emerald-500 text-[var(--fg-emerald)]'
                      : 'bg-[var(--bg-input-field)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="relative">
                    <img
                      src={preset.src}
                      alt={preset.label}
                      className="w-11 h-11 rounded-xl border border-white/10 object-cover"
                    />
                    {active && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-emerald-950 flex items-center justify-center shadow">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] font-bold leading-none">{preset.label}</span>
                  <span className="text-[9.5px] text-[var(--text-muted)] leading-tight text-center">
                    {preset.desc}
                  </span>
                </button>
              );
            })}
          </div>
          {iconNote && (
            <div className="text-[10.5px] text-[var(--fg-emerald)] font-medium">{iconNote}</div>
          )}
        </div>

        {/* Backups & Weekly Auto-Backup */}
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-[var(--text-primary)]">
                Backups &amp; Weekly Auto-Backup
              </div>
              <div className="text-[10.5px] text-[var(--text-muted)]">
                Format: <strong>.json</strong> — separate files for Notes, Saves &amp; Spend.
              </div>
            </div>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFile}
            />
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              disabled={importing}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-active)] hover:bg-sky-500/20 text-xs font-semibold text-[var(--fg-sky)] disabled:opacity-50 cursor-pointer shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              {importing ? 'Restoring...' : 'Restore'}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {[
              { id: 'notes', label: 'Notes', cls: 'text-[var(--fg-emerald)] hover:bg-emerald-500/15 border-emerald-500/30' },
              { id: 'saves', label: 'Saves', cls: 'text-[var(--fg-sky)] hover:bg-sky-500/15 border-sky-500/30' },
              { id: 'spend', label: 'Spend', cls: 'text-[var(--fg-amber)] hover:bg-amber-500/15 border-amber-500/30' },
              { id: 'all', label: 'All', cls: 'text-[var(--text-primary)] hover:bg-[var(--bg-active)] border-[var(--border-subtle)]' },
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={async () => {
                  try {
                    const fn = onExportScopedBackup ? await onExportScopedBackup(b.id) : await onExportBackup();
                    setBackupIsError(false);
                    setBackupMsg(`Downloaded ${fn || `${b.label} backup`}`);
                  } catch (err) {
                    setBackupIsError(true);
                    setBackupMsg(err?.message || 'Backup failed.');
                  }
                }}
                className={`inline-flex items-center justify-center gap-1 py-2 rounded-xl border bg-[var(--bg-input-field)] text-[11px] font-bold cursor-pointer transition ${b.cls}`}
              >
                <Download className="w-3 h-3 shrink-0" />
                <span>{b.label}</span>
              </button>
            ))}
          </div>
          <div className="text-[10px] text-[var(--text-muted)]">
            Excel / CSV import &amp; export (Spend only) is inside <strong>Spend → More</strong>.
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input-field)]/70 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-[var(--text-primary)]">
                  Weekly Auto-Backup (All 3 separate)
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">
                  {formatBackupStatusText(backupPrefs.lastBackupAt, backupPrefs.enabled)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = { ...backupPrefs, enabled: !backupPrefs.enabled };
                  setBackupPrefs(next);
                  saveBackupPrefs(next);
                }}
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold cursor-pointer shrink-0 ${
                  backupPrefs.enabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                }`}
              >
                {backupPrefs.enabled ? 'ON' : 'OFF'}
              </button>
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  const files = onBackupAllThreeNow ? await onBackupAllThreeNow() : [];
                  const updated = readBackupPrefs();
                  setBackupPrefs(updated);
                  setBackupIsError(false);
                  setBackupMsg(`Saved ${files.length || 3} separate backup files.`);
                } catch (err) {
                  setBackupIsError(true);
                  setBackupMsg(err?.message || 'Could not create backups.');
                }
              }}
              className="w-full py-1.5 rounded-lg bg-[var(--bg-active)] hover:bg-emerald-500/20 text-[11px] font-bold text-[var(--fg-emerald)] cursor-pointer"
            >
              Backup All 3 Now (Notes · Saves · Spend)
            </button>
          </div>
          {backupMsg && (
            <div className={`text-xs ${backupIsError ? 'text-[var(--fg-rose)]' : 'text-[var(--fg-emerald)]'}`}>
              {backupMsg}
            </div>
          )}
          {!isCloudConnected && onResetLocalData && (
            <div className="pt-2 flex items-center justify-between border-t border-[var(--border-subtle)]">
              <span className="text-[11px] text-[var(--text-muted)]">
                Start fresh in this browser
              </span>
              <button
                type="button"
                onClick={onResetLocalData}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-[var(--fg-rose)] text-xs font-medium cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset Local Data
              </button>
            </div>
          )}
        </div>

        <div className="text-center text-[11px] text-[var(--text-muted)] pt-1">
          SelfSpace v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '3.0.0'}
        </div>
    </ResponsiveModal>
  );
}
