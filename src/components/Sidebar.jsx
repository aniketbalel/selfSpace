import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  Archive,
  ArrowLeftRight,
  Bell,
  Bookmark,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  Edit2,
  Eraser,
  EyeOff,
  FolderPlus,
  HardDrive,
  Link2,
  Lock,
  MessageSquare,
  Mic,
  MoreHorizontal,
  MoreVertical,
  NotebookPen,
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
import {
  HUB_TABS_META,
  moveHubTabInOrder,
  normalizeDefaultHubTab,
  normalizeHubTabOrder,
  reorderHubTabs,
  resolveStartupHubTab,
} from '../lib/superFeatures.js';
import { MobileActionSheet, ThemedConfirmModal } from './MobileSheet.jsx';
import { WebExpensesPanel, WebSavesBoard } from './SuperHubViews.jsx';

const ACTIVE_CAT_TAB_KEY = 'taskchat_active_category_tab_v1';
const NAV_TIP_DISMISSED_KEY = 'selfspace_nav_customize_tip_v1';

function readSavedCategoryTab() {
  try {
    return localStorage.getItem(ACTIVE_CAT_TAB_KEY) || 'all';
  } catch {
    return 'all';
  }
}

export default function Sidebar({
  hubMode: hubModeProp,
  onChangeHubMode,
  hubTabOrder = ['chats', 'saves', 'spend'],
  defaultHubTab = 'auto',
  onSaveHubNavPrefs,
  isCloudConnected = false,
  hasPassword = false,
  categories = [],
  hiddenCategoryIds = [],
  hiddenProjectIds = [],
  folderProjectIds = [],
  projects = [],
  allMessages = [],
  linkMeta = {},
  expenses = [],
  moneyAccounts = [],
  moneyAccountGroups = [],
  customMoneyCategories = [],
  moneySubcategories = {},
  moneyTags = [],
  defaultCurrency = '₹',
  onUpdateLinkMeta,
  onSaveExpenses,
  onSaveMoneyAccounts,
  onSaveMoneyAccountGroups,
  onSaveCustomMoneyCategories,
  onSaveMoneySubcategories,
  onSaveMoneyTags,
  onSaveDefaultCurrency,
  onQuickSaveToFolder,
  onDeleteSavedMessage,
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
  const [localHubMode, setLocalHubMode] = useState('chats');
  const hubMode = hubModeProp ?? localHubMode;
  const setHubMode = (next) => {
    setLocalHubMode(next);
    onChangeHubMode?.(next);
  };
  const [showNavTip, setShowNavTip] = useState(() => {
    try {
      return localStorage.getItem(NAV_TIP_DISMISSED_KEY) !== '1';
    } catch {
      return false;
    }
  });
  const dismissNavTip = () => {
    setShowNavTip(false);
    try {
      localStorage.setItem(NAV_TIP_DISMISSED_KEY, '1');
    } catch {
      // ignore
    }
  };
  const [navEditMode, setNavEditMode] = useState(false);
  const [dragTabId, setDragTabId] = useState(null);
  const [dragOverTabId, setDragOverTabId] = useState(null);
  const longPressTimerRef = useRef(null);
  const clearTabLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };
  useEffect(() => () => clearTabLongPress(), []);
  const orderedTabIds = useMemo(() => normalizeHubTabOrder(hubTabOrder), [hubTabOrder]);
  const normDefaultTab = normalizeDefaultHubTab(defaultHubTab);
  const effectiveStartupTab = resolveStartupHubTab(orderedTabIds, normDefaultTab);
  const HUB_TAB_STYLES = {
    chats: {
      label: HUB_TABS_META.chats.label,
      Icon: NotebookPen,
      activeBorder: 'border-emerald-500/60',
      activeBg: 'bg-emerald-500/18',
      activeIcon: 'text-[var(--fg-emerald)]',
      idleIcon: 'text-[var(--fg-emerald)]/70',
      activeText: 'text-[var(--fg-emerald)]',
      dotBg: 'bg-emerald-400',
    },
    saves: {
      label: HUB_TABS_META.saves.label,
      Icon: Bookmark,
      activeBorder: 'border-sky-500/60',
      activeBg: 'bg-sky-500/18',
      activeIcon: 'text-[var(--fg-sky)]',
      idleIcon: 'text-[var(--fg-sky)]/70',
      activeText: 'text-[var(--fg-sky)]',
      dotBg: 'bg-sky-400',
    },
    spend: {
      label: HUB_TABS_META.spend.label,
      Icon: Wallet,
      activeBorder: 'border-amber-500/60',
      activeBg: 'bg-amber-500/18',
      activeIcon: 'text-[var(--fg-amber)]',
      idleIcon: 'text-[var(--fg-amber)]/70',
      activeText: 'text-[var(--fg-amber)]',
      dotBg: 'bg-amber-400',
    },
  };
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  const lastScrollTopRef = useRef(0);
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [spendSettingsOpen, setSpendSettingsOpen] = useState(false);
  const topMenuRef = useRef(null);

  const handlePaneScroll = (e) => {
    const y = e?.currentTarget?.scrollTop ?? 0;
    const prev = lastScrollTopRef.current;
    const delta = y - prev;
    if (y <= 12) {
      if (headerCollapsed) setHeaderCollapsed(false);
    } else if (delta > 14 && y > 48 && !headerCollapsed) {
      setHeaderCollapsed(true);
    } else if (delta < -14 && headerCollapsed) {
      setHeaderCollapsed(false);
    }
    lastScrollTopRef.current = y;
  };
  const [filterText, setFilterText] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [desktopCreateOpen, setDesktopCreateOpen] = useState(false);
  const [mobileFabOpen, setMobileFabOpen] = useState(false);
  const [menuProjectId, setMenuProjectId] = useState(null);
  const [mobileActionProject, setMobileActionProject] = useState(null);
  const [mobileTopMenuOpen, setMobileTopMenuOpen] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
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

  useEffect(() => {
    if (!topMenuOpen) return undefined;
    const onPointerDown = (e) => {
      if (topMenuRef.current && !topMenuRef.current.contains(e.target)) {
        setTopMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setTopMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [topMenuOpen]);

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
    const fSet = new Set(Array.isArray(folderProjectIds) ? folderProjectIds : []);
    const counts = new Map(categories.map((c) => [c.id, { pending: 0, total: 0 }]));
    let generalPending = 0;
    let generalTotal = 0;

    for (const p of projects) {
      if (fSet.has(p.id)) continue;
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
  }, [categories, projects, folderProjectIds]);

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
        (p) =>
          !folderProjSet.has(p.id) &&
          !hiddenProjSet.has(p.id) &&
          (!p.category_id || !hiddenCatSet.has(p.category_id))
      ).length,
    [projects, folderProjSet, hiddenCatSet, hiddenProjSet]
  );

  const displayedProjects = useMemo(() => {
    if (resolvedCategoryTab === 'all') {
      return visibleProjects.filter(
        (p) =>
          !folderProjSet.has(p.id) &&
          !hiddenProjSet.has(p.id) &&
          (!p.category_id || !hiddenCatSet.has(p.category_id))
      );
    }
    if (resolvedCategoryTab === 'general') {
      return grouped.generalUncat.filter((p) => !folderProjSet.has(p.id));
    }
    return (grouped.byCat.get(resolvedCategoryTab) || []).filter((p) => !folderProjSet.has(p.id));
  }, [resolvedCategoryTab, visibleProjects, grouped, folderProjSet, hiddenCatSet, hiddenProjSet]);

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
    if (!desktopCreateOpen) return undefined;
    const onPointerDown = (e) => {
      if (createMenuRef.current && !createMenuRef.current.contains(e.target)) {
        setDesktopCreateOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setDesktopCreateOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [desktopCreateOpen]);

  const renderProjectRow = (project) => {
    const isSelected = activeView?.kind === 'project' && activeView.projectId === project.id;
    const isFolder = folderProjSet.has(project.id);
    const accent = project.color || (isFolder ? '#0ea5e9' : '#10b981');
    const progressPct =
      project.total_tasks > 0 ? Math.round((project.done_count / project.total_tasks) * 100) : 0;
    const menuOpen = menuProjectId === project.id;
    const isLinkLast = project.last_message?.content && /https?:\/\//i.test(project.last_message.content);
    const isEmptyCard = !project.last_message && project.total_tasks === 0;

    return (
      <div key={project.id} className="relative group">
        {/* Mobile: rounded Stitch/WhatsApp card. Desktop: sleek WhatsApp Web full-width row */}
        <div
          style={{
            borderColor: isSelected
              ? accent
              : project.due_count > 0
                ? 'rgba(245, 158, 11, 0.78)'
                : project.is_pinned
                  ? '#10b981'
                  : isFolder
                    ? 'rgba(56, 189, 248, 0.45)'
                    : 'var(--border-subtle)',
            backgroundColor: isSelected ? `${accent}18` : undefined,
          }}
          className={`flex items-start md:items-center gap-1 rounded-2xl border md:rounded-xl md:border-transparent md:border-b md:border-b-[var(--border-subtle)]/55 transition ${
            isSelected
              ? 'bg-[var(--bg-active)] md:bg-[var(--bg-active)]'
              : isEmptyCard
                ? 'bg-[var(--bg-sidebar)] hover:bg-[var(--bg-hover)] md:bg-transparent md:hover:bg-[var(--bg-hover)]/80'
                : 'bg-[var(--bg-bubble)]/85 hover:bg-[var(--bg-hover)] md:bg-transparent md:hover:bg-[var(--bg-hover)]/80'
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectProject(project.id)}
            className="flex-1 min-w-0 text-left flex items-center gap-2.5 px-2.5 py-2 cursor-pointer"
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
              className="w-9 h-9 md:w-10 md:h-10 rounded-full border flex items-center justify-center text-base md:text-lg shrink-0 overflow-hidden"
            >
              {!project.icon || project.icon === '📁' ? (
                <img src="/icon.svg?v=2" alt={project.name} className="w-full h-full object-cover" />
              ) : (
                project.icon
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-semibold text-[13.5px] text-[var(--text-primary)] truncate flex items-center gap-1">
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
                <span className="flex items-center gap-1 shrink-0">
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
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      setMobileActionProject(project);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.stopPropagation();
                        setMobileActionProject(project);
                      }
                    }}
                    aria-label={`Options for ${project.name}`}
                    className="md:hidden p-1 -mr-1 rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                  >
                    <MoreHorizontal className="w-4 h-4" />
                  </span>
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
                    (project.message_count ?? project.total_tasks ?? 0) > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-[var(--fg-sky)] text-[10px] font-semibold tabular-nums">
                        {project.message_count ?? project.total_tasks ?? 0} saved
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
                <div className="mt-1 flex items-center gap-2">
                  <div className="flex-1 h-1 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                    <div
                      style={{ width: `${progressPct}%`, backgroundColor: project.due_count > 0 ? '#f59e0b' : accent }}
                      className="h-full rounded-full transition-all"
                    />
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] tabular-nums font-semibold">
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
            className="hidden md:flex mr-1.5 p-2 rounded-lg opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 transition"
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
    <aside
      className={`relative w-full shrink-0 h-full flex flex-col bg-[var(--bg-app)] md:bg-[var(--bg-sidebar)] select-none ${
        hubMode === 'chats'
          ? 'md:w-[320px] lg:w-[368px] xl:w-[400px] border-r border-[var(--border-subtle)]'
          : 'md:w-full md:border-r-0'
      }`}
    >
      {/* Safe-area top wrapper so collapsed 3-pill nav never clips under phone notch */}
      <div className="bg-[var(--bg-header)] pt-[max(0.45rem,env(safe-area-inset-top))] shrink-0">
      {/* Compact Collapsible Top App Bar (overflow-visible when expanded so dropdowns aren't clipped) */}
      <div
        className={`relative z-30 px-3 bg-[var(--bg-header)] flex items-center justify-between gap-2 transition-all duration-200 ease-out ${
          headerCollapsed
            ? 'max-h-0 opacity-0 pb-0 overflow-hidden pointer-events-none'
            : 'max-h-16 opacity-100 pb-1.5 overflow-visible'
        }`}
      >
        <button
          type="button"
          onClick={onOpenCloud}
          title={
            isCloudConnected
              ? 'Cloud synced — click to manage'
              : 'Local mode — click to connect Cloud'
          }
          aria-label={isCloudConnected ? 'Cloud synced' : 'Local mode'}
          className="flex items-center gap-2 min-w-0 min-h-[38px] pr-1.5 rounded-xl hover:bg-[var(--bg-hover)]/60 transition cursor-pointer"
        >
          <img
            src="/icon.svg?v=2"
            alt="SelfSpace"
            className="w-7 h-7 rounded-lg shadow-sm shrink-0"
          />
          <h1 className="text-[16px] md:text-[15px] font-bold text-[var(--text-primary)] leading-none tracking-tight truncate">
            SelfSpace
          </h1>
          <span
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
              isCloudConnected
                ? 'bg-emerald-500/15 text-[var(--fg-emerald)]'
                : 'bg-sky-500/15 text-[var(--fg-sky)]'
            }`}
          >
            {isCloudConnected ? (
              <Cloud className="w-3.5 h-3.5" />
            ) : (
              <HardDrive className="w-3.5 h-3.5" />
            )}
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {/* Desktop quick-create (+) dropdown */}
          <div ref={createMenuRef} className="relative hidden md:block">
            <button
              type="button"
              onClick={() => setDesktopCreateOpen((v) => !v)}
              title="New Project, Folder, or Category"
              aria-label="Create new"
              aria-expanded={desktopCreateOpen}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                desktopCreateOpen
                  ? 'bg-emerald-500/20 text-[var(--fg-emerald)]'
                  : 'bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)]'
              }`}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
            </button>
            {desktopCreateOpen && (
              <div className="absolute right-0 top-full mt-2 z-40 w-60 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl p-1.5 space-y-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setDesktopCreateOpen(false);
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
                    setDesktopCreateOpen(false);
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
                    setDesktopCreateOpen(false);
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

          {/* Mobile inline search toggle (only in Chats) */}
          {hubMode === 'chats' && (
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen((v) => {
                  if (v) setFilterText('');
                  return !v;
                });
              }}
              aria-label="Filter projects"
              className={`md:hidden w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                mobileSearchOpen
                  ? 'bg-emerald-500/20 text-[var(--fg-emerald)]'
                  : 'bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>
          )}

          {/* Desktop global search */}
          <button
            type="button"
            onClick={onOpenSearch}
            title="Search all projects & folders (Ctrl+K)"
            aria-label="Global search"
            className="hidden md:flex w-8 h-8 rounded-full bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] items-center justify-center cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          {hasPassword && (
            <button
              type="button"
              onClick={onLockNow}
              title="Lock Workspace"
              aria-label="Lock workspace"
              className="w-8 h-8 rounded-full bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--fg-amber)] hover:bg-[var(--bg-active)] flex items-center justify-center cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
          )}

          <div ref={topMenuRef} className="relative">
            {/* Mobile opens themed bottom sheet; Desktop opens popover */}
            <button
              type="button"
              onClick={() => setMobileTopMenuOpen(true)}
              title="Options & Settings"
              aria-label="More options"
              className="md:hidden w-8 h-8 rounded-full bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] flex items-center justify-center cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setTopMenuOpen((v) => !v)}
              title="Options & Settings"
              aria-label="More options"
              aria-expanded={topMenuOpen}
              className="hidden md:flex w-8 h-8 rounded-full bg-[var(--bg-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] items-center justify-center cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {topMenuOpen && (
              <div className="absolute right-0 top-full mt-2 z-50 w-60 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl p-1.5 space-y-0.5 text-xs">
                {hubMode === 'chats' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setTopMenuOpen(false);
                        onNewProject(activeCategoryObj?.id || null, { isFolder: false });
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-left cursor-pointer"
                    >
                      <CheckSquare className="w-4 h-4 text-[var(--fg-emerald)] shrink-0" />
                      <div className="font-semibold text-[var(--text-primary)]">New Project</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTopMenuOpen(false);
                        onNewCategory();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-left cursor-pointer"
                    >
                      <FolderPlus className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                      <div className="font-semibold text-[var(--text-primary)]">New Category</div>
                    </button>
                  </>
                )}
                {hubMode === 'saves' && (
                  <button
                    type="button"
                    onClick={() => {
                      setTopMenuOpen(false);
                      onNewProject(null, { isFolder: true });
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-left cursor-pointer"
                  >
                    <FolderPlus className="w-4 h-4 text-[var(--fg-sky)] shrink-0" />
                    <div className="font-semibold text-[var(--text-primary)]">Add Folder</div>
                  </button>
                )}
                {hubMode === 'spend' && (
                  <button
                    type="button"
                    onClick={() => {
                      setTopMenuOpen(false);
                      setSpendSettingsOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-left cursor-pointer"
                  >
                    <Wallet className="w-4 h-4 text-[var(--fg-amber)] shrink-0" />
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">Spend Settings</div>
                      <div className="text-[10px] text-[var(--text-muted)]">Groups, accounts, categories &amp; currency</div>
                    </div>
                  </button>
                )}
                <div className="my-1 border-t border-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={() => {
                    setTopMenuOpen(false);
                    setHeaderCollapsed(false);
                    dismissNavTip();
                    setNavEditMode(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-left cursor-pointer"
                >
                  <ArrowLeftRight className="w-4 h-4 text-[var(--fg-emerald)] shrink-0" />
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">Reorder Tabs &amp; Startup</div>
                    <div className="text-[10px] text-[var(--text-muted)]">Move Spend, Notes or Saves &amp; pick opening tab</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTopMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[var(--bg-hover)] text-left cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">Global Settings</div>
                    <div className="text-[10px] text-[var(--text-muted)]">Storage Manager, Cloud &amp; Security</div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Compact Movable 3-Pill Navigation Bar (Notes | Saves | Spend) */}
      <div className="px-3 pb-1.5 pt-1 bg-[var(--bg-header)] border-b border-[var(--border-subtle)]">
        <div className={`flex items-center gap-1.5 ${hubMode !== 'chats' ? 'md:max-w-lg md:mx-auto' : ''}`}>
          {headerCollapsed && (
            <button
              type="button"
              onClick={() => setHeaderCollapsed(false)}
              title="Show SelfSpace header"
              aria-label="Show SelfSpace header"
              className="w-7 h-7 rounded-lg bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-[var(--text-secondary)] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          )}
          <div className="flex-1 grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--bg-hover)] border border-[var(--border-subtle)]">
            {orderedTabIds.map((id, idx) => {
              const cfg = HUB_TAB_STYLES[id];
              const { label, Icon, activeBorder, activeBg, activeIcon, idleIcon, activeText, dotBg } = cfg;
              const active = hubMode === id;
              const isDropTarget = dragOverTabId === id && dragTabId && dragTabId !== id;
              const isStartup = effectiveStartupTab === id;
              return (
                <div
                  key={id}
                  draggable
                  onDragStart={(e) => {
                    setDragTabId(id);
                    try {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', id);
                    } catch {
                      // ignore
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (dragOverTabId !== id) setDragOverTabId(id);
                  }}
                  onDragLeave={() => {
                    if (dragOverTabId === id) setDragOverTabId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const fromId =
                      dragTabId ||
                      (() => {
                        try {
                          return e.dataTransfer.getData('text/plain');
                        } catch {
                          return '';
                        }
                      })();
                    setDragTabId(null);
                    setDragOverTabId(null);
                    if (fromId && fromId !== id) {
                      const next = reorderHubTabs(orderedTabIds, fromId, id);
                      onSaveHubNavPrefs?.({ hubTabOrder: next });
                      if (showNavTip) dismissNavTip();
                    }
                  }}
                  onDragEnd={() => {
                    setDragTabId(null);
                    setDragOverTabId(null);
                  }}
                  className={`flex items-center min-w-0 rounded-[9px] transition ${
                    active
                      ? `${activeBg} ${activeText} border ${activeBorder} shadow-xs`
                      : 'text-[var(--text-primary)]/75 border border-transparent hover:bg-[var(--bg-active)]/60 hover:text-[var(--text-primary)]'
                  } ${dragTabId === id ? 'opacity-50' : ''} ${
                    isDropTarget ? 'ring-2 ring-emerald-400/75' : ''
                  }`}
                >
                  {navEditMode && (
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSaveHubNavPrefs?.({ hubTabOrder: moveHubTabInOrder(orderedTabIds, id, -1) });
                      }}
                      aria-label={`Move ${label} left`}
                      title={`Move ${label} left`}
                      className="pl-1 pr-0.5 py-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-25 cursor-pointer disabled:cursor-default shrink-0"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    title={navEditMode ? 'Tap arrows or drag to reorder' : 'Drag or long-press to reorder'}
                    onPointerDown={(e) => {
                      if (e.pointerType !== 'touch') return;
                      clearTabLongPress();
                      longPressTimerRef.current = setTimeout(() => {
                        setNavEditMode(true);
                        if (showNavTip) dismissNavTip();
                      }, 420);
                    }}
                    onPointerUp={clearTabLongPress}
                    onPointerCancel={clearTabLongPress}
                    onPointerMove={clearTabLongPress}
                    onClick={() => {
                      if (navEditMode) return;
                      setHubMode(id);
                      setHeaderCollapsed(false);
                      lastScrollTopRef.current = 0;
                    }}
                    className={`flex-1 min-w-0 flex items-center justify-center gap-1 py-1.5 ${
                      navEditMode ? 'px-0.5 cursor-grab active:cursor-grabbing' : 'px-1.5 cursor-pointer'
                    } text-xs font-bold`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? activeIcon : idleIcon}`} />
                    <span className="truncate">{label}</span>
                    {navEditMode && isStartup && (
                      <span
                        title="Opens first on launch"
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotBg}`}
                      />
                    )}
                  </button>
                  {navEditMode && (
                    <button
                      type="button"
                      disabled={idx === orderedTabIds.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSaveHubNavPrefs?.({ hubTabOrder: moveHubTabInOrder(orderedTabIds, id, 1) });
                      }}
                      aria-label={`Move ${label} right`}
                      title={`Move ${label} right`}
                      className="pr-1 pl-0.5 py-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-25 cursor-pointer disabled:cursor-default shrink-0"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              setNavEditMode((v) => !v);
              if (showNavTip) dismissNavTip();
            }}
            title="Move tabs & choose what opens first"
            aria-label="Customize navigation order"
            aria-pressed={navEditMode}
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border transition cursor-pointer ${
              navEditMode
                ? 'bg-emerald-500/20 border-emerald-500/60 text-[var(--fg-emerald)]'
                : 'bg-[var(--bg-hover)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)]'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Inline Reorder & Startup Picker Panel */}
        {navEditMode && (
          <div className={`mt-2 p-2.5 rounded-xl border border-emerald-500/35 bg-[var(--bg-sidebar)] text-xs space-y-2 ${hubMode !== 'chats' ? 'md:max-w-lg md:mx-auto' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Tap ‹ › above (or drag tabs) to reorder
              </span>
              <button
                type="button"
                onClick={() => setNavEditMode(false)}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold text-[11px] cursor-pointer hover:bg-emerald-400 shrink-0"
              >
                Done
              </button>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)] mr-0.5">
                Opens first:
              </span>
              {[
                { id: 'auto', label: `1st Tab (${HUB_TAB_STYLES[orderedTabIds[0]].label})` },
                { id: 'chats', label: 'Notes' },
                { id: 'saves', label: 'Saves' },
                { id: 'spend', label: 'Spend' },
              ].map((opt) => {
                const selected = normDefaultTab === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSaveHubNavPrefs?.({ defaultHubTab: opt.id })}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition ${
                      selected
                        ? 'bg-emerald-500/20 border-emerald-500/60 text-[var(--fg-emerald)]'
                        : 'bg-[var(--bg-hover)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* First-Time Onboarding Guide Card */}
        {showNavTip && !navEditMode && (
          <div className={`mt-2 p-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 space-y-2 ${hubMode !== 'chats' ? 'md:max-w-lg md:mx-auto' : ''}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--fg-emerald)]">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>Customize Top Tabs &amp; Startup View</span>
              </div>
              <button
                type="button"
                onClick={dismissNavTip}
                aria-label="Dismiss tip"
                className="p-0.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
              Use Spend or Notes more? Drag any tab above, long-press a tab, or tap{' '}
              <span className="font-bold text-[var(--text-primary)]">⇄</span> to move Spend, Notes, and Saves in any order. Your 1st tab opens automatically when SelfSpace starts.
            </p>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  dismissNavTip();
                  setNavEditMode(true);
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-bold hover:bg-emerald-400 cursor-pointer"
              >
                Try Reordering
              </button>
              <button
                type="button"
                onClick={() => {
                  dismissNavTip();
                  onSaveHubNavPrefs?.({ hubTabOrder: ['spend', 'chats', 'saves'], defaultHubTab: 'auto' });
                  setHubMode('spend');
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/50 text-[var(--fg-amber)] text-[11px] font-bold hover:bg-amber-500/30 cursor-pointer"
              >
                Put Spend First
              </button>
              <button
                type="button"
                onClick={dismissNavTip}
                className="px-2.5 py-1 rounded-lg bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] text-[11px] font-semibold hover:text-[var(--text-primary)] cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </div>
      </div>{/* End safe-area top wrapper */}

      {hubMode === 'saves' ? (
        <div className="flex-1 min-h-0 flex flex-col w-full md:max-w-4xl md:mx-auto">
          <WebSavesBoard
            messages={allMessages}
            projects={projects}
            folderProjectIds={folderProjectIds}
            linkMeta={linkMeta}
            onUpdateLinkMeta={onUpdateLinkMeta}
            onAddFolder={() => onNewProject(null, { isFolder: true, lockThreadType: true })}
            onEditFolder={(folder) => setMobileActionProject(folder)}
            onRestoreFolder={(folder) => onUpdateProject?.(folder.id, { is_archived: false })}
            onQuickSave={onQuickSaveToFolder}
            onDeleteMessage={onDeleteSavedMessage}
            onOpenProject={(projectId) => onSelectProject(projectId)}
            onScroll={handlePaneScroll}
          />
        </div>
      ) : hubMode === 'spend' ? (
        <div className="flex-1 min-h-0 flex flex-col w-full md:max-w-4xl md:mx-auto">
          <WebExpensesPanel
            expenses={expenses}
            moneyAccounts={moneyAccounts}
            moneyAccountGroups={moneyAccountGroups}
            customMoneyCategories={customMoneyCategories}
            moneySubcategories={moneySubcategories}
            moneyTags={moneyTags}
            defaultCurrency={defaultCurrency}
            messages={allMessages}
            projects={projects}
            settingsOpen={spendSettingsOpen}
            onCloseSettings={() => setSpendSettingsOpen(false)}
            onOpenSettings={() => setSpendSettingsOpen(true)}
            onSaveExpenses={onSaveExpenses}
            onSaveAccounts={onSaveMoneyAccounts}
            onSaveAccountGroups={onSaveMoneyAccountGroups}
            onSaveCustomCategories={onSaveCustomMoneyCategories}
            onSaveSubcategories={onSaveMoneySubcategories}
            onSaveMoneyTags={onSaveMoneyTags}
            onSaveDefaultCurrency={onSaveDefaultCurrency}
            onScroll={handlePaneScroll}
          />
        </div>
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

      {/* Mobile summary strip + Smart Views dropdown + Category bar (reordered via flex order: mobile = Categories above Smart Views; desktop = Smart Views above Categories) */}
      <div className="flex flex-col shrink-0">
      <div
        ref={mobileSmartRef}
        className="order-2 relative px-3 py-1.5 md:hidden space-y-1.5"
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
            {Number(smartCounts.pending || 0) + Number(smartCounts.reminders || 0) > 0 && (
              <span className="text-[11px] font-bold text-amber-500 tabular-nums shrink-0 pointer-events-none">
                {Number(smartCounts.pending || 0) + Number(smartCounts.reminders || 0)}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 transition-transform pointer-events-none ${
                mobileSmartOpen ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {/* Mobile Smart Views Dropdown Panel (carded 2x2 grid matching Android) */}
        {mobileSmartOpen && (
          <div className="md:hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] p-2.5 grid grid-cols-2 gap-2 shadow-lg">
            {[
              { id: 'pending', label: 'Pending', count: Number(smartCounts.pending || 0), Icon: Clock, color: 'text-amber-500', activeCls: 'border-amber-500/50 bg-[var(--bg-active)]' },
              { id: 'reminders', label: 'Reminders', count: Number(smartCounts.reminders || 0), Icon: AlarmClock, color: 'text-[var(--fg-emerald)]', activeCls: 'border-emerald-500/50 bg-[var(--bg-active)]' },
              { id: 'starred', label: 'Starred', count: Number(smartCounts.starred || 0), Icon: Star, color: 'text-yellow-500', activeCls: 'border-yellow-500/50 bg-[var(--bg-active)]' },
              { id: 'voice', label: 'Voice Notes', count: Number(smartCounts.voice || 0), Icon: Mic, color: 'text-[var(--fg-sky)]', activeCls: 'border-sky-500/50 bg-[var(--bg-active)]' },
            ].map(({ id, label, count, Icon, color, activeCls }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMobileSmartOpen(false);
                  onSelectSmartView(id);
                }}
                className={`flex items-center justify-between gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  activeView?.kind === 'smart' && activeView.view === id
                    ? `${activeCls} text-[var(--text-primary)]`
                    : 'border-[var(--border-subtle)] bg-[var(--bg-bubble)] text-[var(--text-primary)]'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${color}`} />
                  <span className="truncate">{label}</span>
                </span>
                <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums shrink-0">
                  {count}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Desktop Smart Views (mobile uses the compact Smart Views button + dropdown above) */}
      <div className="hidden md:block md:order-1 px-2.5 pt-2 pb-2 border-b border-[var(--border-subtle)]">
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
          className="order-1 md:order-2 relative px-3 py-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5 bg-[var(--bg-header)]/90"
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
                  style={active && cat.color ? { borderColor: cat.color } : undefined}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 md:px-2.5 md:py-1 rounded-full md:rounded-lg border text-xs transition cursor-pointer ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-[var(--fg-emerald)] font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-hover)] md:bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] font-medium'
                  }`}
                >
                  <span className="text-xs leading-none">{cat.icon || '📂'}</span>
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
                      <span className="text-xs leading-none shrink-0">{cat.icon || '📂'}</span>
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
      </div>

      <div className="flex-1 overflow-y-auto" onScroll={handlePaneScroll}>
        {/* Flat WhatsApp-Style Project List + Optional Archived Section at bottom */}
        <div className="px-2.5 md:px-2 py-2 pb-24 md:pb-3 space-y-2 md:space-y-0.5">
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

          {archivedProjects.length > 0 && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowArchived((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Archive className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                  <span>Archived ({archivedProjects.length})</span>
                </span>
                <ChevronRight
                  className={`w-4 h-4 text-[var(--text-muted)] transition-transform ${showArchived ? 'rotate-90' : ''}`}
                />
              </button>
              {showArchived && (
                <div className="mt-1.5 space-y-1">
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
        </div>
      </div>

      {/* Mobile Web: WhatsApp-Style Floating Action Button */}
      <button
        type="button"
        onClick={() => setMobileFabOpen((v) => !v)}
        aria-label="New project or folder"
        className="md:hidden absolute right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 w-14 h-14 rounded-2xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] active:scale-95 text-[var(--accent-fg)] shadow-xl flex items-center justify-center transition cursor-pointer"
      >
        <Plus className={`w-6 h-6 stroke-[2.5] transition-transform ${mobileFabOpen ? 'rotate-45' : ''}`} />
      </button>

      {/* Mobile Action Sheet for Chats FAB */}
      <MobileActionSheet
        open={mobileFabOpen}
        title="Create New"
        subtitle="Start a task project, saved link folder, or category"
        onClose={() => setMobileFabOpen(false)}
        actions={[
          {
            label: 'New Project',
            subtitle: 'Tasks, checklists, voice notes & reminders',
            icon: CheckSquare,
            accent: true,
            onPress: () => onNewProject(activeCategoryObj?.id || null, { isFolder: false }),
          },
          {
            label: 'New Folder',
            subtitle: 'Save reels, shopping links & videos for later',
            icon: Bookmark,
            iconColor: 'var(--fg-sky)',
            onPress: () => onNewProject(activeCategoryObj?.id || null, { isFolder: true }),
          },
          {
            label: 'New Category',
            subtitle: 'Group projects & folders into tabs',
            icon: FolderPlus,
            onPress: () => onNewCategory(),
          },
        ]}
      />
      </>
      )}

      {/* Mobile Contextual Top Three-Dot Sheet (matches Android) */}
      <MobileActionSheet
        open={mobileTopMenuOpen}
        title={
          hubMode === 'spend'
            ? 'Spend Options'
            : hubMode === 'saves'
              ? 'Saves Options'
              : 'Notes Options'
        }
        onClose={() => setMobileTopMenuOpen(false)}
        actions={[
          ...(hubMode === 'chats'
            ? [
                {
                  label: 'New Project',
                  subtitle: 'Tasks, reminders & voice notes',
                  icon: CheckSquare,
                  accent: true,
                  onPress: () => onNewProject(activeCategoryObj?.id || null, { isFolder: false }),
                },
              ]
            : hubMode === 'saves'
              ? [
                  {
                    label: 'Add Folder',
                    subtitle: 'Save reels, shopping links & notes for later',
                    icon: FolderPlus,
                    iconColor: 'var(--fg-sky)',
                    onPress: () => onNewProject(null, { isFolder: true, lockThreadType: true }),
                  },
                ]
              : [
                  {
                    label: 'Spend Settings',
                    subtitle: 'Groups, accounts, categories & currency',
                    icon: Wallet,
                    iconColor: '#f59e0b',
                    onPress: () => setSpendSettingsOpen(true),
                  },
                ]),
          {
            label: 'Reorder Tabs & Startup',
            subtitle: 'Move Spend, Notes or Saves & pick opening tab',
            icon: ArrowLeftRight,
            iconColor: 'var(--fg-emerald)',
            onPress: () => {
              setHeaderCollapsed(false);
              dismissNavTip();
              setNavEditMode(true);
            },
          },
          {
            label: 'Global Settings',
            subtitle: 'Storage Manager, Cloud Sync, Theme & Security',
            icon: Settings,
            onPress: () => onOpenSettings(),
          },
        ]}
      />

      {/* Mobile Project / Folder Action Sheet (matches Android) */}
      <MobileActionSheet
        open={Boolean(mobileActionProject)}
        title={mobileActionProject?.name || ''}
        subtitle={
          mobileActionProject
            ? folderProjSet.has(mobileActionProject.id)
              ? `Saved Folder · ${mobileActionProject.message_count ?? mobileActionProject.total_tasks ?? 0} saved`
              : `${mobileActionProject.pending_count || 0} pending · ${mobileActionProject.done_count || 0} done`
            : undefined
        }
        headerIcon={
          mobileActionProject ? (
            <div
              style={{ backgroundColor: `${mobileActionProject.color || '#10b981'}26` }}
              className="w-10 h-10 rounded-full flex items-center justify-center text-lg"
            >
              {mobileActionProject.icon || '📁'}
            </div>
          ) : undefined
        }
        onClose={() => setMobileActionProject(null)}
        actions={
          mobileActionProject
            ? [
                {
                  label: folderProjSet.has(mobileActionProject.id)
                    ? 'Edit Folder Details'
                    : 'Edit Project Details',
                  subtitle: 'Rename, change type, category or visibility',
                  icon: Edit2,
                  onPress: () => onEditProject(mobileActionProject),
                },
                {
                  label: mobileActionProject.is_pinned ? 'Unpin' : 'Pin to Top',
                  icon: Pin,
                  accent: !mobileActionProject.is_pinned,
                  onPress: () =>
                    onUpdateProject(mobileActionProject.id, {
                      is_pinned: !mobileActionProject.is_pinned,
                    }),
                },
                {
                  label: mobileActionProject.is_archived
                    ? 'Restore from Archive'
                    : folderProjSet.has(mobileActionProject.id)
                      ? 'Archive Folder'
                      : 'Archive Project',
                  icon: Archive,
                  onPress: () =>
                    onUpdateProject(mobileActionProject.id, {
                      is_archived: !mobileActionProject.is_archived,
                    }),
                },
                {
                  label: folderProjSet.has(mobileActionProject.id) ? 'Clear Folder' : 'Clear Chat',
                  icon: Eraser,
                  iconColor: '#f59e0b',
                  onPress: () =>
                    setConfirmState({
                      title: folderProjSet.has(mobileActionProject.id) ? 'Clear folder?' : 'Clear chat?',
                      message: `Delete all saved items inside "${mobileActionProject.name}"?`,
                      confirmLabel: 'Clear',
                      danger: true,
                      onConfirm: () =>
                        onClearProjectChat?.(mobileActionProject, {
                          onlyDone: false,
                          skipConfirm: true,
                        }),
                    }),
                },
                {
                  label: folderProjSet.has(mobileActionProject.id) ? 'Delete Folder' : 'Delete Project',
                  icon: Trash2,
                  danger: true,
                  onPress: () =>
                    setConfirmState({
                      title: folderProjSet.has(mobileActionProject.id) ? 'Delete folder?' : 'Delete project?',
                      message: `Permanently delete "${mobileActionProject.name}" and all its items?`,
                      confirmLabel: 'Delete',
                      danger: true,
                      onConfirm: () =>
                        onDeleteProject?.(mobileActionProject, { skipConfirm: true }),
                    }),
                },
              ]
            : []
        }
      />

      <ThemedConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        danger={confirmState?.danger}
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          const fn = confirmState?.onConfirm;
          setConfirmState(null);
          fn?.();
        }}
      />
    </aside>
  );
}
