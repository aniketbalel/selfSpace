import { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Bookmark,
  ChevronRight,
  FolderPlus,
  Loader2,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  BOOKMARK_TAGS,
  classifyUrl,
  extractFirstUrl,
  getCachedLinkPreview,
  getHubTabAccent,
} from '../lib/superFeatures.js';
import LinkPreviewCard from './LinkPreviewCard.jsx';
import { ThemedConfirmModal } from './MobileSheet.jsx';

function formatShortLinkLabel(rawUrl, info) {
  const cached = getCachedLinkPreview(rawUrl);
  if (cached?.title) return cached.title;
  try {
    const u = new URL(rawUrl);
    const cleanPath = decodeURIComponent(u.pathname || '').replace(/\/+$/, '');
    if (cleanPath && cleanPath.length > 1) {
      const slug = cleanPath.split('/').filter(Boolean).pop() || '';
      if (slug && slug.length >= 4 && !/^[A-Za-z0-9_-]{8,15}$/.test(slug)) {
        return slug.replace(/[-_]+/g, ' ').slice(0, 56);
      }
      return `${info.domain}${cleanPath.slice(0, 28)}${cleanPath.length > 28 ? '…' : ''}`;
    }
  } catch {
    // ignore
  }
  return info.domain || rawUrl.replace(/^https?:\/\//i, '').slice(0, 44);
}

function extractNoteWithoutUrl(content, url) {
  if (!content || !url) return '';
  return String(content).replace(url, '').replace(/\s{2,}/g, ' ').trim();
}

export function WebSavesBoard({
  messages = [],
  projects = [],
  folderProjectIds = [],
  linkMeta = {},
  accent: accentProp,
  searchOpen = false,
  onCloseSearch,
  onUpdateLinkMeta,
  onAddFolder,
  onEditFolder,
  onRestoreFolder,
  onQuickSave,
  onDeleteMessage,
  onOpenProject,
  onScroll,
}) {
  const [activeFolderId, setActiveFolderId] = useState(null);
  const savesAccent = accentProp || getHubTabAccent('saves', undefined, false);
  const [filter, setFilter] = useState('all');
  const [savesQuery, setSavesQuery] = useState('');
  const [quickInput, setQuickInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [confirmDeleteMsg, setConfirmDeleteMsg] = useState(null);
  const [showArchivedFolders, setShowArchivedFolders] = useState(false);

  const folderSet = useMemo(
    () => new Set(Array.isArray(folderProjectIds) ? folderProjectIds : []),
    [folderProjectIds]
  );
  const folders = useMemo(
    () => projects.filter((p) => !p.is_archived && folderSet.has(p.id)),
    [projects, folderSet]
  );
  const archivedFolders = useMemo(
    () => projects.filter((p) => p.is_archived && folderSet.has(p.id)),
    [projects, folderSet]
  );
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  // On desktop (md+), right pane defaults to showing 'All Saved' beside the folder rail
  const effectiveFolderId = activeFolderId || '__all__';
  const activeFolder = useMemo(
    () => (activeFolderId && activeFolderId !== '__all__' ? projectMap.get(activeFolderId) || null : null),
    [activeFolderId, projectMap]
  );

  const normalizedQuery = savesQuery.trim().toLowerCase();

  const savedItems = useMemo(() => {
    const out = [];
    for (const m of messages) {
      if (m.type === 'voice') continue;
      const inFolder = folderSet.has(m.project_id);
      if (effectiveFolderId !== '__all__') {
        if (m.project_id !== effectiveFolderId) continue;
      } else {
        if (!inFolder && !extractFirstUrl(m.content || '')) continue;
      }
      const url = extractFirstUrl(m.content || '');
      const info = url ? classifyUrl(url) : null;
      const proj = projectMap.get(m.project_id);
      out.push({
        msg: m,
        url,
        site: info?.site || 'note',
        tag: linkMeta[m.id]?.tag,
        folderName: proj ? `${proj.icon || '🔖'} ${proj.name}` : undefined,
      });
    }
    return out.sort((a, b) => String(b.msg.created_at).localeCompare(String(a.msg.created_at)));
  }, [messages, effectiveFolderId, folderSet, linkMeta, projectMap]);

  const allSavedStats = useMemo(() => {
    let links = 0;
    let notes = 0;
    for (const m of messages) {
      if (m.type === 'voice') continue;
      const url = extractFirstUrl(m.content || '');
      if (folderSet.has(m.project_id) || url) {
        if (url) links += 1;
        else notes += 1;
      }
    }
    return { total: links + notes, links, notes };
  }, [messages, folderSet]);

  const folderItemsMap = useMemo(() => {
    const map = new Map();
    for (const f of folders) map.set(f.id, []);
    for (const m of messages) {
      if (m.type === 'voice') continue;
      if (!map.has(m.project_id)) continue;
      map.get(m.project_id).push(m);
    }
    for (const [fid, arr] of map.entries()) {
      arr.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      map.set(fid, arr);
    }
    return map;
  }, [folders, messages]);

  const filteredFolders = useMemo(() => {
    if (!normalizedQuery) return folders;
    return folders.filter((f) => {
      if ((f.name || '').toLowerCase().includes(normalizedQuery)) return true;
      const items = folderItemsMap.get(f.id) || [];
      return items.some((m) => String(m.content || '').toLowerCase().includes(normalizedQuery));
    });
  }, [folders, folderItemsMap, normalizedQuery]);

  const filtered = useMemo(() => {
    let list = savedItems;
    if (filter === 'notes') list = list.filter((x) => !x.url);
    else if (filter === 'shopping') {
      list = list.filter((x) => x.site === 'amazon' || x.site === 'flipkart' || x.site === 'shopping');
    } else if (filter === 'youtube' || filter === 'instagram') {
      list = list.filter((x) => x.site === filter);
    } else if (filter !== 'all') {
      list = list.filter((x) => x.tag === filter);
    }
    if (normalizedQuery) {
      list = list.filter((x) => {
        const hay = `${x.msg.content || ''} ${x.url || ''} ${x.folderName || ''} ${x.msg.attachment_name || ''} ${x.tag || ''}`.toLowerCase();
        return hay.includes(normalizedQuery);
      });
    }
    return list;
  }, [savedItems, filter, normalizedQuery]);

  const handleQuickSaveSubmit = async (e) => {
    e.preventDefault();
    const text = quickInput.trim();
    if (!text || saving || !activeFolder?.id) return;
    setSaveError('');
    setSaving(true);
    try {
      await onQuickSave?.(activeFolder.id, text);
      setQuickInput('');
      setFilter('all');
    } catch (err) {
      setSaveError(err?.message || 'Could not save item. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const chips = [
    { id: 'all', label: `All (${savedItems.length})` },
    { id: 'youtube', label: 'YouTube' },
    { id: 'instagram', label: 'Reels' },
    { id: 'shopping', label: 'Shopping' },
    { id: 'notes', label: 'Notes' },
    ...BOOKMARK_TAGS.map((t) => ({ id: t.id, label: t.label })),
  ];

  // Unified responsive layout: Mobile = stacked folders -> drill-in; Desktop = 2-pane Folder rail + Content board
  return (
    <div className="relative flex-1 flex flex-col md:flex-row min-h-0 bg-transparent">
      {/* LEFT PANE: Folder Rail */}
      <aside
        className={`${
          activeFolderId ? 'hidden md:flex' : 'flex'
        } flex-col w-full md:w-72 lg:w-80 shrink-0 min-h-0 md:border-r md:border-[var(--glass-border)] glass-header`}
      >
        <div
          onScroll={onScroll}
          className="flex-1 overflow-y-auto p-4 pb-24 md:pb-6 space-y-4"
        >
          {/* Scoped Saves-only Search */}
          {(searchOpen || savesQuery) && (
            <div
              style={{ borderColor: savesAccent.border }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-input-field)] border"
            >
              <Search style={{ color: savesAccent.fg }} className="w-3.5 h-3.5 shrink-0" />
              <input
                type="text"
                autoFocus={searchOpen}
                value={savesQuery}
                onChange={(e) => setSavesQuery(e.target.value)}
                placeholder="Search Saves folders & links..."
                className="flex-1 min-w-0 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setSavesQuery('');
                  onCloseSearch?.();
                }}
                aria-label="Close Saves search"
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[var(--text-primary)] truncate">Saved Folders</h2>
            </div>
            <button
              type="button"
              onClick={() => onAddFolder?.()}
              style={{ backgroundColor: savesAccent.solidBg, color: savesAccent.onSolid }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full hover:brightness-110 text-xs font-bold cursor-pointer shrink-0 transition"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>

          {/* Saves Numbers-First Hero KPI Strip (matches Spend & Notes!) */}
          <div className="grid grid-cols-3 gap-2">
            <div
              style={{
                borderColor: savesAccent.border,
                backgroundColor: savesAccent.soft,
              }}
              className="rounded-2xl glass-card border p-2 text-center"
            >
              <div style={{ color: savesAccent.fg }} className="text-xs font-semibold uppercase tracking-wide truncate">
                Folders
              </div>
              <div style={{ color: savesAccent.fg }} className="text-2xl font-extrabold tabular-nums leading-tight mt-0.5">
                {folders.length}
              </div>
            </div>
            <div className="rounded-2xl glass-card border border-sky-500/25 bg-sky-500/10 p-2 text-center">
              <div className="text-xs font-semibold uppercase tracking-wide text-[var(--fg-sky)] truncate">
                Links
              </div>
              <div className="text-2xl font-extrabold text-[var(--fg-sky)] tabular-nums leading-tight mt-0.5">
                {allSavedStats.links}
              </div>
            </div>
            <div className="rounded-2xl glass-card p-2 text-center">
              <div className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] truncate">
                Notes
              </div>
              <div className="text-2xl font-extrabold text-[var(--text-primary)] tabular-nums leading-tight mt-0.5">
                {allSavedStats.notes}
              </div>
            </div>
          </div>

          {/* All Saved entry */}
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setActiveFolderId('__all__');
            }}
            style={
              effectiveFolderId === '__all__'
                ? {
                    backgroundColor: savesAccent.soft,
                    borderColor: savesAccent.border,
                  }
                : undefined
            }
            className={`w-full rounded-2xl border p-4 flex items-center justify-between gap-2 cursor-pointer text-left transition ${
              effectiveFolderId === '__all__'
                ? 'glass-card'
                : 'glass-card hover:bg-[var(--bg-hover)]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                style={{ backgroundColor: savesAccent.soft, color: savesAccent.fg }}
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              >
                <Bookmark className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--text-primary)]">All Saved</div>
                <div className="text-xs text-[var(--text-muted)] truncate">
                  {allSavedStats.links} {allSavedStats.links === 1 ? 'link' : 'links'} · {allSavedStats.notes} {allSavedStats.notes === 1 ? 'note' : 'notes'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span
                style={{ backgroundColor: savesAccent.soft, color: savesAccent.fg }}
                className="px-2 py-0.5 rounded-full text-xs font-bold tabular-nums"
              >
                {allSavedStats.total}
              </span>
              <ChevronRight className="md:hidden w-4 h-4 text-[var(--text-muted)]" />
            </div>
          </button>

          {/* Folder List */}
          {filteredFolders.length === 0 ? (
            <div className="text-center py-8 px-3 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-bubble)]/40">
              <div className="text-2xl mb-1.5">🔖</div>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                {normalizedQuery ? 'No matching folders' : 'Create your first folder'}
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {normalizedQuery
                  ? 'Try a different keyword inside Saves.'
                  : 'Organize reels, shopping links & notes by folder.'}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {filteredFolders.map((folder) => {
                const items = folderItemsMap.get(folder.id) || [];
                const count = items.length || folder.message_count || folder.total_tasks || 0;
                const linkCount = items.filter((m) => Boolean(extractFirstUrl(m.content || ''))).length;
                const noteCount = Math.max(0, items.length - linkCount);
                const previewItems = items.slice(0, 2);
                const extraCount = Math.max(0, items.length - previewItems.length);
                const fAccent = folder.color || savesAccent.dot;
                const isSelected = activeFolderId === folder.id;
                return (
                  <div
                    key={folder.id}
                    onClick={() => {
                      setFilter('all');
                      setActiveFolderId(folder.id);
                    }}
                    style={
                      isSelected
                        ? {
                            backgroundColor: savesAccent.soft,
                            borderColor: savesAccent.border,
                          }
                        : { borderColor: `${fAccent}38` }
                    }
                    className={`rounded-2xl border overflow-hidden cursor-pointer transition ${
                      isSelected ? 'glass-card' : 'glass-card hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <div className="p-4 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div
                          style={{ backgroundColor: `${fAccent}24` }}
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-base shrink-0"
                        >
                          {folder.icon || '🔖'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-base font-bold text-[var(--text-primary)] truncate">
                            {folder.name}
                          </div>
                          <div className="text-xs text-[var(--text-muted)] truncate">
                            {linkCount} {linkCount === 1 ? 'link' : 'links'} · {noteCount} {noteCount === 1 ? 'note' : 'notes'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          style={{ backgroundColor: `${fAccent}22`, color: fAccent }}
                          className="text-xs font-bold px-1.5 py-0.5 rounded-full tabular-nums"
                        >
                          {count}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditFolder?.(folder);
                          }}
                          aria-label={`Folder options for ${folder.name}`}
                          className="p-1 rounded-md hover:bg-[var(--bg-active)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Preview items inside folder on mobile overview */}
                    {previewItems.length > 0 && (
                      <div className="md:hidden px-2.5 pb-2 space-y-1 border-t border-[var(--border-subtle)]/50 pt-1.5">
                        {previewItems.map((pm) => {
                          const pUrl = extractFirstUrl(pm.content || '');
                          const pInfo = pUrl ? classifyUrl(pUrl) : null;
                          const label = pUrl && pInfo ? formatShortLinkLabel(pUrl, pInfo) : pm.content || pm.attachment_name || 'Saved item';
                          return (
                            <div key={pm.id} className="text-xs text-[var(--text-secondary)] truncate">
                              · {label}
                            </div>
                          );
                        })}
                        {extraCount > 0 && (
                          <div style={{ color: savesAccent.fg }} className="text-xs font-semibold">
                            +{extraCount} more inside ›
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Archived folders */}
          {archivedFolders.length > 0 && (
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
              <button
                type="button"
                onClick={() => setShowArchivedFolders((v) => !v)}
                className="w-full flex items-center justify-between text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-primary)] px-1 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Archive className="w-3.5 h-3.5" />
                  Archived ({archivedFolders.length})
                </span>
                <span>{showArchivedFolders ? 'Hide' : 'Show'}</span>
              </button>
              {showArchivedFolders &&
                archivedFolders.map((af) => (
                  <div
                    key={af.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/50 px-2.5 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-semibold text-[var(--text-secondary)] truncate">
                      {af.icon || '🔖'} {af.name}
                    </span>
                    {onRestoreFolder && (
                      <button
                        type="button"
                        onClick={() => onRestoreFolder(af)}
                        style={{ color: savesAccent.fg }}
                        className="inline-flex items-center gap-1 text-xs font-bold hover:underline cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restore
                      </button>
                    )}
                  </div>
                ))}
            </div>
          )}
        </div>
      </aside>

      {/* Mobile-only FAB to add folder */}
      {!activeFolderId && (
        <button
          type="button"
          onClick={() => onAddFolder?.()}
          aria-label="New save folder"
          title="New Save Folder"
          style={{ backgroundColor: savesAccent.solidBg, color: savesAccent.onSolid }}
          className="md:hidden absolute right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 w-14 h-14 rounded-2xl hover:brightness-110 active:scale-95 shadow-xl flex items-center justify-center transition cursor-pointer"
        >
          <Plus className="w-6 h-6 stroke-[2.5]" />
        </button>
      )}

      {/* RIGHT PANE: Selected Folder or All Saved Content Board (always visible on md+) */}
      <div
        className={`${
          activeFolderId ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col min-w-0 min-h-0 bg-transparent`}
      >
        <div className="px-4 md:px-6 py-4 border-b border-[var(--glass-border)] space-y-2 glass-header">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setActiveFolderId(null)}
                aria-label="Back to folders"
                className="md:hidden p-1 -ml-1 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <span className="text-base shrink-0">{activeFolder ? activeFolder.icon || '🔖' : '🗂️'}</span>
              <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                {activeFolder ? activeFolder.name : 'All Saved'}
              </span>
              <span
                style={{ backgroundColor: savesAccent.soft, color: savesAccent.fg }}
                className="px-2 py-0.5 rounded-full text-xs font-bold tabular-nums shrink-0"
              >
                {filtered.length}
              </span>
            </div>
            {activeFolder && (
              <button
                type="button"
                onClick={() => onEditFolder?.(activeFolder)}
                aria-label="Folder options"
                className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer shrink-0"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            )}
          </div>

          {activeFolder && (
            <div className="space-y-1">
              <form onSubmit={handleQuickSaveSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={quickInput}
                  disabled={saving}
                  onChange={(e) => {
                    setQuickInput(e.target.value);
                    if (saveError) setSaveError('');
                  }}
                  placeholder="Save a link, reel, or note into this folder..."
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-full bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={saving || !quickInput.trim()}
                  aria-label={saving ? 'Saving item' : 'Save item'}
                  style={{ backgroundColor: savesAccent.solidBg, color: savesAccent.onSolid }}
                  className="w-9 h-9 rounded-full hover:brightness-110 disabled:opacity-70 flex items-center justify-center shrink-0 cursor-pointer transition"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  )}
                </button>
              </form>
              {saveError && (
                <p className="text-xs text-[var(--fg-rose)] px-2">{saveError}</p>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {chips.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setFilter(c.id)}
                style={
                  filter === c.id
                    ? {
                        backgroundColor: savesAccent.soft,
                        borderColor: savesAccent.border,
                        color: savesAccent.fg,
                      }
                    : undefined
                }
                className={`shrink-0 px-2.5 py-1 rounded-full border text-xs font-semibold cursor-pointer transition ${
                  filter === c.id
                    ? ''
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div
          onScroll={onScroll}
          className="flex-1 overflow-y-auto p-4 md:p-6 pb-24 md:pb-8"
        >
          {filtered.length === 0 ? (
            <div className="text-center py-12 px-4">
              <div className="text-3xl mb-2">{activeFolder?.icon || '🔖'}</div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                {normalizedQuery
                  ? `No saved items match "${savesQuery.trim()}"`
                  : activeFolder
                    ? 'Nothing saved here yet'
                    : 'No saved items match this filter'}
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {activeFolder
                  ? 'Paste a link or note above to save it for later.'
                  : 'Select a folder on the left to save a link or note.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3 items-start">
              {filtered.map((item) => {
                if (item.url) {
                  const noteText = extractNoteWithoutUrl(item.msg.content, item.url);
                  return (
                    <LinkPreviewCard
                      key={item.msg.id}
                      url={item.url}
                      noteText={noteText}
                      meta={linkMeta[item.msg.id]}
                      projectName={effectiveFolderId === '__all__' ? item.folderName : undefined}
                      onChangeMeta={(next) => onUpdateLinkMeta?.(item.msg.id, next)}
                      onOpenProject={() => onOpenProject?.(item.msg.project_id)}
                      onDelete={onDeleteMessage ? () => setConfirmDeleteMsg(item.msg) : undefined}
                    />
                  );
                }
                const isImg =
                  Boolean(item.msg.attachment_url) &&
                  String(item.msg.attachment_mime || '').startsWith('image/');
                return (
                  <div
                    key={item.msg.id}
                    className="rounded-2xl glass-card overflow-hidden"
                  >
                    {isImg && (
                      <img
                        src={item.msg.attachment_url}
                        alt={item.msg.attachment_name || 'Saved photo'}
                        className="w-full h-36 object-cover"
                      />
                    )}
                    <div className="p-3 flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-[var(--text-primary)] whitespace-pre-wrap break-words">
                          {item.msg.content || item.msg.attachment_name || 'Saved item'}
                        </div>
                        {effectiveFolderId === '__all__' && item.folderName && (
                          <button
                            type="button"
                            onClick={() => onOpenProject?.(item.msg.project_id)}
                            style={{ color: savesAccent.fg }}
                            className="text-xs hover:underline mt-1 font-semibold cursor-pointer"
                          >
                            {item.folderName} ›
                          </button>
                        )}
                      </div>
                      {onDeleteMessage && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteMsg(item.msg)}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--fg-rose)] cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ThemedConfirmModal
        open={Boolean(confirmDeleteMsg)}
        title="Remove saved item?"
        message="This permanently removes this item from your folder."
        confirmLabel="Remove"
        danger
        onCancel={() => setConfirmDeleteMsg(null)}
        onConfirm={() => {
          const target = confirmDeleteMsg;
          setConfirmDeleteMsg(null);
          if (target) onDeleteMessage?.(target);
        }}
      />
    </div>
  );
}

export { WebExpensesPanel } from './WebExpensesPanel.jsx';
