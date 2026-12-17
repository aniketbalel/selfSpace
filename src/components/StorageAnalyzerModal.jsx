import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  HardDrive,
  Mic,
  FileText,
  Trash2,
  FolderOpen,
  Layers,
  RefreshCw,
  CheckSquare,
  Square,
  Play,
  Pause,
  Filter,
  AlertTriangle,
} from 'lucide-react';
import { formatBytes } from '../lib/helpers';
import { formatDurationMs, formatTime, STATUS_MAP } from '../lib/constants';

const SUPABASE_FREE_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB

const STATUS_PILL_CLASSES = {
  pending: 'bg-amber-500/15 text-[var(--fg-amber)] border border-amber-500/30',
  working: 'bg-sky-500/15 text-[var(--fg-sky)] border border-sky-500/30',
  done: 'bg-emerald-500/15 text-[var(--fg-emerald)] border border-emerald-500/30',
  due: 'bg-rose-500/15 text-[var(--fg-rose)] border border-rose-500/30',
  later: 'bg-violet-500/15 text-[var(--fg-violet)] border border-violet-500/30',
  not_happened: 'bg-[var(--bg-active)] text-[var(--text-secondary)] border border-[var(--border-subtle)]',
  note: 'bg-emerald-500/10 text-[var(--fg-emerald)] border border-emerald-500/25',
};

