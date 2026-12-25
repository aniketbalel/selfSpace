import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  Archive,
  Bell,
  Bookmark,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit2,
  Eraser,
  EyeOff,
  FolderPlus,
  Link2,
  Lock,
  MessageSquare,
  Mic,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { formatDurationMs, formatTime } from '../lib/constants.js';
import { WebExpensesPanel, WebHabitsPanel, WebLinksBoard } from './SuperHubViews.jsx';

const ACTIVE_CAT_TAB_KEY = 'taskchat_active_category_tab_v1';

function readSavedCategoryTab() {
  try {
    return localStorage.getItem(ACTIVE_CAT_TAB_KEY) || 'all';
  } catch {
    return 'all';
  }
}

export default function Sidebar({
  isCloudConnected = false,
  hasPassword = false,
  categories = [],
  hiddenCategoryIds = [],
  hiddenProjectIds = [],
  folderProjectIds = [],
  projects = [],
  allMessages = [],
  linkMeta = {},
  habits = [],
  expenses = [],
  onUpdateLinkMeta,
  onSaveHabits,
  onSaveExpenses,
  archivedProjects = [],
  activeView,
  onSelectProject,
  onSelectSmartView,
  onNewCategory,
  onEditCategory,
  onDeleteCategory,
  onNewProject,
  onEditProject,
  onUpdateProject,
  onClearProjectChat,
  onDeleteProject,
  onOpenSearch,
  onOpenCloud,
  onOpenSettings,
  onLockNow,
  smartCounts = {},
}) {
  const [hubMode, setHubMode] = useState('chats');
  const [filterText, setFilterText] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [menuProjectId, setMenuProjectId] = useState(null);
  const [activeCategoryTab, setActiveCategoryTab] = useState(readSavedCategoryTab);
  const [catDropdownOpen, setCatDropdownOpen] = useState(false);
  const [mobileSmartOpen, setMobileSmartOpen] = useState(false);
  const catDropdownRef = useRef(null);
  const catToggleBtnRef = useRef(null);
  const mobileSmartRef = useRef(null);
  const createMenuRef = useRef(null);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === ACTIVE_CAT_TAB_KEY) {
        setActiveCategoryTab(readSavedCategoryTab());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (!catDropdownOpen) return undefined;
    const onPointerDown = (e) => {
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      const inContainer =
        catDropdownRef.current &&
        (catDropdownRef.current.contains(e.target) || path.includes(catDropdownRef.current));
      const inToggle =
        catToggleBtnRef.current &&
        (catToggleBtnRef.current.contains(e.target) || path.includes(catToggleBtnRef.current));
      if (!inContainer && !inToggle) {
        setCatDropdownOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setCatDropdownOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [catDropdownOpen]);

  useEffect(() => {
    if (!mobileSmartOpen) return undefined;
    const onPointerDown = (e) => {
      if (mobileSmartRef.current && !mobileSmartRef.current.contains(e.target)) {
        setMobileSmartOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileSmartOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileSmartOpen]);

  const selectCategoryTab = (nextTab) => {
    setActiveCategoryTab(nextTab);
    setCatDropdownOpen(false);
    try {
      localStorage.setItem(ACTIVE_CAT_TAB_KEY, nextTab);
    } catch {
      // ignore storage quota errors
    }
  };
  const [smartCollapsed, setSmartCollapsed] = useState(
    () => localStorage.getItem('taskchat_smart_views_collapsed_v1') === '1'
  );
  const [showArchived, setShowArchived] = useState(false);

  const toggleSmartCollapsed = () => {
    setSmartCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('taskchat_smart_views_collapsed_v1', next ? '1' : '0');
      return next;
    });
  };

  const query = filterText.trim().toLowerCase();
  const visibleProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          !query ||
          p.name.toLowerCase().includes(query) ||
          (p.description || '').toLowerCase().includes(query)
      ),
    [projects, query]
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map(categories.map((c) => [c.id, { pending: 0, total: 0 }]));
    let generalPending = 0;
    let generalTotal = 0;

    for (const p of projects) {
      if (p.category_id && counts.has(p.category_id)) {
        const entry = counts.get(p.category_id);
        entry.total += 1;
        entry.pending += p.pending_count || 0;
      } else {
        generalTotal += 1;
        generalPending += p.pending_count || 0;
      }
    }

    return { counts, generalPending, generalTotal };
  }, [categories, projects]);

  const grouped = useMemo(() => {
    const byCat = new Map(categories.map((c) => [c.id, []]));
    const generalUncat = [];

    for (const p of visibleProjects) {
      if (p.category_id && byCat.has(p.category_id)) {
        byCat.get(p.category_id).push(p);
      } else {
        generalUncat.push(p);
      }
    }

    return { byCat, generalUncat };
  }, [categories, visibleProjects]);

  const resolvedCategoryTab = useMemo(() => {
    if (activeCategoryTab === 'all') return 'all';
    if (activeCategoryTab === 'general') {
      return categoryCounts.generalTotal > 0 ? 'general' : 'all';
    }
    return categories.some((c) => c.id === activeCategoryTab) ? activeCategoryTab : 'all';
  }, [activeCategoryTab, categories, categoryCounts.generalTotal]);

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.id === resolvedCategoryTab) || null,
    [categories, resolvedCategoryTab]
  );

  const hiddenCatSet = useMemo(
    () => new Set(Array.isArray(hiddenCategoryIds) ? hiddenCategoryIds : []),
    [hiddenCategoryIds]
  );

  const hiddenProjSet = useMemo(
    () => new Set(Array.isArray(hiddenProjectIds) ? hiddenProjectIds : []),
    [hiddenProjectIds]
  );

  const folderProjSet = useMemo(
    () => new Set(Array.isArray(folderProjectIds) ? folderProjectIds : []),
    [folderProjectIds]
  );

  const visibleInAllCount = useMemo(
    () =>
      projects.filter(
        (p) => !hiddenProjSet.has(p.id) && (!p.category_id || !hiddenCatSet.has(p.category_id))
      ).length,
    [projects, hiddenCatSet, hiddenProjSet]
  );

  const displayedProjects = useMemo(() => {
    if (resolvedCategoryTab === 'all') {
      return visibleProjects.filter(
        (p) => !hiddenProjSet.has(p.id) && (!p.category_id || !hiddenCatSet.has(p.category_id))
      );
    }
    if (resolvedCategoryTab === 'general') return grouped.generalUncat;
    return grouped.byCat.get(resolvedCategoryTab) || [];
  }, [resolvedCategoryTab, visibleProjects, grouped, hiddenCatSet, hiddenProjSet]);

  const renderLastMessage = (last) => {
    if (!last) return 'No tasks yet — tap to start';
    if (last.type === 'voice') {
      const dur = formatDurationMs(last.duration_ms);
      return last.content ? `🎤 ${dur} · ${last.content}` : `🎤 Voice note (${dur})`;
    }
    if (last.type === 'file') {
      return `📎 ${last.attachment_name || 'Attachment'}${last.content ? ` · ${last.content}` : ''}`;
    }
    return last.content;
  };

  useEffect(() => {
    if (!createMenuOpen) return undefined;
    const onPointerDown = (e) => {
      if (createMenuRef.current && !createMenuRef.current.contains(e.target)) {
        setCreateMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setCreateMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [createMenuOpen]);

  const renderProjectRow = (project) => {
    const isSelected = activeView?.kind === 'project' && activeView.projectId === project.id;
    const isFolder = folderProjSet.has(project.id);
    const accent = project.color || (isFolder ? '#0ea5e9' : '#10b981');
    const progressPct =
      project.total_tasks > 0 ? Math.round((project.done_count / project.total_tasks) * 100) : 0;
    const menuOpen = menuProjectId === project.id;
    const isLinkLast = project.last_message?.content && /https?:\/\//i.test(project.last_message.content);

    return (
      <div key={project.id} className="relative group">
        {/* Mobile: rounded Stitch/WhatsApp card. Desktop: sleek WhatsApp Web full-width row */}
        <div
          style={{
            borderColor: isSelected
              ? accent
              : project.due_count > 0
                ? 'rgba(245, 158, 11, 0.72)'
                : isFolder
                  ? 'rgba(56, 189, 248, 0.42)'
                  : 'var(--border-subtle)',
            backgroundColor: isSelected ? `${accent}18` : undefined,
          }}
          className={`flex items-center gap-1 rounded-2xl border md:rounded-xl md:border-transparent md:border-b md:border-b-[var(--border-subtle)]/55 transition ${
            isSelected
              ? 'bg-[var(--bg-active)] md:bg-[var(--bg-active)]'
              : 'bg-[var(--bg-bubble)]/75 hover:bg-[var(--bg-hover)] md:bg-transparent md:hover:bg-[var(--bg-hover)]/80'
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectProject(project.id)}
            className="flex-1 min-w-0 text-left flex items-center gap-3 px-3 py-2.5 md:py-3 cursor-pointer"
          >
            <div
              style={{
                backgroundColor:
                  project.due_count > 0
                    ? 'rgba(245, 158, 11, 0.18)'
                    : `${accent}24`,
                borderColor:
                  project.due_count > 0
                    ? 'rgba(245, 158, 11, 0.55)'
                    : `${accent}50`,
              }}
              className="w-11 h-11 md:w-12 md:h-12 rounded-full border flex items-center justify-center text-lg md:text-xl shrink-0 overflow-hidden"
            >
              {!project.icon || project.icon === '📁' ? (
                <img src="/icon.svg" alt={project.name} className="w-full h-full object-cover" />
              ) : (
                project.icon
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-semibold text-[14px] md:text-[14.5px] text-[var(--text-primary)] truncate flex items-center gap-1.5">
                  {project.is_pinned && (
                    <Pin className="w-3 h-3 text-emerald-400 shrink-0 fill-current" />
                  )}
                  {isFolder && (
                    <Bookmark className="w-3 h-3 text-[var(--fg-sky)] shrink-0" title="Saved Folder" />
                  )}
                  <span className="truncate">{project.name}</span>
                  {hiddenProjSet.has(project.id) && (
                    <EyeOff
                      className="w-3 h-3 text-[var(--text-muted)] shrink-0"
                      title="Hidden from All tab"
                    />
                  )}
                </span>
                <span
                  className={`text-[11px] shrink-0 tabular-nums ${
                    project.due_count > 0
                      ? 'text-[var(--fg-amber)] font-semibold'
                      : project.is_pinned
                        ? 'text-[var(--fg-emerald)] font-medium'
                        : 'text-[var(--text-muted)]'
                  }`}
                >
                  {project.last_message ? formatTime(project.last_message.created_at) : ''}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 mt-0.5">
                <span className="text-[12px] text-[var(--text-secondary)] truncate inline-flex items-center gap-1 min-w-0">
                  {project.last_message?.type === 'voice' ? (
                    <Mic className="w-3 h-3 text-[var(--fg-emerald)] shrink-0" />
                  ) : isLinkLast ? (
                    <Link2 className="w-3 h-3 text-[var(--fg-sky)] shrink-0" />
                  ) : null}
                  <span className="truncate">{renderLastMessage(project.last_message)}</span>
                </span>

                <div className="flex items-center gap-1 shrink-0">
                  {isFolder ? (
                    project.total_tasks > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-[var(--fg-sky)] text-[10px] font-semibold tabular-nums">
                        {project.total_tasks} saved
                      </span>
                    )
                  ) : (
                    <>
                      {project.due_count > 0 && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-500/15 text-[var(--fg-rose)] text-[10px] font-bold tabular-nums">
                          <AlarmClock className="w-2.5 h-2.5 shrink-0" />
                          {project.due_count}
                        </span>
                      )}
                      {project.pending_count > 0 && (
                        <span
                          style={{
                            backgroundColor: project.due_count > 0 ? '#f59e0b' : '#10b981',
                            color: project.due_count > 0 ? '#161d19' : '#00422b',
                          }}
                          className="min-w-[20px] h-[20px] px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums"
                        >
                          {project.pending_count}
                        </span>
                      )}
                    </>
                  )}
                </div>
              </div>

              {!isFolder && project.total_tasks > 0 && (
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="flex-1 h-1 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                    <div
                      style={{ width: `${progressPct}%`, backgroundColor: project.due_count > 0 ? '#f59e0b' : accent }}
                      className="h-full rounded-full transition-all"
                    />
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] tabular-nums font-medium">
                    {project.done_count}/{project.total_tasks}
                  </span>
                </div>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuProjectId(menuOpen ? null : project.id);
            }}
            title={`Options for ${project.name}`}
            aria-label={`Options for ${project.name}`}
            className="mr-1.5 p-2 rounded-lg opacity-75 md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100 hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 transition"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>

        {menuOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-2 mb-1.5 p-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-lg flex flex-wrap gap-1 text-xs"
          >
            <button
              type="button"
              onClick={() => {
                setMenuProjectId(null);
                onEditProject(project);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Edit2 className="w-3 h-3" /> Edit
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuProjectId(null);
                onUpdateProject(project.id, { is_pinned: !project.is_pinned });
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Pin className="w-3 h-3" /> {project.is_pinned ? 'Unpin' : 'Pin'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuProjectId(null);
                onUpdateProject(project.id, { is_archived: true });
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Archive className="w-3 h-3" /> Archive
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuProjectId(null);
                onClearProjectChat?.(project, { onlyDone: false });
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[var(--fg-amber)] hover:bg-amber-500/15 cursor-pointer"
            >
              <Eraser className="w-3 h-3" /> Clear Chat
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuProjectId(null);
                onDeleteProject(project);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[var(--fg-rose)] hover:bg-rose-500/15 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" /> Delete
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className="relative w-full md:w-[320px] lg:w-[368px] xl:w-[400px] shrink-0 h-full flex flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] select-none">
      {/* Top App Bar (WhatsApp Web style on desktop, Stitch Material-Sage on mobile) */}
      <div className="px-3.5 pt-[max(0.7rem,env(safe-area-inset-top))] pb-2.5 bg-[var(--bg-header)] border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/icon.svg"
            alt="TaskChat"
            className="w-10 h-10 md:w-9 md:h-9 rounded-xl shadow-sm shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-[20px] md:text-[15px] font-bold text-[var(--text-primary)] leading-tight tracking-tight truncate">
              TaskChat
            </h1>
            <button
              type="button"
              onClick={onOpenCloud}
              className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <span
                className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                  isCloudConnected ? 'bg-emerald-500' : 'bg-sky-400'
                }`}
              />
              <span className="truncate">
                {isCloudConnected ? 'Cloud synced' : 'Local mode'}
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Desktop quick-create (+) dropdown */}
          <div ref={createMenuRef} className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setCreateMenuOpen((v) => !v)}
              title="New Project, Folder, or Category"
              aria-label="Create new"
              aria-expanded={createMenuOpen}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                createMenuOpen
                  ? 'bg-emerald-500/20 text-[var(--fg-emerald)]'
                  : 'bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)]'
              }`}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </button>
            {createMenuOpen && (
              <div className="absolute right-0 top-full mt-2 z-40 w-60 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl p-1.5 space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    onNewProject(activeCategoryObj?.id || null, { isFolder: false });
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-left cursor-pointer"
                >
                  <CheckSquare className="w-4 h-4 text-[var(--fg-emerald)] shrink-0" />
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">New Project</div>
                    <div className="text-[10px] text-[var(--text-muted)]">Tasks, reminders &amp; voice</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    onNewProject(activeCategoryObj?.id || null, { isFolder: true });
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-left cursor-pointer"
                >
                  <Bookmark className="w-4 h-4 text-[var(--fg-sky)] shrink-0" />
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">New Folder</div>
                    <div className="text-[10px] text-[var(--text-muted)]">Reels, shopping &amp; links</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    onNewCategory();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-left cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">New Category</div>
                    <div className="text-[10px] text-[var(--text-muted)]">Organize tabs &amp; visibility</div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Mobile inline search toggle */}
          <button
            type="button"
            onClick={() => {
              setMobileSearchOpen((v) => {
                if (v) setFilterText('');
                return !v;
              });
            }}
            aria-label="Filter projects"
            className={`md:hidden w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
              mobileSearchOpen
                ? 'bg-emerald-500/20 text-[var(--fg-emerald)]'
                : 'bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </button>

          {/* Desktop global search */}
          <button
            type="button"
            onClick={onOpenSearch}
            title="Search all projects & folders (Ctrl+K)"
            aria-label="Global search"
            className="hidden md:flex w-9 h-9 rounded-full bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] items-center justify-center cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          {hasPassword && (
            <button
              type="button"
              onClick={onLockNow}
              title="Lock Workspace"
              aria-label="Lock workspace"
              className="w-9 h-9 rounded-full bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--fg-amber)] hover:bg-[var(--bg-active)] flex items-center justify-center cursor-pointer"
            >
              <Lock className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings, Password, Notifications & Backup"
            aria-label="Settings"
            className="w-9 h-9 rounded-full bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] flex items-center justify-center cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Compact Amazon/Flipkart-Style Top Mode Switcher */}
      <div className="px-3 py-1.5 bg-[var(--bg-header)] border-b border-[var(--border-subtle)]">
        <div className="grid grid-cols-4 gap-0.5 p-0.5 rounded-xl bg-[var(--bg-hover)] border border-[var(--border-subtle)]">
          {[
            { id: 'chats', label: 'Chats', Icon: MessageSquare },
            { id: 'links', label: 'Links', Icon: Link2 },
            { id: 'habits', label: 'Habits', Icon: AlarmClock },
            { id: 'spend', label: 'Spend', Icon: Wallet },
          ].map(({ id, label, Icon }) => {
            const active = hubMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setHubMode(id)}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-[10px] text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? 'bg-[var(--bg-modal)] text-[var(--text-primary)] border border-emerald-500/50 shadow-xs'
                    : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[var(--fg-emerald)]' : 'text-[var(--text-muted)]'}`} />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {hubMode === 'links' ? (
        <WebLinksBoard
          messages={allMessages}
          projects={projects}
          linkMeta={linkMeta}
          onUpdateLinkMeta={onUpdateLinkMeta}
          onOpenProject={(projectId) => onSelectProject(projectId)}
        />
      ) : hubMode === 'habits' ? (
        <WebHabitsPanel habits={habits} onSaveHabits={onSaveHabits} />
      ) : hubMode === 'spend' ? (
        <WebExpensesPanel
          expenses={expenses}
          messages={allMessages}
          projects={projects}
          onSaveExpenses={onSaveExpenses}
        />
      ) : (
      <>
      {/* Search Bar (Desktop always visible WhatsApp Web pill; Mobile collapsible) */}
      <div
        className={`${
          mobileSearchOpen ? 'block' : 'hidden md:block'
        } px-3 py-2 bg-[var(--bg-header)] border-b border-[var(--border-subtle)]`}
      >
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--bg-input-field)] border border-[var(--border-subtle)] focus-within:border-emerald-500 transition">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Search or filter projects & folders..."
            className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
          />
          {filterText && (
            <button
              type="button"
              onClick={() => setFilterText('')}
              aria-label="Clear filter"
              className="text-[10px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSearch}
            className="md:hidden px-2 py-0.5 rounded-full bg-emerald-500/15 text-[var(--fg-emerald)] text-[10px] font-semibold shrink-0 cursor-pointer"
          >
            All tasks
          </button>
        </div>
      </div>

      {/* Mobile summary strip + Smart Views dropdown (matches Android app: right under category bar) */}
      <div
        ref={mobileSmartRef}
        className="relative px-3.5 py-2 md:hidden space-y-2 order-none"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-[var(--text-secondary)]">
            {displayedProjects.length} active {displayedProjects.length === 1 ? 'thread' : 'threads'}
          </span>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setCatDropdownOpen(false);
              setMobileSmartOpen((v) => !v);
            }}
            aria-expanded={mobileSmartOpen}
            aria-label="Smart Views"
            className={`px-3 py-1 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition touch-manipulation ${
              mobileSmartOpen || activeView?.kind === 'smart'
                ? 'border-emerald-500/50 bg-emerald-500/15 text-[var(--fg-emerald)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-hover)] text-[var(--text-primary)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0 pointer-events-none" />
            <span className="pointer-events-none">Smart Views</span>
            {Number(smartCounts.pending || 0) > 0 && (
              <span className="text-[11px] font-bold text-amber-500 tabular-nums shrink-0 pointer-events-none">
                {smartCounts.pending}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 transition-transform pointer-events-none ${
                mobileSmartOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {/* Mobile Smart Views Dropdown Panel */}
        {mobileSmartOpen && (
          <div className="md:hidden pt-1 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setMobileSmartOpen(false);
                onSelectSmartView('pending');
              }}
              className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                activeView?.kind === 'smart' && activeView.view === 'pending'
                  ? 'border-amber-500/50 bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-hover)]/75 text-[var(--text-secondary)]'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate">Pending</span>
              </span>
              {Number(smartCounts.pending || 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-[var(--fg-amber)] border border-amber-500/30 text-[10px] font-bold tabular-nums shrink-0">
                  {smartCounts.pending}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileSmartOpen(false);
                onSelectSmartView('reminders');
              }}
              className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                activeView?.kind === 'smart' && activeView.view === 'reminders'
                  ? 'border-sky-500/50 bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-hover)]/75 text-[var(--text-secondary)]'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <Bell className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <span className="truncate">Reminders</span>
              </span>
              {Number(smartCounts.reminders || 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-sky-500/20 text-[var(--fg-sky)] text-[10px] font-bold tabular-nums shrink-0">
                  {smartCounts.reminders}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileSmartOpen(false);
                onSelectSmartView('starred');
              }}
              className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                activeView?.kind === 'smart' && activeView.view === 'starred'
                  ? 'border-yellow-500/50 bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-hover)]/75 text-[var(--text-secondary)]'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <Star className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate">Starred</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileSmartOpen(false);
                onSelectSmartView('voice');
              }}
              className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                activeView?.kind === 'smart' && activeView.view === 'voice'
                  ? 'border-emerald-500/50 bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-hover)]/75 text-[var(--text-secondary)]'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <Mic className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="truncate">Voice Hub</span>
              </span>
              {Number(smartCounts.voice || 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-[var(--fg-emerald)] text-[10px] font-bold tabular-nums shrink-0">
                  {smartCounts.voice}
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Desktop Smart Views (mobile uses the compact Smart Views button + dropdown above) */}
        <div className="hidden md:block px-2.5 pt-2 pb-2 border-b border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={toggleSmartCollapsed}
            className="w-full px-2 py-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span>Smart Views</span>
            <span className="inline-flex items-center gap-1">
              {smartCollapsed && Number(smartCounts.pending || 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-[var(--fg-amber)] border border-amber-500/30 text-[10px] font-semibold tabular-nums">
                  {smartCounts.pending}
                </span>
              )}
              {smartCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </span>
          </button>

          {!smartCollapsed && (
            <>
              {/* Mobile Compact 2x2 Smart Grid */}
              <div className="grid grid-cols-2 gap-1.5 pt-1 md:hidden">
                <button
                  type="button"
                  onClick={() => onSelectSmartView('pending')}
                  className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                    activeView?.kind === 'smart' && activeView.view === 'pending'
                      ? 'border-amber-500/50 bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-hover)]/60 text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">Pending</span>
                  </span>
                  {Number(smartCounts.pending || 0) > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-[var(--fg-amber)] border border-amber-500/30 text-[10px] font-bold tabular-nums shrink-0">
                      {smartCounts.pending}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectSmartView('reminders')}
                  className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                    activeView?.kind === 'smart' && activeView.view === 'reminders'
                      ? 'border-sky-500/50 bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-hover)]/60 text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Bell className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span className="truncate">Reminders</span>
                  </span>
                  {Number(smartCounts.reminders || 0) > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-sky-500/20 text-[var(--fg-sky)] text-[10px] font-bold tabular-nums shrink-0">
                      {smartCounts.reminders}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectSmartView('starred')}
                  className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                    activeView?.kind === 'smart' && activeView.view === 'starred'
                      ? 'border-yellow-500/50 bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-hover)]/60 text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Star className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">Starred</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectSmartView('voice')}
                  className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-medium transition cursor-pointer ${
                    activeView?.kind === 'smart' && activeView.view === 'voice'
                      ? 'border-emerald-500/50 bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-hover)]/60 text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Mic className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="truncate">Voice Hub</span>
                  </span>
                  {Number(smartCounts.voice || 0) > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-[var(--fg-emerald)] text-[10px] font-bold tabular-nums shrink-0">
                      {smartCounts.voice}
                    </span>
                  )}
                </button>
              </div>

              {/* Desktop Smart Views List */}
              <div className="hidden md:block space-y-0.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => onSelectSmartView('pending')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                    activeView?.kind === 'smart' && activeView.view === 'pending'
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Clock className="w-4 h-4 text-amber-500" />
                    <span>All Pending &amp; Due</span>
                  </span>
                  {Number(smartCounts.pending || 0) > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-[var(--fg-amber)] border border-amber-500/30 text-[11px] font-semibold tabular-nums">
                      {smartCounts.pending}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectSmartView('reminders')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                    activeView?.kind === 'smart' && activeView.view === 'reminders'
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Bell className="w-4 h-4 text-sky-500" />
                    <span>Reminders</span>
                  </span>
                  {Number(smartCounts.reminders || 0) > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-sky-500/20 text-[var(--fg-sky)] text-[11px] font-semibold tabular-nums">
                      {smartCounts.reminders}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onSelectSmartView('starred')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                    activeView?.kind === 'smart' && activeView.view === 'starred'
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Star className="w-4 h-4 text-amber-500" />
                    <span>Starred &amp; Important</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectSmartView('voice')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                    activeView?.kind === 'smart' && activeView.view === 'voice'
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Mic className="w-4 h-4 text-emerald-500" />
                    <span>Voice Notes Hub</span>
                  </span>
                  {Number(smartCounts.voice || 0) > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-[var(--fg-emerald)] text-[11px] font-semibold tabular-nums">
                      {smartCounts.voice}
                    </span>
                  )}
                </button>
              </div>
            </>
          )}
        </div>

        {/* WhatsApp-Style Category Filter Bar + Dropdown Manager (exact match to Android app on mobile) */}
        <div
          ref={catDropdownRef}
          className="relative px-3 py-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5"
        >
          <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            <button
              type="button"
              onClick={() => selectCategoryTab('all')}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 md:px-2.5 md:py-1 rounded-full md:rounded-lg border text-xs transition cursor-pointer ${
                resolvedCategoryTab === 'all'
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-[var(--fg-emerald)] font-semibold'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-hover)] md:bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] font-medium'
              }`}
            >
              <span>All</span>
              <span className="text-[11px] opacity-80 tabular-nums font-semibold">
                {visibleInAllCount}
              </span>
            </button>

            {categories.map((cat) => {
              const stats = categoryCounts.counts.get(cat.id) || { pending: 0, total: 0 };
              const active = resolvedCategoryTab === cat.id;
              const isHidden = hiddenCatSet.has(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => selectCategoryTab(cat.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 md:px-2.5 md:py-1 rounded-full md:rounded-lg border text-xs transition cursor-pointer ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-[var(--fg-emerald)] font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-hover)] md:bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] font-medium'
                  }`}
                >
                  <span className="text-xs leading-none md:hidden">{cat.icon || '📂'}</span>
                  <span className="truncate max-w-[130px]">{cat.name}</span>
                  {isHidden && <EyeOff className="w-3 h-3 text-amber-500 shrink-0" title="Hidden from All tab" />}
                  {stats.total > 0 && (
                    <span className="text-[11px] opacity-80 tabular-nums font-semibold">
                      {stats.total}
                    </span>
                  )}
                </button>
              );
            })}

            {categoryCounts.generalTotal > 0 && (
              <button
                type="button"
                onClick={() => selectCategoryTab('general')}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 md:px-2.5 md:py-1 rounded-full md:rounded-lg border text-xs transition cursor-pointer ${
                  resolvedCategoryTab === 'general'
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-[var(--fg-emerald)] font-semibold'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-hover)] md:bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] font-medium'
                }`}
              >
                <span>General</span>
                <span className="text-[11px] opacity-80 tabular-nums font-semibold">
                  {categoryCounts.generalTotal}
                </span>
              </button>
            )}

            {/* Dashed + Category Chip (matches Android app) */}
            <button
              type="button"
              onClick={() => onNewCategory()}
              className="md:hidden shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-dashed border-[var(--border-subtle)] bg-[var(--bg-bubble)] text-[var(--fg-emerald)] text-xs font-semibold cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Category</span>
            </button>
          </div>

          <button
            ref={catToggleBtnRef}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setMobileSmartOpen(false);
              setCatDropdownOpen((v) => !v);
            }}
            title="Select or manage categories"
            aria-label="Category dropdown"
            aria-expanded={catDropdownOpen}
            className={`relative z-40 w-8 h-8 md:w-7 md:h-7 rounded-full md:rounded-lg border flex items-center justify-center shrink-0 transition cursor-pointer touch-manipulation ${
              catDropdownOpen
                ? 'border-emerald-500/40 bg-emerald-500/15 text-[var(--fg-emerald)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-hover)] md:bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform pointer-events-none ${catDropdownOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {catDropdownOpen && (
            <div className="absolute right-3 top-full mt-1 z-30 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-xl p-1.5 space-y-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  selectCategoryTab('all');
                  setCatDropdownOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition cursor-pointer ${
                  resolvedCategoryTab === 'all'
                    ? 'bg-emerald-500/15 text-[var(--fg-emerald)] font-semibold'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Check
                    className={`w-3.5 h-3.5 shrink-0 ${
                      resolvedCategoryTab === 'all' ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  <span className="truncate">All Projects</span>
                </span>
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                  {visibleInAllCount}
                </span>
              </button>

              {categories.map((cat) => {
                const stats = categoryCounts.counts.get(cat.id) || { pending: 0, total: 0 };
                const active = resolvedCategoryTab === cat.id;
                return (
                  <div
                    key={cat.id}
                    className={`flex items-center justify-between gap-1 rounded-lg px-1.5 py-0.5 transition ${
                      active ? 'bg-emerald-500/15' : 'hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        selectCategoryTab(cat.id);
                        setCatDropdownOpen(false);
                      }}
                      className={`flex-1 min-w-0 flex items-center gap-2 px-1 py-1 text-left cursor-pointer ${
                        active
                          ? 'text-[var(--fg-emerald)] font-semibold'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      <Check
                        className={`w-3.5 h-3.5 shrink-0 ${active ? 'opacity-100' : 'opacity-0'}`}
                      />
                      <span className="truncate">{cat.name}</span>
                      {hiddenCatSet.has(cat.id) && (
                        <EyeOff
                          className="w-3 h-3 text-[var(--text-muted)] shrink-0"
                          title="Hidden from All tab"
                        />
                      )}
                      {stats.pending > 0 && (
                        <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                          {stats.pending}
                        </span>
                      )}
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setCatDropdownOpen(false);
                          onNewProject(cat.id);
                        }}
                        title={`New project in ${cat.name}`}
                        aria-label={`New project in ${cat.name}`}
                        className="p-1 rounded hover:bg-[var(--surface-elevated)] text-emerald-500 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCatDropdownOpen(false);
                          onEditCategory(cat);
                        }}
                        title={`Edit ${cat.name}`}
                        aria-label={`Edit ${cat.name}`}
                        className="p-1 rounded hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCatDropdownOpen(false);
                          onDeleteCategory(cat);
                        }}
                        title={`Delete ${cat.name}`}
                        aria-label={`Delete ${cat.name}`}
                        className="p-1 rounded hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--fg-rose)] cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {categoryCounts.generalTotal > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    selectCategoryTab('general');
                    setCatDropdownOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition cursor-pointer ${
                    resolvedCategoryTab === 'general'
                      ? 'bg-emerald-500/15 text-[var(--fg-emerald)] font-semibold'
                      : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Check
                      className={`w-3.5 h-3.5 shrink-0 ${
                        resolvedCategoryTab === 'general' ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                    <span className="truncate">General</span>
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                    {categoryCounts.generalTotal}
                  </span>
                </button>
              )}

              <div className="my-1 border-t border-[var(--border-subtle)]" />
              <button
                type="button"
                onClick={() => {
                  setCatDropdownOpen(false);
                  onNewCategory();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[var(--fg-emerald)] hover:bg-[var(--bg-hover)] font-medium cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5 shrink-0" />
                <span>Create Category</span>
              </button>
            </div>
          )}
        </div>

        {/* Flat WhatsApp-Style Project List + Optional Archived Section */}
        <div className="px-2.5 md:px-2 py-2 pb-24 md:pb-3 space-y-2 md:space-y-0.5">
          {archivedProjects.length > 0 && (
            <div className="mb-1">
              <button
                type="button"
                onClick={() => setShowArchived((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Archive className="w-4 h-4 text-[var(--fg-emerald)] shrink-0" />
                  <span>Archived</span>
                </span>
                <span className="text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
                  {archivedProjects.length}
                </span>
              </button>
              {showArchived && (
                <div className="mt-0.5 space-y-0.5 pl-2">
                  {archivedProjects.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectProject(p.id)}
                        className="flex items-center gap-2 truncate cursor-pointer"
                      >
                        <span>{p.icon}</span>
                        <span className="truncate">{p.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateProject(p.id, { is_archived: false })}
                        className="px-2 py-0.5 rounded bg-emerald-500/15 text-[var(--fg-emerald)] font-medium cursor-pointer"
                      >
                        Restore
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {displayedProjects.length === 0 ? (
            <div className="px-3 py-6 text-center space-y-2">
              <p className="text-xs text-[var(--text-muted)]">
                {query
                  ? `No projects match "${filterText.trim()}".`
                  : activeCategoryObj
                    ? `No projects or folders in ${activeCategoryObj.name} yet.`
                    : 'No projects or folders yet.'}
              </p>
              {!query && (
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNewProject(activeCategoryObj?.id || null, { isFolder: false })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-[var(--fg-emerald)] text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Project</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNewProject(activeCategoryObj?.id || null, { isFolder: true })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-[var(--fg-sky)] text-xs font-semibold cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>New Folder</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            displayedProjects.map(renderProjectRow)
          )}
        </div>
      </div>

      {/* Mobile Web: WhatsApp-Style Floating Action Button + Quick Create Sheet */}
      {createMenuOpen && (
        <div className="md:hidden fixed inset-0 z-40">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setCreateMenuOpen(false)}
          />
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute right-4 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4.5rem)] w-64 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl p-1.5 space-y-1"
          >
            <button
              type="button"
              onClick={() => {
                setCreateMenuOpen(false);
                onNewProject(activeCategoryObj?.id || null, { isFolder: false });
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-left cursor-pointer"
            >
              <CheckSquare className="w-4 h-4 text-[var(--fg-emerald)] shrink-0" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">New Project</div>
                <div className="text-[10px] text-[var(--text-muted)]">Tasks, reminders &amp; voice</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateMenuOpen(false);
                onNewProject(activeCategoryObj?.id || null, { isFolder: true });
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-left cursor-pointer"
            >
              <Bookmark className="w-4 h-4 text-[var(--fg-sky)] shrink-0" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">New Folder</div>
                <div className="text-[10px] text-[var(--text-muted)]">Reels, shopping &amp; links</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setCreateMenuOpen(false);
                onNewCategory();
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-left cursor-pointer"
            >
              <FolderPlus className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">New Category</div>
                <div className="text-[10px] text-[var(--text-muted)]">Group projects &amp; folders</div>
              </div>
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => setCreateMenuOpen((v) => !v)}
        aria-label="New project or folder"
        className="md:hidden fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 w-14 h-14 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-[#003824] shadow-xl flex items-center justify-center transition cursor-pointer"
      >
        <Plus className={`w-6 h-6 stroke-[2.5] transition-transform ${createMenuOpen ? 'rotate-45' : ''}`} />
      </button>
      </>
      )}
    </aside>
  );
}
