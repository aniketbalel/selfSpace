import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  Archive,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  Edit2,
  Eraser,
  EyeOff,
  FolderPlus,
  Lock,
  Mic,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Settings,
  Star,
  Trash2,
} from 'lucide-react';
import { formatDurationMs, formatTime } from '../lib/constants.js';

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
  projects = [],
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
  const [filterText, setFilterText] = useState('');
  const [menuProjectId, setMenuProjectId] = useState(null);
  const [activeCategoryTab, setActiveCategoryTab] = useState(readSavedCategoryTab);
  const [catDropdownOpen, setCatDropdownOpen] = useState(false);
  const [mobileSmartOpen, setMobileSmartOpen] = useState(false);
  const catDropdownRef = useRef(null);
  const catToggleBtnRef = useRef(null);
  const mobileSmartRef = useRef(null);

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

  const renderProjectRow = (project) => {
    const isSelected = activeView?.kind === 'project' && activeView.projectId === project.id;
    const accent = project.color || '#10b981';
    const progressPct =
      project.total_tasks > 0 ? Math.round((project.done_count / project.total_tasks) * 100) : 0;
    const menuOpen = menuProjectId === project.id;

    return (
      <div key={project.id} className="relative group">
        <div
          style={{
            borderColor: isSelected
              ? accent
              : project.due_count > 0
                ? 'rgba(245, 158, 11, 0.72)'
                : 'var(--border-subtle)',
            backgroundColor: isSelected ? `${accent}16` : undefined,
          }}
          className={`flex items-center gap-1 rounded-2xl border transition ${
            isSelected
              ? 'bg-[var(--bg-active)]'
              : 'bg-[var(--bg-bubble)]/70 hover:bg-[var(--bg-hover)]'
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectProject(project.id)}
            className="flex-1 min-w-0 text-left flex items-center gap-2.5 px-3 py-2.5 cursor-pointer"
          >
            <div
              style={{
                backgroundColor: `${project.color || '#10b981'}22`,
                borderColor: `${project.color || '#10b981'}55`,
              }}
              className="w-10 h-10 rounded-full border flex items-center justify-center text-lg shrink-0 overflow-hidden"
            >
              {!project.icon || project.icon === '📁' ? (
                <img src="/icon.svg" alt={project.name} className="w-full h-full object-cover" />
              ) : (
                project.icon
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-semibold text-[13px] text-[var(--text-primary)] truncate flex items-center gap-1">
                  <span className="truncate">{project.name}</span>
                  {project.is_pinned && (
                    <Pin className="w-3 h-3 text-emerald-400 shrink-0 fill-current" />
                  )}
                  {hiddenProjSet.has(project.id) && (
                    <EyeOff
                      className="w-3 h-3 text-[var(--text-muted)] shrink-0"
                      title="Hidden from All tab"
                    />
                  )}
                </span>
                <span className="text-[10px] text-[var(--text-muted)] shrink-0 tabular-nums">
                  {project.last_message ? formatTime(project.last_message.created_at) : ''}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 mt-0.5">
                <span className="text-[11px] text-[var(--text-secondary)] truncate">
                  {renderLastMessage(project.last_message)}
                </span>

                <div className="flex items-center gap-1 shrink-0">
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
                </div>
              </div>

              {project.total_tasks > 0 && (
                <div className="mt-1 flex items-center gap-2">
                  <div className="flex-1 h-1 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                    <div
                      style={{ width: `${progressPct}%`, backgroundColor: accent }}
                      className="h-full rounded-full transition-all"
                    />
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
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
            className="mr-1.5 p-2 rounded-lg opacity-75 hover:opacity-100 hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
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
    <aside className="w-full md:w-[304px] lg:w-[348px] xl:w-[372px] shrink-0 h-full flex flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] select-none">
      {/* Top Personal App Bar */}
      <div className="px-3.5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 bg-[var(--bg-header)] border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/icon.svg"
            alt="TaskChat"
            className="w-9 h-9 rounded-xl shadow-sm shrink-0"
          />
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-[var(--text-primary)] leading-tight truncate">
              TaskChat
            </h1>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">
              Personal Tasks &amp; Voice
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenCloud}
            title={isCloudConnected ? 'Personal Supabase Cloud Connected (QR & Links)' : 'Connect Your Free Supabase Cloud'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
              isCloudConnected
                ? 'border-emerald-500/35 bg-emerald-500/15 text-[var(--fg-emerald)] hover:bg-emerald-500/25'
                : 'border-amber-500/35 bg-amber-500/15 text-[var(--fg-amber)] hover:bg-amber-500/25'
            }`}
          >
            <Cloud className="w-3.5 h-3.5" />
            <span>{isCloudConnected ? 'Cloud' : 'Local'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSearch}
            title="Search all projects (Ctrl+K)"
            aria-label="Global search"
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings, Password, Notifications & Backup"
            aria-label="Settings"
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>

          {hasPassword && (
            <button
              type="button"
              onClick={onLockNow}
              title="Lock Workspace"
              aria-label="Lock workspace"
              className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--fg-amber)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <Lock className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Quick Create + Smart Views (Mobile: 3-button bar + dropdown, Desktop: filter + 2-button bar) */}
      <div
        ref={mobileSmartRef}
        className="relative px-3 py-2 border-b border-[var(--border-subtle)] space-y-2"
      >
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] focus-within:border-emerald-500 transition">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter projects..."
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
        </div>

        {/* Desktop 2-button row */}
        <div className="hidden md:grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onNewCategory()}
            title="Create Category"
            className="px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input-field)] hover:bg-[var(--bg-active)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5 text-emerald-500" />
            <span>New Category</span>
          </button>
          <button
            type="button"
            onClick={() => onNewProject(activeCategoryObj?.id || null)}
            title="Create Project"
            className="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>New Project</span>
          </button>
        </div>

        {/* Mobile 3-button row: New Category, New Project, Smart Views dropdown */}
        <div className="grid grid-cols-3 gap-1.5 md:hidden">
          <button
            type="button"
            onClick={() => {
              setMobileSmartOpen(false);
              onNewCategory();
            }}
            title="Create Category"
            className="px-2 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input-field)] hover:bg-[var(--bg-active)] text-[11px] font-semibold text-[var(--text-primary)] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="truncate">Category</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileSmartOpen(false);
              onNewProject(activeCategoryObj?.id || null);
            }}
            title="Create Project"
            className="px-2 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer shadow-xs whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
            <span className="truncate">Project</span>
          </button>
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
            className={`px-2 py-2 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap transition touch-manipulation ${
              mobileSmartOpen || activeView?.kind === 'smart'
                ? 'border-amber-500/45 bg-amber-500/15 text-[var(--fg-amber)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-input-field)] text-[var(--text-primary)] hover:bg-[var(--bg-active)]'
            }`}
          >
            <span className="truncate pointer-events-none">Smart Views</span>
            {Number(smartCounts.pending || 0) > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-[var(--fg-amber)] border border-amber-500/30 text-[10px] font-bold tabular-nums shrink-0 pointer-events-none">
                {smartCounts.pending}
              </span>
            )}
            <ChevronDown
              className={`w-3 h-3 shrink-0 transition-transform pointer-events-none ${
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

        {/* WhatsApp-Style Category Filter Bar + Dropdown Manager */}
        <div
          ref={catDropdownRef}
          className="relative px-3 py-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5"
        >
          <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => selectCategoryTab('all')}
              className={`shrink-0 px-2.5 py-1 rounded-lg border text-xs transition cursor-pointer ${
                resolvedCategoryTab === 'all'
                  ? 'bg-emerald-500/18 border-emerald-500/35 text-[var(--fg-emerald)] font-semibold'
                  : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] font-medium'
              }`}
            >
              All
            </button>

            {categories.map((cat) => {
              const stats = categoryCounts.counts.get(cat.id) || { pending: 0, total: 0 };
              const active = resolvedCategoryTab === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => selectCategoryTab(cat.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition cursor-pointer ${
                    active
                      ? 'bg-emerald-500/18 border-emerald-500/35 text-[var(--fg-emerald)] font-semibold'
                      : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] font-medium'
                  }`}
                >
                  <span className="truncate max-w-[130px]">{cat.name}</span>
                  {stats.pending > 0 && (
                    <span className="text-[11px] opacity-85 tabular-nums font-semibold">
                      {stats.pending}
                    </span>
                  )}
                </button>
              );
            })}

            {categoryCounts.generalTotal > 0 && (
              <button
                type="button"
                onClick={() => selectCategoryTab('general')}
                className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition cursor-pointer ${
                  resolvedCategoryTab === 'general'
                    ? 'bg-emerald-500/18 border-emerald-500/35 text-[var(--fg-emerald)] font-semibold'
                    : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] font-medium'
                }`}
              >
                <span>General</span>
                {categoryCounts.generalPending > 0 && (
                  <span className="text-[11px] opacity-85 tabular-nums font-semibold">
                    {categoryCounts.generalPending}
                  </span>
                )}
              </button>
            )}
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
            className={`relative z-40 w-8 h-8 md:w-7 md:h-7 rounded-lg border flex items-center justify-center shrink-0 transition cursor-pointer touch-manipulation ${
              catDropdownOpen
                ? 'border-emerald-500/40 bg-emerald-500/15 text-[var(--fg-emerald)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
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
        <div className="px-2 py-2 space-y-1">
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
                    ? `No projects in ${activeCategoryObj.name} yet.`
                    : 'No projects yet.'}
              </p>
              {!query && (
                <button
                  type="button"
                  onClick={() => onNewProject(activeCategoryObj?.id || null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-[var(--fg-emerald)] text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {activeCategoryObj ? `Add project to ${activeCategoryObj.name}` : 'New Project'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            displayedProjects.map(renderProjectRow)
          )}
        </div>
      </div>
    </aside>
  );
}