export default function StorageAnalyzerModal({
  isCloudConnected,
  getStorageReport,
  onDeleteMessages,
  onClose,
}) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('projects'); // 'projects' | 'categories' | 'files'
  const [mediaFilter, setMediaFilter] = useState('all'); // 'all' | 'voice' | 'file' | 'done'
  const [projectFilter, setProjectFilter] = useState(null); // { id, name, icon }
  const [categoryFilter, setCategoryFilter] = useState(null); // { id, name, icon }
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [deleting, setDeleting] = useState(false);
  const [playingId, setPlayingId] = useState(null);
  const audioRef = useRef(null);
  const mountedRef = useRef(true);
  const loadSeqRef = useRef(0);
  const getReportRef = useRef(getStorageReport);
  getReportRef.current = getStorageReport;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const loadReport = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError('');
    try {
      const data = await getReportRef.current();
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      setReport(data);
      setSelectedIds(new Set());
    } catch (err) {
      if (!mountedRef.current || seq !== loadSeqRef.current) return;
      setError(err?.message || 'Failed to analyze storage.');
    } finally {
      if (mountedRef.current && seq === loadSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    loadReport();
    return () => {
      mountedRef.current = false;
      loadSeqRef.current += 1;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [loadReport]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCloseRef.current?.();
    };
    const onOtherPlay = (e) => {
      if (e.detail?.id !== 'storage-preview' && audioRef.current) {
        audioRef.current.pause();
        setPlayingId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('taskchat:play', onOtherPlay);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('taskchat:play', onOtherPlay);
    };
  }, []);

  const filteredItems = useMemo(() => {
    if (!report?.items) return [];
    return report.items.filter((item) => {
      if (projectFilter && item.projectId !== projectFilter.id) return false;
      if (categoryFilter && item.categoryId !== categoryFilter.id) return false;
      if (mediaFilter === 'voice' && item.type !== 'voice') return false;
      if (mediaFilter === 'file' && item.type !== 'file') return false;
      if (mediaFilter === 'done' && item.status !== 'done') return false;
      return true;
    });
  }, [report, projectFilter, categoryFilter, mediaFilter]);

  const selectedBytes = useMemo(() => {
    if (!report?.items || selectedIds.size === 0) return 0;
    return report.items.reduce(
      (sum, item) => (selectedIds.has(item.messageId) ? sum + (item.sizeBytes || 0) : sum),
      0
    );
  }, [report, selectedIds]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    if (filteredItems.length === 0) return;
    const allSelected = filteredItems.every((i) => selectedIds.has(i.messageId));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredItems.map((i) => i.messageId)));
    }
  };

  const selectDoneMedia = () => {
    const doneIds = (report?.items || [])
      .filter((i) => i.status === 'done')
      .map((i) => i.messageId);
    setSelectedIds(new Set(doneIds));
    setTab('files');
    setMediaFilter('done');
  };

  const handleDeleteIds = async (ids) => {
    if (!ids || ids.length === 0 || deleting) return;
    const totalToFree = (report?.items || [])
      .filter((i) => ids.includes(i.messageId))
      .reduce((sum, i) => sum + (i.sizeBytes || 0), 0);

    const ok = window.confirm(
      `Permanently delete ${ids.length} media ${ids.length === 1 ? 'item' : 'items'} (${formatBytes(
        totalToFree
      )})?\n\nThis will remove the stored voice/file AND delete the corresponding message card(s) from your chat.`
    );
    if (!ok) return;

    if (audioRef.current && ids.includes(playingId)) {
      audioRef.current.pause();
      setPlayingId(null);
    }

    setDeleting(true);
    try {
      await onDeleteMessages(ids);
      if (mountedRef.current) {
        await loadReport();
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err?.message || 'Failed to delete selected items.');
      }
    } finally {
      if (mountedRef.current) {
        setDeleting(false);
      }
    }
  };

  const togglePlayAudio = (item) => {
    if (!item.audioUrl) return;
    if (playingId === item.messageId && audioRef.current) {
      audioRef.current.pause();
      setPlayingId(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    window.dispatchEvent(new CustomEvent('taskchat:play', { detail: { id: 'storage-preview' } }));
    const audio = new Audio(item.audioUrl);
    audioRef.current = audio;
    audio.onended = () => {
      if (mountedRef.current) setPlayingId(null);
    };
    audio.onerror = () => {
      if (mountedRef.current) setPlayingId(null);
    };
    audio.play().catch(() => {
      if (mountedRef.current) setPlayingId(null);
    });
    setPlayingId(item.messageId);
  };

  const totalBytes = report?.totalBytes || 0;
  const voiceBytes = report?.voiceBytes || 0;
  const fileBytes = report?.fileBytes || 0;
  const voicePct = totalBytes > 0 ? Math.round((voiceBytes / totalBytes) * 100) : 0;
  const filePct = totalBytes > 0 ? 100 - voicePct : 0;
  const cloudQuotaPct = Math.min(100, Math.round((totalBytes / SUPABASE_FREE_QUOTA_BYTES) * 1000) / 10);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start sm:items-center justify-center overflow-y-auto p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Storage Analyzer"
        className="my-auto w-full max-w-3xl max-h-[calc(var(--vvh,100dvh)-1rem)] sm:max-h-[92dvh] bg-[var(--bg-modal)] border border-[var(--border-subtle)] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 bg-[var(--bg-header)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-[var(--fg-emerald)] flex items-center justify-center shrink-0">
              <HardDrive size={19} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[var(--text-primary)] truncate">
                Storage Analyzer
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {isCloudConnected
                  ? 'Supabase Cloud Bucket (taskchat-media)'
                  : 'Local Browser IndexedDB Blob Store'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={loadReport}
              disabled={loading || deleting}
              title="Refresh storage scan"
              aria-label="Refresh storage scan"
              className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close"
              aria-label="Close storage analyzer"
              className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-[var(--fg-rose)] flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Summary Card */}
          <div className="p-4 rounded-xl bg-[var(--bg-header)]/60 border border-[var(--border-subtle)] space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="text-xs text-[var(--text-secondary)]">Total Media Used</div>
                <div className="text-2xl font-bold text-[var(--text-primary)]">
                  {loading ? 'Scanning…' : formatBytes(totalBytes)}
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Voice: {formatBytes(voiceBytes)} ({report?.voiceCount || 0})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                  Files: {formatBytes(fileBytes)} ({report?.fileCount || 0})
                </span>
              </div>
            </div>

            {/* Breakdown Bar */}
            <div className="h-2.5 w-full rounded-full bg-[var(--bg-active)] overflow-hidden flex">
              {totalBytes > 0 ? (
                <>
                  <div
                    className="bg-emerald-500 h-full transition-all"
                    style={{ width: `${voicePct}%` }}
                    title={`Voice: ${voicePct}%`}
                  />
                  <div
                    className="bg-sky-500 h-full transition-all"
                    style={{ width: `${filePct}%` }}
                    title={`Files: ${filePct}%`}
                  />
                </>
              ) : (
                <div className="w-full h-full bg-[var(--bg-active)]" />
              )}
            </div>

            {isCloudConnected && (
              <div className="pt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span>Supabase Free Tier (1 GB Storage)</span>
                <span>{cloudQuotaPct}% used</span>
              </div>
            )}

            {/* Quick Cleanup Action */}
            {!loading && (report?.items || []).some((i) => i.status === 'done') && (
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)]">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  Tip: Media on completed (&quot;Done&quot;) tasks can be cleaned up safely.
                </span>
                <button
                  type="button"
                  onClick={selectDoneMedia}
                  className="text-xs px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-[var(--fg-emerald)] hover:bg-emerald-500/25 font-medium cursor-pointer"
                >
                  Review Done Tasks Media
                </button>
              </div>
            )}
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-[var(--bg-header)]/70 p-1 rounded-xl border border-[var(--border-subtle)]">
              {[
                { id: 'projects', label: 'Projects', icon: FolderOpen },
                { id: 'categories', label: 'Categories', icon: Layers },
                { id: 'files', label: `Files & Voice (${report?.items?.length || 0})`, icon: FileText },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-emerald-500 text-slate-950 font-semibold shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <Icon size={14} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={() => handleDeleteIds(Array.from(selectedIds))}
                disabled={deleting}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-[var(--fg-rose)] hover:bg-rose-500/25 text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                <Trash2 size={14} />
                <span>
                  Delete Selected ({selectedIds.size} • {formatBytes(selectedBytes)})
                </span>
              </button>
            )}
          </div>

          {/* Tab Content */}
          {loading ? (
            <div className="py-12 text-center text-sm text-[var(--text-secondary)]">
              Scanning media storage…
            </div>
          ) : (report?.items?.length || 0) === 0 ? (
            <div className="py-12 text-center space-y-2">
              <HardDrive size={32} className="mx-auto text-[var(--text-muted)]" />
              <div className="text-sm text-[var(--text-primary)] font-medium">Storage is clean</div>
              <div className="text-xs text-[var(--text-secondary)]">
                No voice notes or file attachments are currently stored.
              </div>
            </div>
          ) : tab === 'projects' ? (
            <div className="space-y-2">
              {report.byProject.map((p) => {
                const pct = totalBytes > 0 ? Math.max(2, Math.round((p.totalBytes / totalBytes) * 100)) : 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setProjectFilter({ id: p.id, name: p.name, icon: p.icon });
                      setCategoryFilter(null);
                      setTab('files');
                    }}
                    className="w-full text-left p-3 rounded-xl bg-[var(--bg-header)]/50 hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] transition space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-base">{p.icon || '📁'}</span>
                        <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {p.name}
                        </span>
                        <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                          {p.itemCount} {p.itemCount === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[var(--fg-emerald)] shrink-0">
                        {formatBytes(p.totalBytes)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-active)] overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>
                        Voice {formatBytes(p.voiceBytes)} • Files {formatBytes(p.fileBytes)}
                      </span>
                      {p.doneMediaCount > 0 && (
                        <span className="text-[var(--fg-emerald)] font-medium">
                          {p.doneMediaCount} on Done tasks
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : tab === 'categories' ? (
            <div className="space-y-2">
              {report.byCategory.map((c) => {
                const pct = totalBytes > 0 ? Math.max(2, Math.round((c.totalBytes / totalBytes) * 100)) : 0;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCategoryFilter({ id: c.id, name: c.name, icon: c.icon });
                      setProjectFilter(null);
                      setTab('files');
                    }}
                    className="w-full text-left p-3 rounded-xl bg-[var(--bg-header)]/50 hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] transition space-y-2 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-base">{c.icon || '🗂️'}</span>
                        <span className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {c.name}
                        </span>
                        <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                          {c.projectCount} {c.projectCount === 1 ? 'project' : 'projects'} • {c.itemCount} media
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[var(--fg-sky)] shrink-0">
                        {formatBytes(c.totalBytes)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--bg-active)] overflow-hidden">
                      <div
                        className="h-full bg-sky-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      Voice {formatBytes(c.voiceBytes)} • Files {formatBytes(c.fileBytes)}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'voice', label: 'Voice Notes' },
                    { id: 'file', label: 'Files' },
                    { id: 'done', label: 'Done Tasks' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setMediaFilter(f.id)}
                      className={`px-2.5 py-1 rounded-full text-xs border transition cursor-pointer ${
                        mediaFilter === f.id
                          ? 'bg-emerald-500/20 border-emerald-500/60 text-[var(--fg-emerald)] font-semibold'
                          : 'bg-[var(--bg-input-field)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}

                  {projectFilter && (
                    <button
                      type="button"
                      onClick={() => setProjectFilter(null)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-[var(--bg-active)] border border-emerald-500/45 text-[var(--text-primary)] cursor-pointer"
                    >
                      <Filter size={11} />
                      <span>
                        {projectFilter.icon} {projectFilter.name}
                      </span>
                      <X size={12} />
                    </button>
                  )}

                  {categoryFilter && (
                    <button
                      type="button"
                      onClick={() => setCategoryFilter(null)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-[var(--bg-active)] border border-sky-500/45 text-[var(--text-primary)] cursor-pointer"
                    >
                      <Filter size={11} />
                      <span>
                        {categoryFilter.icon} {categoryFilter.name}
                      </span>
                      <X size={12} />
                    </button>
                  )}
                </div>

                {filteredItems.length > 0 && (
                  <button
                    type="button"
                    onClick={selectAllVisible}
                    className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {filteredItems.every((i) => selectedIds.has(i.messageId)) ? (
                      <CheckSquare size={15} className="text-[var(--fg-emerald)]" />
                    ) : (
                      <Square size={15} />
                    )}
                    <span>Select All ({filteredItems.length})</span>
                  </button>
                )}
              </div>

              {/* Media Items List */}
              {filteredItems.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-secondary)]">
                  No media items match the current filter.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredItems.map((item) => {
                    const checked = selectedIds.has(item.messageId);
                    const statusInfo = STATUS_MAP[item.status] || STATUS_MAP.pending;
                    const statusPillClass =
                      STATUS_PILL_CLASSES[item.status] || STATUS_PILL_CLASSES.pending;
                    const isVoice = item.type === 'voice';
                    const isPlaying = playingId === item.messageId;

                    return (
                      <div
                        key={item.messageId}
                        className={`p-3 rounded-xl border transition flex items-center gap-3 ${
                          checked
                            ? 'bg-emerald-500/10 border-emerald-500/45'
                            : 'bg-[var(--bg-header)]/50 border-[var(--border-subtle)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSelect(item.messageId)}
                          className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
                          title={checked ? 'Deselect' : 'Select'}
                          aria-label={checked ? 'Deselect item' : 'Select item'}
                        >
                          {checked ? (
                            <CheckSquare size={18} className="text-[var(--fg-emerald)]" />
                          ) : (
                            <Square size={18} />
                          )}
                        </button>

                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            isVoice
                              ? 'bg-emerald-500/15 text-[var(--fg-emerald)]'
                              : 'bg-sky-500/15 text-[var(--fg-sky)]'
                          }`}
                        >
                          {isVoice ? <Mic size={17} /> : <FileText size={17} />}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-medium text-[var(--text-primary)] truncate">
                              {isVoice
                                ? `Voice Note (${formatDurationMs(item.durationMs || 0)})`
                                : item.attachmentName || 'Attachment'}
                            </span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${statusPillClass}`}
                            >
                              {statusInfo.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                            {item.projectIcon} {item.projectName} • {formatTime(item.createdAt)}
                            {item.content ? ` • "${item.content}"` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs font-semibold text-[var(--text-primary)] mr-1 tabular-nums">
                            {formatBytes(item.sizeBytes)}
                          </span>

                          {isVoice && item.audioUrl && (
                            <button
                              type="button"
                              onClick={() => togglePlayAudio(item)}
                              title={isPlaying ? 'Pause' : 'Play voice note'}
                              aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
                              className="p-1.5 rounded-lg bg-[var(--bg-active)] text-[var(--fg-emerald)] hover:bg-emerald-500/20 cursor-pointer"
                            >
                              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDeleteIds([item.messageId])}
                            disabled={deleting}
                            title="Delete media & chat message"
                            aria-label="Delete media and chat message"
                            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--fg-rose)] hover:bg-rose-500/15 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
