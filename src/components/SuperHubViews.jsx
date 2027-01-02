import { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Bookmark,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  BOOKMARK_TAGS,
  BOOKMARK_TAG_MAP,
  classifyUrl,
  extractFirstUrl,
  getCachedLinkPreview,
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
  const [filter, setFilter] = useState('all');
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

  const activeFolder = useMemo(
    () => (activeFolderId && activeFolderId !== '__all__' ? projectMap.get(activeFolderId) || null : null),
    [activeFolderId, projectMap]
  );

  const savedItems = useMemo(() => {
    const out = [];
    for (const m of messages) {
      if (m.type === 'voice') continue;
      const inFolder = folderSet.has(m.project_id);
      if (activeFolderId && activeFolderId !== '__all__') {
        if (m.project_id !== activeFolderId) continue;
      } else if (activeFolderId === '__all__') {
        if (!inFolder && !extractFirstUrl(m.content || '')) continue;
      } else {
        continue;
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
  }, [messages, activeFolderId, folderSet, linkMeta, projectMap]);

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

  // Group latest saved items per folder so each folder card previews what's inside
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

  const filtered = useMemo(() => {
    if (filter === 'all') return savedItems;
    if (filter === 'notes') return savedItems.filter((x) => !x.url);
    if (filter === 'shopping') {
      return savedItems.filter((x) => x.site === 'amazon' || x.site === 'flipkart' || x.site === 'shopping');
    }
    if (filter === 'youtube' || filter === 'instagram') {
      return savedItems.filter((x) => x.site === filter);
    }
    return savedItems.filter((x) => x.tag === filter);
  }, [savedItems, filter]);

  const handleQuickSaveSubmit = async (e) => {
    e.preventDefault();
    const text = quickInput.trim();
    if (!text || saving) return;
    if (!activeFolder?.id) return;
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

  if (!activeFolderId) {
    return (
      <div className="relative flex-1 flex flex-col min-h-0 bg-[var(--bg-app)] md:bg-[var(--bg-sidebar)]">
      <div
        onScroll={onScroll}
        className="flex-1 overflow-y-auto p-3 pb-24 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[var(--text-primary)] truncate">Saved Folders</h2>
            <p className="text-[11px] text-[var(--text-muted)] truncate">
              {folders.length} {folders.length === 1 ? 'folder' : 'folders'} · {allSavedStats.links} links · {allSavedStats.notes} notes
            </p>
          </div>
          <button
            type="button"
            onClick={() => onAddFolder?.()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-bold cursor-pointer shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Add Folder</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setFilter('all');
            setActiveFolderId('__all__');
          }}
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/85 hover:bg-[var(--bg-hover)] p-3 flex items-center justify-between gap-3 cursor-pointer text-left transition"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-[var(--fg-sky)] flex items-center justify-center shrink-0">
              <Bookmark className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--text-primary)]">All Saved</div>
              <div className="text-[10px] text-[var(--text-muted)] truncate">
                {allSavedStats.links} links &amp; {allSavedStats.notes} notes across all folders
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-[var(--fg-sky)] text-[11px] font-bold tabular-nums">
              {allSavedStats.total}
            </span>
            <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
          </div>
        </button>

        {folders.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-bubble)]/40">
            <div className="text-3xl mb-2">🔖</div>
            <p className="text-xs font-bold text-[var(--text-primary)]">Create your first folder</p>
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              Save reels, shopping links, articles &amp; ideas inside organized folders.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {folders.map((folder) => {
              const items = folderItemsMap.get(folder.id) || [];
              const count = items.length || folder.message_count || folder.total_tasks || 0;
              const linkCount = items.filter((m) => Boolean(extractFirstUrl(m.content || ''))).length;
              const noteCount = Math.max(0, items.length - linkCount);
              const previewItems = items.slice(0, 3);
              const extraCount = Math.max(0, items.length - previewItems.length);
              const accent = folder.color || '#0ea5e9';
              return (
                <div
                  key={folder.id}
                  onClick={() => {
                    setFilter('all');
                    setActiveFolderId(folder.id);
                  }}
                  style={{ borderColor: `${accent}48` }}
                  className="rounded-2xl border bg-[var(--bg-bubble)]/85 hover:bg-[var(--bg-hover)]/80 overflow-hidden cursor-pointer transition"
                >
                  {/* Folder Header */}
                  <div className="px-3 py-2.5 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        style={{ backgroundColor: `${accent}24` }}
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0"
                      >
                        {folder.icon || '🔖'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-bold text-[var(--text-primary)] truncate">
                          {folder.name}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] tabular-nums truncate">
                          {count === 0
                            ? 'Empty folder'
                            : `${count} saved${linkCount > 0 ? ` · ${linkCount} ${linkCount === 1 ? 'link' : 'links'}` : ''}${noteCount > 0 ? ` · ${noteCount} ${noteCount === 1 ? 'note' : 'notes'}` : ''}`}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditFolder?.(folder);
                        }}
                        aria-label={`Edit ${folder.name}`}
                        className="p-1.5 rounded-lg hover:bg-[var(--surface-elevated)] text-[var(--text-muted)] cursor-pointer"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                      <ChevronRight className="w-4 h-4 text-[var(--text-muted)]" />
                    </div>
                  </div>

                  {/* Preview of what's inside this folder */}
                  <div className="border-t border-[var(--border-subtle)]/70 bg-[var(--bg-header)]/45 px-3 py-2 space-y-1.5">
                    {previewItems.length === 0 ? (
                      <div className="text-[11px] text-[var(--text-muted)] italic py-0.5">
                        Tap to save a link, reel, or note inside
                      </div>
                    ) : (
                      <>
                        {previewItems.map((m) => {
                          const url = extractFirstUrl(m.content || '');
                          const isImg =
                            Boolean(m.attachment_url) &&
                            String(m.attachment_mime || '').startsWith('image/');
                          const meta = linkMeta[m.id];
                          const tagObj = meta?.tag ? BOOKMARK_TAG_MAP[meta.tag] : null;
                          if (url) {
                            const info = classifyUrl(url);
                            const cached = getCachedLinkPreview(url);
                            const thumb = cached?.thumbnailUrl || info.thumbnailUrl;
                            const labelText = formatShortLinkLabel(url, info);
                            return (
                              <div key={m.id} className="flex items-center gap-2 min-w-0">
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt=""
                                    loading="lazy"
                                    className="w-8 h-8 rounded-lg object-cover shrink-0 bg-black/20"
                                  />
                                ) : (
                                  <div
                                    style={{ backgroundColor: `${info.badgeColor}22`, color: info.badgeColor }}
                                    className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                                    {labelText}
                                  </div>
                                  <div className="flex items-center gap-1.5 mt-0.5">
                                    <span
                                      style={{ color: info.badgeColor }}
                                      className="text-[9.5px] font-bold uppercase tracking-wide"
                                    >
                                      {info.label}
                                    </span>
                                    {tagObj && (
                                      <span
                                        style={{ color: tagObj.color, backgroundColor: tagObj.bg }}
                                        className="px-1.5 py-0 rounded-full text-[9px] font-semibold"
                                      >
                                        {tagObj.label}
                                      </span>
                                    )}
                                    {meta?.price && (
                                      <span className="text-[9.5px] font-semibold text-[var(--text-secondary)] tabular-nums">
                                        {meta.price}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          }
                          return (
                            <div key={m.id} className="flex items-center gap-2 min-w-0">
                              {isImg ? (
                                <img
                                  src={m.attachment_url}
                                  alt=""
                                  loading="lazy"
                                  className="w-8 h-8 rounded-lg object-cover shrink-0 bg-black/20"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-lg bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                                  {m.type === 'file' ? (
                                    <ImageIcon className="w-3.5 h-3.5" />
                                  ) : (
                                    <FileText className="w-3.5 h-3.5" />
                                  )}
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-medium text-[var(--text-primary)] truncate">
                                  {m.content || m.attachment_name || 'Saved photo'}
                                </div>
                                <div className="text-[9.5px] text-[var(--text-muted)]">
                                  {isImg ? 'Saved photo' : m.type === 'file' ? 'Attachment' : 'Note'}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        {extraCount > 0 && (
                          <div className="pt-0.5 text-[10px] font-semibold text-[var(--fg-sky)]">
                            +{extraCount} more inside →
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {archivedFolders.length > 0 && (
          <div className="pt-1 space-y-2">
            <button
              type="button"
              onClick={() => setShowArchivedFolders((v) => !v)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-header)]/60 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Archive className="w-3.5 h-3.5" />
                <span>Archived Folders ({archivedFolders.length})</span>
              </span>
              <ChevronRight
                className={`w-4 h-4 transition-transform ${showArchivedFolders ? 'rotate-90' : ''}`}
              />
            </button>
            {showArchivedFolders && (
              <div className="space-y-1.5">
                {archivedFolders.map((folder) => (
                  <div
                    key={folder.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/60"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-base shrink-0">{folder.icon || '🔖'}</span>
                      <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {folder.name}
                      </span>
                    </div>
                    {onRestoreFolder && (
                      <button
                        type="button"
                        onClick={() => onRestoreFolder(folder)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/15 hover:bg-sky-500/25 text-[var(--fg-sky)] text-[10px] font-bold cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => onAddFolder?.()}
        aria-label="New save folder"
        title="New Save Folder"
        className="md:hidden absolute right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 w-14 h-14 rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-95 text-white shadow-xl flex items-center justify-center transition cursor-pointer"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" />
      </button>
      </div>
    );
  }

  const chips = [
    { id: 'all', label: `All (${savedItems.length})` },
    { id: 'youtube', label: 'YouTube' },
    { id: 'instagram', label: 'Reels' },
    { id: 'shopping', label: 'Shopping' },
    { id: 'notes', label: 'Notes' },
    ...BOOKMARK_TAGS.map((t) => ({ id: t.id, label: t.label })),
  ];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-app)] md:bg-[var(--bg-sidebar)]">
      <div className="px-3 py-2 border-b border-[var(--border-subtle)] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveFolderId(null)}
            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[var(--text-primary)] shrink-0" />
            <span className="text-base shrink-0">{activeFolder ? activeFolder.icon || '🔖' : '🗂️'}</span>
            <span className="text-xs font-bold text-[var(--text-primary)] truncate">
              {activeFolder ? activeFolder.name : 'All Saved'}
            </span>
          </button>
          {activeFolder && (
            <button
              type="button"
              onClick={() => onEditFolder?.(activeFolder)}
              aria-label="Folder options"
              className="p-1 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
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
                placeholder="Save a link, reel, or note for later..."
                className="flex-1 min-w-0 px-3 py-1.5 rounded-full bg-[var(--bg-input-field)] border border-[var(--border-subtle)] focus:border-sky-500 text-xs text-[var(--text-primary)] outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={saving || !quickInput.trim()}
                aria-label={saving ? 'Saving item' : 'Save item'}
                className="w-9 h-9 rounded-full bg-sky-500 hover:bg-sky-400 disabled:opacity-70 text-slate-950 flex items-center justify-center shrink-0 cursor-pointer transition"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                )}
              </button>
            </form>
            {saveError && (
              <p className="text-[10.5px] text-[var(--fg-rose)] px-2">{saveError}</p>
            )}
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilter(c.id)}
              className={`shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition ${
                filter === c.id
                  ? 'bg-sky-500/18 border-sky-500/45 text-[var(--fg-sky)]'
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
        className="flex-1 overflow-y-auto p-3 pb-24 space-y-2.5"
      >
        {filtered.length === 0 ? (
          <div className="text-center py-12 px-4">
            <div className="text-3xl mb-2">{activeFolder?.icon || '🔖'}</div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              {activeFolder ? 'Nothing saved here yet' : 'No saved items match this filter'}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              {activeFolder
                ? 'Paste a link or note above to save it for later.'
                : 'Open a folder to save a new link or note, or try switching the filter above.'}
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            if (item.url) {
              const noteText = extractNoteWithoutUrl(item.msg.content, item.url);
              return (
                <LinkPreviewCard
                  key={item.msg.id}
                  url={item.url}
                  noteText={noteText}
                  meta={linkMeta[item.msg.id]}
                  projectName={activeFolderId === '__all__' ? item.folderName : undefined}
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
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/80 overflow-hidden"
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
                    {activeFolderId === '__all__' && item.folderName && (
                      <button
                        type="button"
                        onClick={() => onOpenProject?.(item.msg.project_id)}
                        className="text-[10px] text-[var(--fg-sky)] hover:underline mt-1 font-semibold cursor-pointer"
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
          })
        )}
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

