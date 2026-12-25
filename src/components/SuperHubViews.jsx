import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  MoreHorizontal,
  Plus,
  Settings,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  ACCOUNT_GROUP_COLORS,
  ACCOUNT_TYPES,
  BOOKMARK_TAGS,
  BOOKMARK_TAG_MAP,
  CURRENCIES,
  classifyUrl,
  computeAccountBalances,
  defaultGroupIdForAccountType,
  extractFirstUrl,
  formatDateGroupLabel,
  formatDisplayTime12h,
  formatMoney,
  formatMonthLabel,
  getAllAccountGroups,
  getAllMoneyCategories,
  getCachedLinkPreview,
  getMoneyCategoryMeta,
  groupMoneyAccounts,
  nowTimeKey,
  parseExpenseFromText,
  resolveAccountGroupId,
  shiftMonthKey,
  todayDateKey,
} from '../lib/superFeatures.js';
import AmountKeypad from './AmountKeypad.jsx';
import LinkPreviewCard from './LinkPreviewCard.jsx';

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

export function WebSavesBoard({
  messages = [],
  projects = [],
  folderProjectIds = [],
  linkMeta = {},
  onUpdateLinkMeta,
  onAddFolder,
  onEditFolder,
  onQuickSave,
  onDeleteMessage,
  onOpenProject,
}) {
  const [activeFolderId, setActiveFolderId] = useState(null);
  const [filter, setFilter] = useState('all');
  const [quickInput, setQuickInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const folderSet = useMemo(
    () => new Set(Array.isArray(folderProjectIds) ? folderProjectIds : []),
    [folderProjectIds]
  );
  const folders = useMemo(
    () => projects.filter((p) => !p.is_archived && folderSet.has(p.id)),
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
      <div className="flex-1 overflow-y-auto bg-[var(--bg-sidebar)] p-3 pb-24 space-y-3">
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
            <p className="text-[11px] text-[var(--text-muted)] mt-1 mb-3">
              Save reels, shopping links, articles &amp; ideas inside organized folders.
            </p>
            <button
              type="button"
              onClick={() => onAddFolder?.()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-500 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Add Folder</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {folders.map((folder) => {
              const items = folderItemsMap.get(folder.id) || [];
              const count = items.length || folder.total_tasks || 0;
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
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-sidebar)]">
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
                className="w-7 h-7 rounded-full bg-sky-500 hover:bg-sky-400 disabled:opacity-70 text-slate-950 flex items-center justify-center shrink-0 cursor-pointer transition"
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

      <div className="flex-1 overflow-y-auto p-3 pb-24 space-y-2.5">
        {filtered.length === 0 ? (
          <div className="text-center py-12 px-4">
            <div className="text-3xl mb-2">{activeFolder?.icon || '🔖'}</div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">Nothing saved here yet</p>
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              Paste a link or note above to save it for later.
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            if (item.url) {
              return (
                <div key={item.msg.id} className="relative group">
                  <LinkPreviewCard
                    url={item.url}
                    meta={linkMeta[item.msg.id]}
                    projectName={activeFolderId === '__all__' ? item.folderName : undefined}
                    onChangeMeta={(next) => onUpdateLinkMeta?.(item.msg.id, next)}
                    onOpenProject={() => onOpenProject?.(item.msg.project_id)}
                  />
                  {onDeleteMessage && (
                    <button
                      type="button"
                      onClick={() => onDeleteMessage(item.msg)}
                      title="Delete saved item"
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 hover:bg-rose-600 text-white flex items-center justify-center opacity-80 group-hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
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
                      <div className="text-[10px] text-[var(--text-muted)] mt-1 font-semibold">
                        {item.folderName}
                      </div>
                    )}
                  </div>
                  {onDeleteMessage && (
                    <button
                      type="button"
                      onClick={() => onDeleteMessage(item.msg)}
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
    </div>
  );
}

const ACCOUNT_PRESETS = [
  { name: 'Cash', icon: '💵', type: 'cash', groupId: 'cash', color: '#10b981' },
  { name: 'Bank Account', icon: '🏦', type: 'bank', groupId: 'bank', color: '#38bdf8' },
  { name: 'UPI / Wallet', icon: '📱', type: 'wallet', groupId: 'cash', color: '#a78bfa' },
  { name: 'Credit Card', icon: '💳', type: 'card', groupId: 'card', color: '#f59e0b' },
];

const GROUP_EMOJIS = ['🗂️', '🏦', '💳', '💵', '📈', '🏠', '💼', '🎯', '🪙', '📦', '🚗', '🎓'];
const CAT_EMOJIS = ['🏷️', '☕', '🎓', '🎮', '✈️', '🏠', '📱', '🐕', '💼', '🎁', '📈', '💡'];

export function WebExpensesPanel({
  expenses = [],
  moneyAccounts = [],
  moneyAccountGroups = [],
  customMoneyCategories = [],
  moneySubcategories = {},
  defaultCurrency = '₹',
  messages = [],
  projects = [],
  settingsOpen = false,
  onCloseSettings,
  onOpenSettings,
  onSaveExpenses,
  onSaveAccounts,
  onSaveAccountGroups,
  onSaveCustomCategories,
  onSaveSubcategories,
  onSaveDefaultCurrency,
  onScroll,
}) {
  const currentMonthKey = todayDateKey().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
  const [typeFilter, setTypeFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [txType, setTxType] = useState('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txTitle, setTxTitle] = useState('');
  const [txCategory, setTxCategory] = useState('food');
  const [txSubcategory, setTxSubcategory] = useState('');
  const [txAccountId, setTxAccountId] = useState('');
  const [txToAccountId, setTxToAccountId] = useState('');
  const [txDate, setTxDate] = useState(() => todayDateKey());
  const [txTime, setTxTime] = useState(() => nowTimeKey());
  const [subCatTargetId, setSubCatTargetId] = useState('food');
  const [subCatInput, setSubCatInput] = useState('');

  const [settingsTab, setSettingsTab] = useState('accounts');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState('bank');
  const [accGroupId, setAccGroupId] = useState('bank');
  const [accOpening, setAccOpening] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupEmoji, setGroupEmoji] = useState('📈');
  const [groupColor, setGroupColor] = useState(ACCOUNT_GROUP_COLORS[0]);
  const [catLabel, setCatLabel] = useState('');
  const [catKind, setCatKind] = useState('expense');
  const [catEmoji, setCatEmoji] = useState('🏷️');

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const accountMap = useMemo(() => new Map(moneyAccounts.map((a) => [a.id, a])), [moneyAccounts]);

  const combined = useMemo(() => {
    const manual = expenses.map((e) => ({ ...e, type: e.type || 'expense' }));
    const fromChats = [];
    for (const m of messages) {
      if (!m.content || m.type === 'voice') continue;
      if (/https?:\/\//i.test(m.content)) continue;
      const parsed = parseExpenseFromText(
        m.content,
        m.created_at?.slice(0, 10) || todayDateKey(),
        defaultCurrency
      );
      if (parsed) {
        fromChats.push({
          id: `msg_${m.id}`,
          ...parsed,
          createdAt: m.created_at,
          fromMessageId: m.id,
          projectName: projectMap.get(m.project_id) || undefined,
        });
      }
    }
    return [...manual, ...fromChats].sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
  }, [expenses, messages, projectMap, defaultCurrency]);

  const balances = useMemo(
    () => computeAccountBalances(moneyAccounts, expenses),
    [moneyAccounts, expenses]
  );
  const allAccountGroups = useMemo(
    () => getAllAccountGroups(moneyAccountGroups),
    [moneyAccountGroups]
  );
  const groupedAccounts = useMemo(
    () => groupMoneyAccounts(moneyAccounts, moneyAccountGroups, balances),
    [moneyAccounts, moneyAccountGroups, balances]
  );
  const nonEmptyAccountGroups = useMemo(
    () => groupedAccounts.filter((b) => b.accounts.length > 0),
    [groupedAccounts]
  );
  const totalBalance = useMemo(
    () => moneyAccounts.reduce((s, a) => s + (balances[a.id] ?? 0), 0),
    [moneyAccounts, balances]
  );

  const today = todayDateKey();
  const monthEntries = useMemo(
    () => combined.filter((e) => String(e.date || '').startsWith(selectedMonth)),
    [combined, selectedMonth]
  );

  const monthStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const e of monthEntries) {
      const t = e.type || 'expense';
      if (t === 'income') income += e.amount;
      else if (t === 'expense') expense += e.amount;
    }
    return { income, expense, net: income - expense };
  }, [monthEntries]);

  const filtered = useMemo(() => {
    return monthEntries.filter((e) => {
      const t = e.type || 'expense';
      if (typeFilter !== 'all' && t !== typeFilter) return false;
      if (accountFilter !== 'all' && e.accountId !== accountFilter && e.toAccountId !== accountFilter) {
        return false;
      }
      return true;
    });
  }, [monthEntries, typeFilter, accountFilter]);

  const groupedByDate = useMemo(() => {
    const map = new Map();
    for (const item of filtered) {
      const key = item.date || today;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    return Array.from(map.entries())
      .sort((a, b) => String(b[0]).localeCompare(String(a[0])))
      .map(([dateKey, items]) => {
        const sortedItems = [...items].sort((a, b) =>
          String(b.createdAt).localeCompare(String(a.createdAt))
        );
        let dayNet = 0;
        for (const it of sortedItems) {
          const k = it.type || 'expense';
          if (k === 'income') dayNet += it.amount;
          else if (k === 'expense') dayNet -= it.amount;
        }
        return { dateKey, items: sortedItems, dayNet };
      });
  }, [filtered, today]);

  const activeCategories = useMemo(
    () => getAllMoneyCategories(customMoneyCategories, txType === 'income' ? 'income' : 'expense'),
    [customMoneyCategories, txType]
  );
  const allCategoriesList = useMemo(
    () => [
      ...getAllMoneyCategories(customMoneyCategories, 'expense'),
      ...getAllMoneyCategories(customMoneyCategories, 'income'),
    ],
    [customMoneyCategories]
  );
  const availableSubcats = useMemo(
    () => (txType !== 'transfer' ? moneySubcategories[txCategory] || [] : []),
    [moneySubcategories, txCategory, txType]
  );

  const openAddModal = (nextType = 'expense') => {
    setTxType(nextType);
    setTxAmount('');
    setTxTitle('');
    setTxCategory(nextType === 'income' ? 'salary' : 'food');
    setTxSubcategory('');
    setTxAccountId(moneyAccounts[0]?.id || '');
    setTxToAccountId(moneyAccounts[1]?.id || '');
    setTxDate(selectedMonth === currentMonthKey ? todayDateKey() : `${selectedMonth}-01`);
    setTxTime(nowTimeKey());
    setKeypadOpen(false);
    setTxModalOpen(true);
  };

  const handleSaveTx = (e) => {
    e.preventDefault();
    const amt = Number(String(txAmount).replace(/,/g, ''));
    if (!Number.isFinite(amt) || amt <= 0) {
      setKeypadOpen(true);
      return;
    }
    if (txType === 'transfer' && (!txAccountId || !txToAccountId || txAccountId === txToAccountId)) {
      return;
    }
    const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `tx_${Date.now()}`;
    const entry = {
      id,
      type: txType,
      title:
        txTitle.trim() ||
        (txType === 'transfer'
          ? `${accountMap.get(txAccountId)?.name || 'From'} → ${accountMap.get(txToAccountId)?.name || 'To'}`
          : txSubcategory
            ? `${getMoneyCategoryMeta(txCategory, customMoneyCategories).label} · ${txSubcategory}`
            : getMoneyCategoryMeta(txCategory, customMoneyCategories).label),
      amount: Math.round(amt * 100) / 100,
      currency: defaultCurrency,
      category: txType === 'transfer' ? 'transfer' : txCategory,
      ...(txType !== 'transfer' && txSubcategory ? { subcategory: txSubcategory } : {}),
      ...(txAccountId ? { accountId: txAccountId } : {}),
      ...(txType === 'transfer' && txToAccountId ? { toAccountId: txToAccountId } : {}),
      date: /^\d{4}-\d{2}-\d{2}$/.test(txDate) ? txDate : todayDateKey(),
      ...(typeof txTime === 'string' && /^\d{2}:\d{2}$/.test(txTime) ? { time: txTime } : {}),
      createdAt: new Date().toISOString(),
    };
    onSaveExpenses?.([entry, ...expenses]);
    setKeypadOpen(false);
    setTxModalOpen(false);
  };

  const handleAddSubcategory = (e) => {
    e.preventDefault();
    const val = subCatInput.trim().slice(0, 28);
    if (!val || !subCatTargetId) return;
    const prevList = moneySubcategories[subCatTargetId] || [];
    if (prevList.some((x) => x.toLowerCase() === val.toLowerCase())) {
      setSubCatInput('');
      return;
    }
    onSaveSubcategories?.({
      ...moneySubcategories,
      [subCatTargetId]: [...prevList, val],
    });
    setSubCatInput('');
  };

  const handleDeleteSubcategory = (catId, subName) => {
    const nextList = (moneySubcategories[catId] || []).filter((x) => x !== subName);
    const nextMap = { ...moneySubcategories };
    if (nextList.length > 0) nextMap[catId] = nextList;
    else delete nextMap[catId];
    onSaveSubcategories?.(nextMap);
  };

  const handleAddAccount = (preset) => {
    const name = preset ? preset.name : accName.trim();
    if (!name) return;
    const typeVal = preset ? preset.type : accType;
    const groupVal = preset
      ? preset.groupId || defaultGroupIdForAccountType(typeVal)
      : accGroupId || defaultGroupIdForAccountType(typeVal);
    const meta = ACCOUNT_TYPES.find((t) => t.id === typeVal) || ACCOUNT_TYPES[0];
    const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `acc_${Date.now()}`;
    onSaveAccounts?.([
      ...moneyAccounts,
      {
        id,
        name,
        icon: preset ? preset.icon : meta.emoji,
        color: preset ? preset.color : meta.color,
        type: typeVal,
        groupId: groupVal,
        openingBalance: preset ? 0 : Number(String(accOpening).replace(/,/g, '')) || 0,
      },
    ]);
    setAccName('');
    setAccOpening('');
  };

  const handleMoveAccountGroup = (accountId, nextGroupId) => {
    onSaveAccounts?.(
      moneyAccounts.map((a) => (a.id === accountId ? { ...a, groupId: nextGroupId } : a))
    );
  };

  const handleAddGroup = (e) => {
    e.preventDefault();
    const name = groupName.trim();
    if (!name) return;
    const id = `grp_${Date.now()}`;
    onSaveAccountGroups?.([
      ...moneyAccountGroups,
      {
        id,
        name,
        icon: groupEmoji,
        color: groupColor,
        isDefault: false,
      },
    ]);
    setAccGroupId(id);
    setGroupName('');
  };

  const handleDeleteGroup = (groupId) => {
    onSaveAccountGroups?.(moneyAccountGroups.filter((g) => g.id !== groupId));
    const affected = moneyAccounts.some((a) => a.groupId === groupId);
    if (affected) {
      onSaveAccounts?.(
        moneyAccounts.map((a) =>
          a.groupId === groupId ? { ...a, groupId: defaultGroupIdForAccountType(a.type) } : a
        )
      );
    }
    if (accGroupId === groupId) setAccGroupId('bank');
  };

  const handleAddCategory = (e) => {
    e.preventDefault();
    if (!catLabel.trim()) return;
    const id = `custom_${Date.now()}`;
    onSaveCustomCategories?.([
      ...customMoneyCategories,
      {
        id,
        label: catLabel.trim(),
        emoji: catEmoji,
        color: catKind === 'income' ? '#10b981' : '#f59e0b',
        kind: catKind,
      },
    ]);
    setCatLabel('');
  };

  return (
    <div className="relative flex-1 flex flex-col min-h-0 bg-[var(--bg-sidebar)]">
      <div
        onScroll={onScroll}
        className="flex-1 overflow-y-auto p-3 pb-24 space-y-2.5"
      >
      {/* Compact Month Switcher + One-Row Income / Expense / Total Summary */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/80 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
              aria-label="Previous month"
              className="w-7 h-7 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonth(currentMonthKey)}
              title="Tap to jump to current month"
              className="px-2 py-0.5 rounded-full hover:bg-[var(--bg-hover)] text-xs font-bold text-[var(--text-primary)] whitespace-nowrap cursor-pointer"
            >
              {formatMonthLabel(selectedMonth)}
            </button>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
              aria-label="Next month"
              className="w-7 h-7 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {moneyAccounts.length > 0 && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--text-muted)] tabular-nums">
                <Wallet className="w-3 h-3 text-[var(--fg-amber)]" />
                {formatMoney(totalBalance, defaultCurrency)}
              </span>
            )}
            <button
              type="button"
              onClick={() => onOpenSettings?.()}
              title="Spend Settings (Groups, Accounts, Categories, Currency)"
              className="w-8 h-8 rounded-full bg-[var(--bg-hover)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Income | Expense | Total in ONE row */}
        <div className="grid grid-cols-3 gap-1.5">
          <div className="rounded-xl bg-emerald-500/10 px-2.5 py-2 text-center">
            <div className="text-[10px] text-[var(--text-muted)] font-semibold">Income</div>
            <div className="text-[12px] font-bold text-[var(--fg-emerald)] tabular-nums mt-0.5 truncate">
              +{formatMoney(monthStats.income, defaultCurrency)}
            </div>
          </div>
          <div className="rounded-xl bg-rose-500/10 px-2.5 py-2 text-center">
            <div className="text-[10px] text-[var(--text-muted)] font-semibold">Expense</div>
            <div className="text-[12px] font-bold text-[var(--fg-rose)] tabular-nums mt-0.5 truncate">
              -{formatMoney(monthStats.expense, defaultCurrency)}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--bg-header)]/80 border border-[var(--border-subtle)]/70 px-2.5 py-2 text-center">
            <div className="text-[10px] text-[var(--text-muted)] font-semibold">Total</div>
            <div
              className={`text-[12px] font-bold tabular-nums mt-0.5 truncate ${
                monthStats.net < 0 ? 'text-[var(--fg-rose)]' : 'text-[var(--text-primary)]'
              }`}
            >
              {formatMoney(monthStats.net, defaultCurrency)}
            </div>
          </div>
        </div>
      </div>

      {/* Grouped Accounts Overview */}
      {nonEmptyAccountGroups.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/65 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setAccountFilter('all')}
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition ${
                accountFilter === 'all'
                  ? 'bg-amber-500/20 text-[var(--fg-amber)] border border-amber-500/45'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] border border-transparent'
              }`}
            >
              All Accounts
            </button>
            <button
              type="button"
              onClick={() => {
                setSettingsTab('groups');
                onOpenSettings?.();
              }}
              className="text-[10px] font-semibold text-[var(--fg-sky)] hover:underline cursor-pointer"
            >
              Manage Groups
            </button>
          </div>

          <div className="space-y-2">
            {nonEmptyAccountGroups.map(({ group, accounts, totalBalance: grpTotal }) => (
              <div key={group.id} className="space-y-1">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wide">
                    {group.icon} {group.name}
                  </span>
                  <span className="text-[10px] font-bold text-[var(--text-secondary)] tabular-nums">
                    {formatMoney(grpTotal, defaultCurrency)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {accounts.map((acc) => {
                    const active = accountFilter === acc.id;
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => setAccountFilter(active ? 'all' : acc.id)}
                        style={{
                          borderColor: active ? acc.color : undefined,
                          backgroundColor: active ? `${acc.color}1e` : undefined,
                        }}
                        className="shrink-0 px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-header)]/75 text-left cursor-pointer min-w-[96px] transition"
                      >
                        <div className="text-[10px] text-[var(--text-secondary)] font-semibold truncate">
                          {acc.icon} {acc.name}
                        </div>
                        <div className="text-[11px] font-bold text-[var(--text-primary)] tabular-nums">
                          {formatMoney(balances[acc.id] ?? 0, defaultCurrency)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {[
          { id: 'all', label: `All (${monthEntries.length})` },
          { id: 'expense', label: 'Expense' },
          { id: 'income', label: 'Income' },
          { id: 'transfer', label: 'Transfer' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setTypeFilter(f.id)}
            className={`shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer ${
              typeFilter === f.id
                ? 'bg-amber-500/18 border-amber-500/45 text-[var(--fg-amber)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Date-Grouped Ledger List */}
      {groupedByDate.length === 0 ? (
        <div className="text-center py-10 px-4">
          <div className="text-3xl mb-2">💸</div>
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            No transactions in {formatMonthLabel(selectedMonth)}
          </p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1">
            Tap the + button below to add an Expense, Income, or Transfer.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groupedByDate.map(({ dateKey, items, dayNet }) => (
            <div key={dateKey} className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10.5px] font-bold text-[var(--text-muted)] uppercase tracking-wide">
                  {formatDateGroupLabel(dateKey, today)}
                </span>
                <span
                  className={`text-[10.5px] font-bold tabular-nums ${
                    dayNet > 0
                      ? 'text-[var(--fg-emerald)]'
                      : dayNet < 0
                        ? 'text-[var(--fg-rose)]'
                        : 'text-[var(--text-muted)]'
                  }`}
                >
                  {dayNet > 0 ? '+' : ''}
                  {formatMoney(dayNet, defaultCurrency)}
                </span>
              </div>
              {items.map((item) => {
                const txKind = item.type || 'expense';
                const cat =
                  txKind === 'transfer'
                    ? { emoji: '🔁', label: 'Transfer', color: '#38bdf8' }
                    : getMoneyCategoryMeta(item.category, customMoneyCategories);
                const acc = item.accountId ? accountMap.get(item.accountId) : null;
                const toAcc = item.toAccountId ? accountMap.get(item.toAccountId) : null;
                const amtClass =
                  txKind === 'income'
                    ? 'text-[var(--fg-emerald)]'
                    : txKind === 'transfer'
                      ? 'text-[var(--fg-sky)]'
                      : 'text-[var(--fg-rose)]';
                const prefix = txKind === 'income' ? '+' : txKind === 'transfer' ? '' : '-';
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/70 px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        style={{ backgroundColor: `${cat.color}22` }}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-sm shrink-0"
                      >
                        {cat.emoji}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {item.title}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] truncate">
                          {cat.label}
                          {txKind !== 'transfer' && item.subcategory ? ` › ${item.subcategory}` : ''}
                          {acc
                            ? txKind === 'transfer' && toAcc
                              ? ` · ${acc.name} → ${toAcc.name}`
                              : ` · ${acc.name}`
                            : ''}
                          {formatDisplayTime12h(item.time, item.createdAt)
                            ? ` · ${formatDisplayTime12h(item.time, item.createdAt)}`
                            : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-xs font-bold tabular-nums ${amtClass}`}>
                        {prefix}
                        {formatMoney(item.amount, item.currency)}
                      </span>
                      {!item.fromMessageId && (
                        <button
                          type="button"
                          onClick={() => onSaveExpenses?.(expenses.filter((x) => x.id !== item.id))}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--fg-rose)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
      </div>

      {/* WhatsApp-Style Single Floating + Button for Spend (Amber/Gold section accent) */}
      <button
        type="button"
        onClick={() => openAddModal('expense')}
        aria-label="Add transaction"
        title="Add Expense, Income, or Transfer"
        className="absolute right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 w-14 h-14 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-[#1c1917] shadow-xl flex items-center justify-center transition cursor-pointer"
      >
        <Plus className="w-6 h-6 stroke-[2.5]" />
      </button>

      {/* Add Transaction Modal */}
      {txModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3"
          onClick={() => {
            setKeypadOpen(false);
            setTxModalOpen(false);
          }}
        >
          <form
            onSubmit={handleSaveTx}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[88vh] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-primary)] capitalize">Add {txType}</h3>
              <button
                type="button"
                onClick={() => {
                  setKeypadOpen(false);
                  setTxModalOpen(false);
                }}
                className="p-1 text-[var(--text-secondary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {['expense', 'income', 'transfer'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTxType(t);
                    setTxSubcategory('');
                    if (t === 'income') setTxCategory('salary');
                    if (t === 'expense') setTxCategory('food');
                  }}
                  className={`py-1.5 rounded-xl text-[11px] font-bold capitalize cursor-pointer ${
                    txType === t
                      ? t === 'income'
                        ? 'bg-emerald-500 text-slate-950'
                        : t === 'transfer'
                          ? 'bg-sky-500 text-slate-950'
                          : 'bg-rose-500 text-white'
                      : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {/* Amount tap box (opens bottom-docked in-app keypad) */}
            <button
              type="button"
              onClick={() => setKeypadOpen(true)}
              className={`w-full px-3.5 py-3 rounded-xl bg-[var(--bg-input-field)] border text-left flex items-center justify-between cursor-pointer transition ${
                keypadOpen ? 'border-emerald-500 ring-1 ring-emerald-500/40' : 'border-[var(--border-subtle)]'
              }`}
            >
              <span className="text-xs font-semibold text-[var(--text-muted)]">Amount (tap for keypad)</span>
              <span className="text-xl font-bold text-[var(--text-primary)] tabular-nums">
                {defaultCurrency}
                {txAmount || '0'}
              </span>
            </button>

            {/* Date & Time */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-[var(--text-muted)]">Date</label>
                <input
                  type="date"
                  value={txDate}
                  onFocus={() => setKeypadOpen(false)}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-[var(--text-muted)]">Time</label>
                <input
                  type="time"
                  value={txTime}
                  onFocus={() => setKeypadOpen(false)}
                  onChange={(e) => setTxTime(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {/* Account(s) — ALWAYS visible with grouped dropdown */}
            <div className="space-y-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-semibold text-[var(--text-muted)]">
                    {txType === 'income'
                      ? 'Account (Deposit To)'
                      : txType === 'transfer'
                        ? 'From Account'
                        : 'Account (Paid From)'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setKeypadOpen(false);
                      setTxModalOpen(false);
                      setSettingsTab('accounts');
                      onOpenSettings?.();
                    }}
                    className="text-[10px] font-semibold text-[var(--fg-sky)] hover:underline cursor-pointer"
                  >
                    + Add Account
                  </button>
                </div>
                <select
                  value={txAccountId}
                  onFocus={() => setKeypadOpen(false)}
                  onChange={(e) => setTxAccountId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                >
                  <option value="">
                    {moneyAccounts.length === 0 ? 'No accounts yet — tap + Add Account' : 'Select account'}
                  </option>
                  {nonEmptyAccountGroups.map(({ group, accounts }) => (
                    <optgroup key={group.id} label={`${group.icon} ${group.name}`}>
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.icon} {acc.name} ({formatMoney(balances[acc.id] ?? 0, defaultCurrency)})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              {txType === 'transfer' && (
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-[var(--text-muted)]">To Account</label>
                  <select
                    value={txToAccountId}
                    onFocus={() => setKeypadOpen(false)}
                    onChange={(e) => setTxToAccountId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                  >
                    <option value="">
                      {moneyAccounts.length < 2 ? 'Add at least 2 accounts first' : 'Select destination account'}
                    </option>
                    {nonEmptyAccountGroups.map(({ group, accounts }) => (
                      <optgroup key={group.id} label={`${group.icon} ${group.name}`}>
                        {accounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.icon} {acc.name} ({formatMoney(balances[acc.id] ?? 0, defaultCurrency)})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Category & Optional Subcategory dropdowns (Expense & Income ONLY — hidden on Transfer) */}
            {txType !== 'transfer' && (
              <div className="grid grid-cols-1 gap-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-semibold text-[var(--text-muted)]">Category</label>
                    <button
                      type="button"
                      onClick={() => {
                        setKeypadOpen(false);
                        setTxModalOpen(false);
                        setSettingsTab('categories');
                        onOpenSettings?.();
                      }}
                      className="text-[10px] font-semibold text-[var(--fg-sky)] hover:underline cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>
                  <select
                    value={txCategory}
                    onFocus={() => setKeypadOpen(false)}
                    onChange={(e) => {
                      setTxCategory(e.target.value);
                      setTxSubcategory('');
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                  >
                    {activeCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.emoji} {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                {availableSubcats.length > 0 && (
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-[var(--text-muted)]">
                      Subcategory (optional)
                    </label>
                    <select
                      value={txSubcategory}
                      onFocus={() => setKeypadOpen(false)}
                      onChange={(e) => setTxSubcategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                    >
                      <option value="">None (optional)</option>
                      {availableSubcats.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <input
              type="text"
              value={txTitle}
              onFocus={() => setKeypadOpen(false)}
              onChange={(e) => setTxTitle(e.target.value)}
              placeholder={txType === 'transfer' ? 'Note (e.g. ATM withdrawal)' : 'Note (optional)'}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
            />

            <button
              type="submit"
              className={`w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer capitalize ${
                txType === 'income'
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  : txType === 'transfer'
                    ? 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                    : 'bg-rose-500 hover:bg-rose-400 text-white'
              }`}
            >
              Save {txType}
            </button>
          </form>

          {/* Bottom-Docked In-App Numeric Keypad / Calculator Overlay */}
          {keypadOpen && (
            <div
              className="fixed inset-x-0 bottom-0 z-[60] flex justify-center bg-black/35 pt-2 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
              onClick={(e) => {
                e.stopPropagation();
                setKeypadOpen(false);
              }}
            >
              <div className="w-full max-w-sm shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <AmountKeypad
                  value={txAmount}
                  currency={defaultCurrency}
                  onChange={setTxAmount}
                  onDone={() => setKeypadOpen(false)}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Dedicated Spend Settings Modal */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3"
          onClick={() => onCloseSettings?.()}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[85vh] flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Spend Settings</h3>
              <button type="button" onClick={() => onCloseSettings?.()} className="p-1 text-[var(--text-secondary)] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1 px-4 pt-3 pb-2">
              {[
                { id: 'accounts', label: 'Accounts' },
                { id: 'groups', label: 'Groups' },
                { id: 'categories', label: 'Categories' },
                { id: 'currency', label: 'Currency' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSettingsTab(t.id)}
                  className={`py-1.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                    settingsTab === t.id
                      ? 'bg-amber-500 text-[#1c1917]'
                      : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-2 pb-4 space-y-3">
              {settingsTab === 'accounts' ? (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {ACCOUNT_PRESETS.map((pr) => (
                      <button
                        key={pr.name}
                        type="button"
                        onClick={() => handleAddAccount(pr)}
                        className="px-2.5 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-hover)] text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer"
                      >
                        {pr.icon} + {pr.name}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2 p-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-header)]/60">
                    <input
                      type="text"
                      value={accName}
                      onChange={(e) => setAccName(e.target.value)}
                      placeholder="Account name (e.g. HDFC Bank, ICICI Card)"
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                    />
                    <div className="flex gap-1.5">
                      {ACCOUNT_TYPES.map((at) => (
                        <button
                          key={at.id}
                          type="button"
                          onClick={() => {
                            setAccType(at.id);
                            setAccGroupId(defaultGroupIdForAccountType(at.id));
                          }}
                          className={`flex-1 py-1.5 rounded-xl border text-[10px] font-semibold cursor-pointer ${
                            accType === at.id
                              ? 'border-emerald-500 bg-emerald-500/15 text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {at.emoji} {at.label.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold text-[var(--text-muted)]">Group</span>
                        <button
                          type="button"
                          onClick={() => setSettingsTab('groups')}
                          className="text-[10px] font-semibold text-[var(--fg-sky)] cursor-pointer"
                        >
                          + New Group
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {allAccountGroups.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => setAccGroupId(g.id)}
                            style={{
                              borderColor: accGroupId === g.id ? g.color : undefined,
                              backgroundColor: accGroupId === g.id ? `${g.color}22` : undefined,
                            }}
                            className="px-2 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-hover)] text-[10px] font-semibold text-[var(--text-primary)] cursor-pointer"
                          >
                            {g.icon} {g.name}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        step="0.01"
                        value={accOpening}
                        onChange={(e) => setAccOpening(e.target.value)}
                        placeholder={`Opening balance (${defaultCurrency}0)`}
                        className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddAccount()}
                        className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    {nonEmptyAccountGroups.length === 0 ? (
                      <p className="text-[11px] text-[var(--text-muted)] text-center py-3">
                        No accounts yet. Add your banks, credit cards, or cash above.
                      </p>
                    ) : (
                      nonEmptyAccountGroups.map(({ group, accounts, totalBalance: grpTotal }) => (
                        <div key={group.id} className="space-y-1.5">
                          <div className="flex items-center justify-between px-1">
                            <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                              {group.icon} {group.name} ({accounts.length})
                            </span>
                            <span className="text-[10px] font-bold text-[var(--text-secondary)] tabular-nums">
                              {formatMoney(grpTotal, defaultCurrency)}
                            </span>
                          </div>
                          {accounts.map((acc) => {
                            const currentGid = resolveAccountGroupId(acc, moneyAccountGroups);
                            return (
                              <div
                                key={acc.id}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-header)]"
                              >
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <span className="shrink-0">{acc.icon}</span>
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                      {acc.name}
                                    </div>
                                    <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                                      {formatMoney(balances[acc.id] ?? 0, defaultCurrency)}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <select
                                    value={currentGid}
                                    onChange={(e) => handleMoveAccountGroup(acc.id, e.target.value)}
                                    aria-label={`Group for ${acc.name}`}
                                    className="max-w-[116px] px-1.5 py-1 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-[10px] text-[var(--text-primary)] outline-none"
                                  >
                                    {allAccountGroups.map((g) => (
                                      <option key={g.id} value={g.id}>
                                        {g.icon} {g.name}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => onSaveAccounts?.(moneyAccounts.filter((x) => x.id !== acc.id))}
                                    className="p-1 text-[var(--fg-rose)] cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ))
                    )}
                  </div>
                </>
              ) : settingsTab === 'groups' ? (
                <>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Organize your banks, credit cards, cash, wallets, or custom groups like Investments &amp; Loans.
                  </p>
                  <form onSubmit={handleAddGroup} className="space-y-2 p-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-header)]/60">
                    <div className="flex flex-wrap gap-1">
                      {GROUP_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => setGroupEmoji(em)}
                          className={`w-7 h-7 rounded-lg border text-sm cursor-pointer ${
                            groupEmoji === em ? 'border-emerald-500 bg-emerald-500/20' : 'border-transparent hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {ACCOUNT_GROUP_COLORS.map((col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => setGroupColor(col)}
                          style={{ backgroundColor: col }}
                          className={`w-5 h-5 rounded-full cursor-pointer transition ${
                            groupColor === col ? 'ring-2 ring-white scale-110' : 'opacity-70'
                          }`}
                          aria-label={`Color ${col}`}
                        />
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        placeholder="New group (e.g. Investments, Business)"
                        className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </form>

                  <div className="space-y-1.5">
                    {groupedAccounts.map(({ group, accounts, totalBalance: grpTotal }) => (
                      <div
                        key={group.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-header)]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            style={{ backgroundColor: `${group.color}24` }}
                            className="w-8 h-8 rounded-xl flex items-center justify-center text-base shrink-0"
                          >
                            {group.icon}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                {group.name}
                              </span>
                              {group.isDefault && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[var(--bg-hover)] text-[var(--text-muted)] font-semibold">
                                  Default
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                              {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'} · {formatMoney(grpTotal, defaultCurrency)}
                            </div>
                          </div>
                        </div>
                        {!group.isDefault && (
                          <button
                            type="button"
                            onClick={() => handleDeleteGroup(group.id)}
                            title="Delete custom group"
                            className="p-1 text-[var(--fg-rose)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              ) : settingsTab === 'categories' ? (
                <>
                  <div className="grid grid-cols-2 gap-1.5">
                    {['expense', 'income'].map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setCatKind(k)}
                        className={`py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer ${
                          catKind === k
                            ? k === 'income'
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-rose-500 text-white'
                            : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {k} Category
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {CAT_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setCatEmoji(em)}
                        className={`w-8 h-8 rounded-lg border text-sm cursor-pointer ${
                          catEmoji === em ? 'border-emerald-500 bg-emerald-500/20' : 'border-transparent hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={handleAddCategory} className="flex gap-2">
                    <input
                      type="text"
                      value={catLabel}
                      onChange={(e) => setCatLabel(e.target.value)}
                      placeholder={`New ${catKind} category`}
                      className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                    />
                    <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold cursor-pointer">
                      Add
                    </button>
                  </form>
                  <div className="space-y-1.5">
                    {customMoneyCategories.length === 0 ? (
                      <p className="text-[11px] text-[var(--text-muted)] text-center py-2">
                        No custom categories yet. Defaults are always available.
                      </p>
                    ) : (
                      customMoneyCategories.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-header)]"
                        >
                          <div className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                            <span>{c.emoji}</span>
                            <span className="font-semibold">{c.label}</span>
                            <span className="text-[10px] uppercase text-[var(--text-muted)]">({c.kind})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onSaveCustomCategories?.(customMoneyCategories.filter((x) => x.id !== c.id))}
                            className="p-1 text-[var(--fg-rose)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Subcategories Manager */}
                  <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
                    <div className="text-xs font-bold text-[var(--text-primary)]">Subcategories (Optional)</div>
                    <select
                      value={subCatTargetId}
                      onChange={(e) => setSubCatTargetId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                    >
                      {allCategoriesList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.emoji} {c.label} ({c.kind})
                        </option>
                      ))}
                    </select>
                    <form onSubmit={handleAddSubcategory} className="flex gap-2">
                      <input
                        type="text"
                        value={subCatInput}
                        onChange={(e) => setSubCatInput(e.target.value)}
                        placeholder="Add subcategory (e.g. Dining Out, Fuel)"
                        className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold cursor-pointer"
                      >
                        Add
                      </button>
                    </form>
                    <div className="flex flex-wrap gap-1.5">
                      {(moneySubcategories[subCatTargetId] || []).length === 0 ? (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          No subcategories under this category yet.
                        </span>
                      ) : (
                        (moneySubcategories[subCatTargetId] || []).map((sub) => (
                          <span
                            key={sub}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-header)] border border-[var(--border-subtle)] text-[11px] font-medium text-[var(--text-primary)]"
                          >
                            <span>{sub}</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteSubcategory(subCatTargetId, sub)}
                              className="text-[var(--fg-rose)] cursor-pointer"
                              aria-label={`Remove ${sub}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {CURRENCIES.map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => onSaveDefaultCurrency?.(cur)}
                      className={`py-4 rounded-2xl border text-xl font-bold cursor-pointer ${
                        defaultCurrency === cur
                          ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                          : 'bg-[var(--bg-hover)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
