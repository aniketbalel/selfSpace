import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Download,
  Edit2,
  Eraser,
  Image as ImageIcon,
  Mic,
  MoreVertical,
  Pin,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateDivider, getDateKey } from '../lib/constants.js';
import ChatComposer from './ChatComposer.jsx';
import ChatWallpaperLayer from './ChatWallpaperLayer.jsx';
import MessageCard from './MessageCard.jsx';
import { MobileActionSheet, ThemedConfirmModal } from './MobileSheet.jsx';
import StatusIcon from './StatusIcon.jsx';

const FILTER_CHIPS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'working', label: 'Working' },
  { id: 'due', label: 'Due' },
  { id: 'done', label: 'Done' },
  { id: 'not_happened', label: 'Not Happened' },
  { id: 'voice', label: 'Voice' },
  { id: 'pinned', label: 'Pinned' },
];

const DARK_ACCENTS = new Set(['#ef4444', '#6366f1', '#8b5cf6', '#ec4899', '#e11d48', '#0284c7']);
function getContrastFg(hex) {
  return DARK_ACCENTS.has(String(hex || '').toLowerCase()) ? '#ffffff' : '#020617';
}

export default function ChatPane({
  project,
  isFolder: isFolderProp,
  projects = [],
  categories = [],
  messages = [],
  loading = false,
  stickers = [],
  theme = 'dark',
  wallpaperPrefs = null,
  dictationLangId = 'en-IN',
  onChangeDictationLang,
  onOpenSettings,
  onOpenWallpaper,
  filter,
  searchQuery,
  highlightMessageId,
  onChangeFilter,
  onChangeSearch,
  onBackMobile,
  onEditProject,
  onClearProjectChat,
  onExportProjectChat,
  onDeleteProject,
  onBulkDeleteMessages,
  onBulkMarkDone,
  onUpdateLinkMeta,
  onSendMessage,
  onUpdateMessage,
  onToggleReaction,
  onCreateSticker,
  onDeleteSticker,
  onMoveMessage,
  onDeleteMessage,
  onRetrySend,
}) {
  const [replyTo, setReplyTo] = useState(null);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [pinsExpanded, setPinsExpanded] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmBulkDeleteOpen, setConfirmBulkDeleteOpen] = useState(false);

  const listEndRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const prevLenRef = useRef(0);
  const prevProjectIdRef = useRef(null);
  const pendingProjectJumpRef = useRef(true);
  const headerMenuRef = useRef(null);

  const handleChatScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 240);
  };

  const pinnedMessages = useMemo(() => messages.filter((m) => m.is_pinned), [messages]);
  const projectCategory = useMemo(
    () => categories.find((c) => c.id === project?.category_id) || null,
    [categories, project?.category_id]
  );

  useEffect(() => {
    setReplyTo(null);
    setShowSearchBar(false);
    setPinsExpanded(false);
    setHeaderMenuOpen(false);
    setSelectMode(false);
    setSelectedIds(new Set());
    setShowScrollBottom(false);
    pendingProjectJumpRef.current = true;
    prevLenRef.current = 0;
  }, [project?.id]);

  useEffect(() => {
    if (!headerMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target)) {
        setHeaderMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [headerMenuOpen]);

  const toggleSelectMessage = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllMessages = () => {
    if (messages.length === 0) return;
    const allSelected = messages.every((m) => selectedIds.has(m.id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(messages.map((m) => m.id)));
    }
  };

  useEffect(() => {
    if (highlightMessageId) {
      const el = document.getElementById(`msg-${highlightMessageId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('flash-card');
        const t = setTimeout(() => el.classList.remove('flash-card'), 1500);
        return () => clearTimeout(t);
      }
    }
  }, [highlightMessageId, messages]);

  useEffect(() => {
    if (!project) return;
    const projectChanged = prevProjectIdRef.current !== project.id;
    prevProjectIdRef.current = project.id;
    if (projectChanged) {
      pendingProjectJumpRef.current = true;
      prevLenRef.current = 0;
    }

    if (highlightMessageId) {
      pendingProjectJumpRef.current = false;
      prevLenRef.current = messages.length;
      return;
    }

    if (pendingProjectJumpRef.current) {
      if (messages.length > 0 || !loading) {
        listEndRef.current?.scrollIntoView({ behavior: 'auto' });
        pendingProjectJumpRef.current = false;
        prevLenRef.current = messages.length;
      }
      return;
    }

    const added = messages.length > prevLenRef.current;
    prevLenRef.current = messages.length;
    if (added) {
      const el = scrollContainerRef.current;
      const distanceFromBottom = el
        ? el.scrollHeight - el.scrollTop - el.clientHeight
        : 0;
      if (distanceFromBottom <= 240) {
        listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [project, messages.length, loading, highlightMessageId]);

  const jumpToMessage = (id) => {
    const el = document.getElementById(`msg-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('flash-card');
      setTimeout(() => el.classList.remove('flash-card'), 1500);
    }
  };

  if (!project) {
    return (
      <div className="flex-1 h-full flex items-center justify-center chat-wallpaper p-6 text-center">
        <div className="max-w-sm space-y-2">
          <img
            src="/icon.svg?v=2"
            alt="SelfSpace"
            className="w-14 h-14 rounded-2xl shadow-md mx-auto"
          />
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            Select or create a project
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Organize your projects inside Categories with WhatsApp-style task chats, voice notes, reminders, and sticker reactions.
          </p>
        </div>
      </div>
    );
  }

  const isFolder =
    isFolderProp !== undefined
      ? Boolean(isFolderProp)
      : Boolean(
          project &&
            Array.isArray(wallpaperPrefs?.folderProjectIds) &&
            wallpaperPrefs.folderProjectIds.includes(project.id)
        );
  const accentColor = project?.color || (isFolder ? '#0ea5e9' : '#10b981');
  const activeChipFg = getContrastFg(accentColor);
  const savedCount = project ? (project.message_count ?? project.total_tasks ?? 0) : 0;
  const visibleFilterChips = isFolder
    ? FILTER_CHIPS.filter((c) => c.id === 'all' || c.id === 'voice' || c.id === 'pinned')
    : FILTER_CHIPS;

  return (
    <section className="flex-1 h-full flex flex-col min-w-0 relative bg-[var(--bg-chat)]">
      <header
        style={{
          borderTop: `3px solid ${accentColor}`,
          borderBottomColor: `${accentColor}44`,
        }}
        className="px-3 sm:px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 bg-[var(--bg-header)] border-b flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Back to projects"
            className="md:hidden p-2 -ml-1.5 rounded-lg hover:bg-[var(--surface-hover)] text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => onEditProject(project)}
            title="Open project details, clear chat, or delete"
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-xl px-1.5 py-0.5 -mx-1 hover:bg-[var(--surface-hover)] transition cursor-pointer"
          >
            <div
              style={{
                backgroundColor: `${project.color || '#10b981'}22`,
                borderColor: `${project.color || '#10b981'}55`,
              }}
              className="w-10 h-10 rounded-full border flex items-center justify-center text-xl shrink-0 overflow-hidden"
            >
              {!project.icon || project.icon === '📁' ? (
                <img src="/icon.svg?v=2" alt={project.name} className="w-full h-full object-cover" />
              ) : (
                project.icon
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-bold text-sm sm:text-base text-[var(--text-primary)] truncate">
                  {project.name}
                </h2>
                {projectCategory && (
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--surface-elevated)] text-[11px] text-[var(--text-secondary)]">
                    <span>{projectCategory.icon}</span>
                    <span>{projectCategory.name}</span>
                  </span>
                )}
                {isFolder ? (
                  <span className="shrink-0 px-2 py-0.5 rounded-md bg-sky-500/15 text-[var(--fg-sky)] text-[11px] font-semibold tabular-nums">
                    {savedCount} Saved
                  </span>
                ) : (
                  project.total_tasks > 0 && (
                    <span
                      style={{ backgroundColor: `${accentColor}24`, color: accentColor }}
                      className="shrink-0 px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums"
                    >
                      {project.done_count}/{project.total_tasks} Done
                    </span>
                  )
                )}
              </div>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {project.description ||
                  (isFolder
                    ? `${savedCount} saved links, reels & notes · Tap for info`
                    : `${project.pending_count || 0} active tasks · ${project.voice_count || 0} voice notes · Tap for info`)}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowSearchBar((v) => !v)}
            aria-label="Filter messages in this project"
            title="Filter messages in this project"
            className={`p-2 rounded-lg transition cursor-pointer ${
              showSearchBar || searchQuery
                ? 'bg-emerald-500/20 text-[var(--fg-emerald)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>

          <div ref={headerMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              title={isFolder ? 'Folder options' : 'Project options'}
              aria-label="Project options"
              className="md:hidden p-2 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setHeaderMenuOpen((v) => !v)}
              title="Project options (Info, Select, Export, Clear Chat, Delete)"
              aria-label="Project options"
              className={`hidden md:flex p-2 rounded-lg transition cursor-pointer ${
                headerMenuOpen
                  ? 'bg-emerald-500/20 text-[var(--fg-emerald)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
              }`}
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {headerMenuOpen && (
              <div className="absolute right-0 top-10 z-40 w-52 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl p-1.5 space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onEditProject(project);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer text-left"
                >
                  <Edit2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{isFolder ? 'Folder Info & Edit' : 'Project Info & Edit'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onOpenWallpaper?.();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer text-left"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Wallpaper &amp; Theme</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    setSelectMode((v) => !v);
                    setSelectedIds(new Set());
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer text-left"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>{selectMode ? 'Exit Select Mode' : isFolder ? 'Select Items' : 'Select Messages'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onExportProjectChat?.(project);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer text-left"
                >
                  <Download className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Export Chat (.txt)</span>
                </button>
                {!isFolder && (
                  <button
                    type="button"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      onClearProjectChat?.(project, { onlyDone: true });
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[var(--fg-amber)] hover:bg-amber-500/10 cursor-pointer text-left"
                  >
                    <Eraser className="w-3.5 h-3.5 shrink-0" />
                    <span>Clear Done Tasks</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onClearProjectChat?.(project, { onlyDone: false });
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[var(--fg-amber)] hover:bg-amber-500/15 cursor-pointer text-left"
                >
                  <Eraser className="w-3.5 h-3.5 shrink-0" />
                  <span>{isFolder ? 'Clear Folder' : 'Clear Chat'}</span>
                </button>
                <div className="my-1 border-t border-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={() => {
                    setHeaderMenuOpen(false);
                    onDeleteProject?.(project);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[var(--fg-rose)] hover:bg-rose-500/15 cursor-pointer text-left"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{isFolder ? 'Delete Folder' : 'Delete Project'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* WhatsApp-Style Multi-Select Action Bar */}
      {selectMode && (
        <div className="px-3 sm:px-4 py-2 bg-emerald-500/15 border-b border-emerald-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-[var(--fg-emerald)] tabular-nums">
              {selectedIds.size} selected
            </span>
            <button
              type="button"
              onClick={toggleSelectAllMessages}
              className="px-2 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] cursor-pointer"
            >
              {messages.length > 0 && messages.every((m) => selectedIds.has(m.id))
                ? 'Unselect All'
                : 'Select All'}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {!isFolder && (
              <button
                type="button"
                disabled={selectedIds.size === 0}
                onClick={async () => {
                  await onBulkMarkDone?.(Array.from(selectedIds));
                  setSelectMode(false);
                  setSelectedIds(new Set());
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold disabled:opacity-40 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> Mark Done
              </button>
            )}
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => setConfirmBulkDeleteOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-[var(--fg-rose)] font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectMode(false);
                setSelectedIds(new Set());
              }}
              className="px-2.5 py-1 rounded-lg bg-black/20 hover:bg-black/30 text-[var(--text-secondary)] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Filter Chips & Optional In-Chat Search */}
      <div className="px-3 py-2 bg-[var(--bg-header)]/65 border-b border-[var(--border-subtle)] space-y-2">
        {showSearchBar && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)]">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder="Search tasks, notes, or sticker labels in this project..."
              autoFocus
              className="flex-1 bg-transparent text-xs text-[var(--text-primary)] outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onChangeSearch('')}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {visibleFilterChips.map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => onChangeFilter(chip.id)}
                style={
                  active
                    ? { backgroundColor: accentColor, borderColor: accentColor, color: activeChipFg }
                    : undefined
                }
                className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition cursor-pointer ${
                  active
                    ? 'font-semibold'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-bubble)]/60 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {chip.id !== 'all' && <StatusIcon status={chip.id} className="w-3 h-3 shrink-0" />}
                <span>{chip.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Pinned Banner */}
      {pinnedMessages.length > 0 && (
        <div className="px-3 py-1.5 bg-emerald-500/10 border-b border-emerald-500/20 text-xs">
          <button
            type="button"
            onClick={() =>
              pinnedMessages.length === 1
                ? jumpToMessage(pinnedMessages[0].id)
                : setPinsExpanded((v) => !v)
            }
            className="w-full flex items-center justify-between gap-2 text-[var(--fg-emerald)] font-medium cursor-pointer"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Pin className="w-3.5 h-3.5 fill-current shrink-0" />
              <span className="truncate">
                {pinnedMessages.length === 1
                  ? `Pinned: ${pinnedMessages[0].content || 'Voice task'}`
                  : `${pinnedMessages.length} Pinned Tasks`}
              </span>
            </span>
            {pinnedMessages.length > 1 &&
              (pinsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />)}
          </button>

          {pinsExpanded && pinnedMessages.length > 1 && (
            <div className="mt-1.5 space-y-1 pl-5">
              {pinnedMessages.map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => jumpToMessage(pm.id)}
                  className="flex items-center gap-1.5 w-full text-left truncate text-[var(--text-primary)] hover:text-[var(--fg-emerald)] cursor-pointer"
                >
                  {pm.content ? (
                    <span className="truncate">• {pm.content}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                      <Mic className="w-3 h-3 shrink-0" /> Voice note
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* WhatsApp-Style Chat Stream */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--bg-chat)]">
        <ChatWallpaperLayer prefs={wallpaperPrefs} theme={theme} />
        <div
          ref={scrollContainerRef}
          onScroll={handleChatScroll}
          className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4"
        >
        <div className="max-w-5xl mx-auto w-full space-y-3">
        {loading && messages.length === 0 ? (
          <div className="py-16 text-center text-xs text-[var(--text-secondary)]">
            Loading project tasks...
          </div>
        ) : messages.length === 0 ? (
          <div className="max-w-md mx-auto my-12 p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/95 text-center space-y-2 shadow-sm">
            {!project.icon || project.icon === '📁' ? (
              <img
                src="/icon.svg?v=2"
                alt={project.name}
                className="w-12 h-12 rounded-2xl shadow-sm mx-auto"
              />
            ) : (
              <div className="text-3xl">{project.icon}</div>
            )}
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {filter !== 'all' || searchQuery
                ? isFolder
                  ? 'No matching items for this filter'
                  : 'No matching tasks for this filter'
                : isFolder
                  ? `Start saving items to ${project.name}`
                  : `Start adding tasks to ${project.name}`}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {isFolder
                ? 'Paste reels, shopping links, articles, photos, or notes below to save them for later.'
                : 'Type a task, tap the Mic button to drop a voice note, or schedule a reminder. React with stickers beside any card.'}
            </p>
          </div>
        ) : (
          messages.map((msg, index) => {
            const prev = index > 0 ? messages[index - 1] : null;
            const showDivider = !prev || getDateKey(prev.created_at) !== getDateKey(msg.created_at);

            return (
              <div key={msg.id} className="space-y-3">
                {showDivider && (
                  <div className="flex justify-center my-2">
                    <span className="px-3 py-1 rounded-md text-[11px] font-medium bg-[var(--bg-header)]/95 border border-[var(--border-subtle)] text-[var(--text-secondary)] shadow-xs">
                      {formatDateDivider(msg.created_at)}
                    </span>
                  </div>
                )}

                <div className={selectMode ? 'flex items-start gap-2' : ''}>
                  {selectMode && (
                    <button
                      type="button"
                      onClick={() => toggleSelectMessage(msg.id)}
                      aria-label={selectedIds.has(msg.id) ? 'Deselect message' : 'Select message'}
                      className="mt-2 p-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                    >
                      {selectedIds.has(msg.id) ? (
                        <CheckSquare className="w-5 h-5 text-emerald-500" />
                      ) : (
                        <Square className="w-5 h-5" />
                      )}
                    </button>
                  )}
                  <div className={selectMode ? 'flex-1 min-w-0' : ''}>
                    <MessageCard
                      message={msg}
                      isFolder={isFolder}
                      projects={projects}
                      stickers={stickers}
                      theme={theme}
                      linkMeta={wallpaperPrefs?.linkMeta?.[msg.id]}
                      onUpdateLinkMeta={onUpdateLinkMeta}
                      onJumpToMessage={jumpToMessage}
                      onReply={(m) => setReplyTo(m)}
                      onUpdate={onUpdateMessage}
                      onToggleReaction={onToggleReaction}
                      onCreateSticker={onCreateSticker}
                      onDeleteSticker={onDeleteSticker}
                      onMove={onMoveMessage}
                      onDelete={onDeleteMessage}
                      onRetrySend={onRetrySend}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
        </div>

        {showScrollBottom && messages.length > 0 && (
          <div className="sticky bottom-3 flex justify-end pointer-events-none pr-1">
            <button
              type="button"
              onClick={() => listEndRef.current?.scrollIntoView({ behavior: 'smooth' })}
              aria-label="Scroll to latest tasks"
              title="Jump to latest"
              className="pointer-events-auto w-9 h-9 rounded-full bg-[var(--bg-header)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-active)] shadow-lg flex items-center justify-center transition cursor-pointer"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
          </div>
        )}
        </div>
      </div>

      {/* Chat & Voice Composer */}
      <ChatComposer
        key={project.id}
        projectName={project.name}
        isFolder={isFolder}
        accentColor={accentColor}
        replyTo={replyTo}
        dictationLangId={dictationLangId}
        onChangeDictationLang={onChangeDictationLang}
        onOpenSettings={onOpenSettings}
        onClearReply={() => setReplyTo(null)}
        onSendMessage={onSendMessage}
      />

      <MobileActionSheet
        open={mobileMenuOpen}
        title={project?.name || (isFolder ? 'Folder Options' : 'Project Options')}
        subtitle={
          project
            ? isFolder
              ? `Saved Folder · ${savedCount} saved`
              : `${project.pending_count || 0} pending · ${project.done_count || 0} done`
            : undefined
        }
        onClose={() => setMobileMenuOpen(false)}
        actions={[
          {
            label: isFolder ? 'Folder Info & Edit' : 'Project Info & Edit',
            subtitle: 'Rename, change type, category or visibility',
            icon: Edit2,
            onPress: () => onEditProject(project),
          },
          {
            label: 'Wallpaper & Theme',
            icon: ImageIcon,
            onPress: () => onOpenWallpaper?.(),
          },
          {
            label: selectMode ? 'Exit Select Mode' : isFolder ? 'Select Items' : 'Select Tasks',
            icon: CheckSquare,
            onPress: () => {
              setSelectMode((v) => !v);
              setSelectedIds(new Set());
            },
          },
          {
            label: 'Export Chat (.txt)',
            icon: Download,
            onPress: () => onExportProjectChat?.(project),
          },
          ...(!isFolder
            ? [
                {
                  label: 'Clear Done Tasks',
                  icon: Check,
                  onPress: () => onClearProjectChat?.(project, { onlyDone: true }),
                },
              ]
            : []),
          {
            label: isFolder ? 'Clear Folder' : 'Clear Chat',
            icon: Eraser,
            danger: true,
            onPress: () => onClearProjectChat?.(project, { onlyDone: false }),
          },
          {
            label: isFolder ? 'Delete Folder' : 'Delete Project',
            icon: Trash2,
            danger: true,
            onPress: () => onDeleteProject?.(project),
          },
        ]}
      />

      <ThemedConfirmModal
        open={confirmBulkDeleteOpen}
        title="Delete selected?"
        message={`Permanently delete ${selectedIds.size} selected ${selectedIds.size === 1 ? 'item' : 'items'}?`}
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmBulkDeleteOpen(false)}
        onConfirm={async () => {
          const ids = Array.from(selectedIds);
          setConfirmBulkDeleteOpen(false);
          await onBulkDeleteMessages?.(ids);
          setSelectMode(false);
          setSelectedIds(new Set());
        }}
      />
    </section>
  );
}
