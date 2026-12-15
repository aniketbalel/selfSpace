import { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  Archive,
  Bell,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  Edit2,
  Eraser,
  FolderPlus,
  Inbox,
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

const COLLAPSED_CATS_KEY = 'taskchat_collapsed_categories_v1';

function readCollapsedCats() {
  try {
    const raw = localStorage.getItem(COLLAPSED_CATS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export default function Sidebar({
  isCloudConnected = false,
  hasPassword = false,
  categories = [],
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
  const [collapsedCats, setCollapsedCats] = useState(readCollapsedCats);

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === COLLAPSED_CATS_KEY) {
        setCollapsedCats(readCollapsedCats());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);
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

  const toggleCat = (key) => {
    setCollapsedCats((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(COLLAPSED_CATS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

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
            borderLeft: `3px solid ${isSelected ? accent : `${accent}66`}`,
            backgroundColor: isSelected ? `${accent}18` : undefined,
          }}
          className={`flex items-center gap-1 rounded-xl transition ${
            isSelected ? 'bg-[var(--bg-active)]' : 'hover:bg-[var(--bg-hover)]'
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectProject(project.id)}
            className="flex-1 min-w-0 text-left flex items-center gap-2.5 px-2.5 py-2 cursor-pointer"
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
                      style={{ backgroundColor: accent }}
                      className="min-w-[18px] h-[18px] px-1 rounded-md text-slate-950 text-[10px] font-bold flex items-center justify-center tabular-nums"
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

      {/* Filter + Quick Create Row (Clean 2-row responsive stack: never squishes filter input on mobile/tablet) */}
      <div className="px-3 py-2 border-b border-[var(--border-subtle)] space-y-2">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] focus-within:border-emerald-500 transition">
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
        <div className="grid grid-cols-2 gap-2">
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
            onClick={() => onNewProject(null)}
            title="Create Project"
            className="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>New Project</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Smart Views: compact 2x2 grid on mobile, full list on desktop, collapsible anytime */}
        <div className="px-2.5 pt-2 pb-2 border-b border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={toggleSmartCollapsed}
            className="w-full px-2 py-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span>Smart Views</span>
            <span className="inline-flex items-center gap-1">
              {smartCollapsed && Number(smartCounts.pending || 0) > 0 && (
                <span className="px-1.5 py-0.2 rounded-md bg-amber-500/20 text-[var(--fg-amber)] text-[10px] font-semibold tabular-nums">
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
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-[var(--fg-amber)] text-[10px] font-bold tabular-nums shrink-0">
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
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-[var(--fg-amber)] text-[11px] font-semibold tabular-nums">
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

        {/* Categories & Projects */}
        <div className="px-2 py-2.5 space-y-3">
          {categories.map((cat) => {
            const catProjects = grouped.byCat.get(cat.id) || [];
            const collapsed = Boolean(collapsedCats[`cat-${cat.id}`]);
            const catPending = catProjects.reduce((acc, p) => acc + (p.pending_count || 0), 0);

            return (
              <div key={cat.id} className="space-y-1">
                <div className="group/cat flex items-center justify-between px-2 py-1 rounded-lg hover:bg-[var(--bg-hover)]/60">
                  <button
                    type="button"
                    onClick={() => toggleCat(`cat-${cat.id}`)}
                    className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--text-secondary)] hover:text-[var(--text-primary)] min-w-0 cursor-pointer"
                  >
                    {collapsed ? (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{cat.icon}</span>
                    <span className="truncate">{cat.name}</span>
                    {catPending > 0 && (
                      <span className="px-1.5 py-0.2 rounded-md bg-[var(--surface-elevated)] text-[10px] font-semibold tabular-nums">
                        {catPending}
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-0.5 opacity-90 sm:opacity-0 group-hover/cat:opacity-100">
                    <button
                      type="button"
                      onClick={() => onNewProject(cat.id)}
                      title={`New project in ${cat.name}`}
                      className="p-1.5 rounded hover:bg-[var(--surface-elevated)] text-emerald-500 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditCategory(cat)}
                      title={`Edit ${cat.name}`}
                      className="p-1.5 rounded hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCategory(cat)}
                      title={`Delete ${cat.name}`}
                      className="p-1.5 rounded hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--fg-rose)] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {!collapsed && (
                  <div className="space-y-0.5 pl-1">
                    {catProjects.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => onNewProject(cat.id)}
                        className="w-full text-left px-3 py-1.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--fg-emerald)] cursor-pointer"
                      >
                        + Add project to {cat.name}
                      </button>
                    ) : (
                      catProjects.map(renderProjectRow)
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {grouped.generalUncat.length > 0 && (
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => toggleCat('general')}
                className="w-full flex items-center gap-1.5 px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {collapsedCats.general ? (
                  <ChevronRight className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <Inbox className="w-3.5 h-3.5 shrink-0" />
                <span>General ({grouped.generalUncat.length})</span>
              </button>
              {!collapsedCats.general && (
                <div className="space-y-0.5 pl-1">
                  {grouped.generalUncat.map(renderProjectRow)}
                </div>
              )}
            </div>
          )}

          {archivedProjects.length > 0 && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowArchived((v) => !v)}
                className="w-full px-2 py-1.5 text-left text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showArchived
                  ? `Hide Archived (${archivedProjects.length})`
                  : `Show Archived (${archivedProjects.length})`}
              </button>
              {showArchived &&
                archivedProjects.map((p) => (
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
      </div>
    </aside>
  );
}
