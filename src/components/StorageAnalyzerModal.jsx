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
  const getReportRef = useRef(getStorageReport);
  getReportRef.current = getStorageReport;

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getReportRef.current();
      setReport(data);
      setSelectedIds(new Set());
    } catch (err) {
      setError(err?.message || 'Failed to analyze storage.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport();
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [loadReport]);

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
      await loadReport();
    } catch (err) {
      setError(err?.message || 'Failed to delete selected items.');
    } finally {
      setDeleting(false);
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
    const audio = new Audio(item.audioUrl);
    audioRef.current = audio;
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => setPlayingId(null);
    audio.play().catch(() => setPlayingId(null));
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
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] bg-[#111b21] border border-[#2a3942] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#222e35] flex items-center justify-between gap-3 bg-[#182229]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#00a884]/15 text-[#00a884] flex items-center justify-center shrink-0">
              <HardDrive size={19} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#e9edef] truncate">
                Storage Analyzer
              </h2>
              <p className="text-[11px] text-[#8696a0] truncate">
                {isCloudConnected
                  ? 'Supabase Cloud Bucket (taskchat-media)'
                  : 'Local Browser IndexedDB Blob Store'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={loadReport}
              disabled={loading || deleting}
              title="Refresh storage scan"
              className="p-2 rounded-lg text-[#aebac1] hover:text-white hover:bg-[#202c33] disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              onClick={onClose}
              title="Close"
              className="p-2 rounded-lg text-[#aebac1] hover:text-white hover:bg-[#202c33]"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
              <AlertTriangle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Summary Card */}
          <div className="p-4 rounded-xl bg-[#182229] border border-[#2a3942] space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="text-xs text-[#8696a0]">Total Media Used</div>
                <div className="text-2xl font-bold text-[#e9edef]">
                  {loading ? 'Scanning…' : formatBytes(totalBytes)}
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs text-[#aebac1]">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#00a884]" />
                  Voice: {formatBytes(voiceBytes)} ({report?.voiceCount || 0})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#38bdf8]" />
                  Files: {formatBytes(fileBytes)} ({report?.fileCount || 0})
                </span>
              </div>
            </div>

            {/* Breakdown Bar */}
            <div className="h-2.5 w-full rounded-full bg-[#202c33] overflow-hidden flex">
              {totalBytes > 0 ? (
                <>
                  <div
                    className="bg-[#00a884] h-full transition-all"
                    style={{ width: `${voicePct}%` }}
                    title={`Voice: ${voicePct}%`}
                  />
                  <div
                    className="bg-[#38bdf8] h-full transition-all"
                    style={{ width: `${filePct}%` }}
                    title={`Files: ${filePct}%`}
                  />
                </>
              ) : (
                <div className="w-full h-full bg-[#202c33]" />
              )}
            </div>

            {isCloudConnected && (
              <div className="pt-1 flex items-center justify-between text-[11px] text-[#8696a0]">
                <span>Supabase Free Tier (1 GB Storage)</span>
                <span>{cloudQuotaPct}% used</span>
              </div>
            )}

            {/* Quick Cleanup Action */}
            {!loading && (report?.items || []).some((i) => i.status === 'done') && (
              <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[#222e35]">
                <span className="text-[11px] text-[#8696a0]">
                  Tip: Media on completed (&quot;Done&quot;) tasks can be cleaned up safely.
                </span>
                <button
                  onClick={selectDoneMedia}
                  className="text-xs px-2.5 py-1 rounded-lg bg-[#00a884]/15 text-[#00a884] hover:bg-[#00a884]/25 font-medium"
                >
                  Review Done Tasks Media
                </button>
              </div>
            )}
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-[#182229] p-1 rounded-xl border border-[#222e35]">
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
                    onClick={() => setTab(t.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                      active
                        ? 'bg-[#00a884] text-[#0b141a]'
                        : 'text-[#aebac1] hover:text-white hover:bg-[#202c33]'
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
                onClick={() => handleDeleteIds(Array.from(selectedIds))}
                disabled={deleting}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30 text-xs font-medium disabled:opacity-50"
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
            <div className="py-12 text-center text-sm text-[#8696a0]">
              Scanning media storage…
            </div>
          ) : (report?.items?.length || 0) === 0 ? (
            <div className="py-12 text-center space-y-2">
              <HardDrive size={32} className="mx-auto text-[#8696a0]/50" />
              <div className="text-sm text-[#e9edef] font-medium">Storage is clean</div>
              <div className="text-xs text-[#8696a0]">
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
                    onClick={() => {
                      setProjectFilter({ id: p.id, name: p.name, icon: p.icon });
                      setCategoryFilter(null);
                      setTab('files');
                    }}
                    className="w-full text-left p-3 rounded-xl bg-[#182229] hover:bg-[#202c33] border border-[#222e35] transition space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-base">{p.icon || '📁'}</span>
                        <span className="text-sm font-medium text-[#e9edef] truncate">
                          {p.name}
                        </span>
                        <span className="text-[11px] text-[#8696a0] shrink-0">
                          {p.itemCount} {p.itemCount === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[#00a884] shrink-0">
                        {formatBytes(p.totalBytes)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#111b21] overflow-hidden">
                      <div
                        className="h-full bg-[#00a884] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#8696a0]">
                      <span>
                        Voice {formatBytes(p.voiceBytes)} • Files {formatBytes(p.fileBytes)}
                      </span>
                      {p.doneMediaCount > 0 && (
                        <span className="text-emerald-400">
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
                    onClick={() => {
                      setCategoryFilter({ id: c.id, name: c.name, icon: c.icon });
                      setProjectFilter(null);
                      setTab('files');
                    }}
                    className="w-full text-left p-3 rounded-xl bg-[#182229] hover:bg-[#202c33] border border-[#222e35] transition space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-base">{c.icon || '🗂️'}</span>
                        <span className="text-sm font-medium text-[#e9edef] truncate">
                          {c.name}
                        </span>
                        <span className="text-[11px] text-[#8696a0] shrink-0">
                          {c.projectCount} {c.projectCount === 1 ? 'project' : 'projects'} • {c.itemCount} media
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[#38bdf8] shrink-0">
                        {formatBytes(c.totalBytes)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#111b21] overflow-hidden">
                      <div
                        className="h-full bg-[#38bdf8] rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-[#8696a0]">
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
                      onClick={() => setMediaFilter(f.id)}
                      className={`px-2.5 py-1 rounded-full text-xs border transition ${
                        mediaFilter === f.id
                          ? 'bg-[#00a884]/20 border-[#00a884] text-[#00a884]'
                          : 'bg-[#182229] border-[#2a3942] text-[#aebac1] hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}

                  {projectFilter && (
                    <button
                      onClick={() => setProjectFilter(null)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-[#202c33] border border-[#00a884]/50 text-[#e9edef]"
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
                      onClick={() => setCategoryFilter(null)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-[#202c33] border border-[#38bdf8]/50 text-[#e9edef]"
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
                    onClick={selectAllVisible}
                    className="flex items-center gap-1.5 text-xs text-[#aebac1] hover:text-white"
                  >
                    {filteredItems.every((i) => selectedIds.has(i.messageId)) ? (
                      <CheckSquare size={15} className="text-[#00a884]" />
                    ) : (
                      <Square size={15} />
                    )}
                    <span>Select All ({filteredItems.length})</span>
                  </button>
                )}
              </div>

              {/* Media Items List */}
              {filteredItems.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#8696a0]">
                  No media items match the current filter.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredItems.map((item) => {
                    const checked = selectedIds.has(item.messageId);
                    const statusInfo = STATUS_MAP[item.status] || STATUS_MAP.pending;
                    const isVoice = item.type === 'voice';
                    const isPlaying = playingId === item.messageId;

                    return (
                      <div
                        key={item.messageId}
                        className={`p-3 rounded-xl border transition flex items-center gap-3 ${
                          checked
                            ? 'bg-[#00a884]/10 border-[#00a884]/50'
                            : 'bg-[#182229] border-[#222e35] hover:border-[#2a3942]'
                        }`}
                      >
                        <button
                          onClick={() => toggleSelect(item.messageId)}
                          className="text-[#aebac1] hover:text-white shrink-0"
                          title={checked ? 'Deselect' : 'Select'}
                        >
                          {checked ? (
                            <CheckSquare size={18} className="text-[#00a884]" />
                          ) : (
                            <Square size={18} />
                          )}
                        </button>

                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            isVoice
                              ? 'bg-[#00a884]/15 text-[#00a884]'
                              : 'bg-[#38bdf8]/15 text-[#38bdf8]'
                          }`}
                        >
                          {isVoice ? <Mic size={17} /> : <FileText size={17} />}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs sm:text-sm font-medium text-[#e9edef] truncate">
                              {isVoice
                                ? `Voice Note (${formatDurationMs(item.durationMs || 0)})`
                                : item.attachmentName || 'Attachment'}
                            </span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${statusInfo.badgeClass}`}
                            >
                              {statusInfo.label}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#8696a0] truncate mt-0.5">
                            {item.projectIcon} {item.projectName} • {formatTime(item.createdAt)}
                            {item.content ? ` • "${item.content}"` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs font-semibold text-[#e9edef] mr-1">
                            {formatBytes(item.sizeBytes)}
                          </span>

                          {isVoice && item.audioUrl && (
                            <button
                              onClick={() => togglePlayAudio(item)}
                              title={isPlaying ? 'Pause' : 'Play voice note'}
                              className="p-1.5 rounded-lg bg-[#202c33] text-[#00a884] hover:bg-[#2a3942]"
                            >
                              {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                            </button>
                          )}

                          <button
                            onClick={() => handleDeleteIds([item.messageId])}
                            disabled={deleting}
                            title="Delete media & chat message"
                            className="p-1.5 rounded-lg text-[#8696a0] hover:text-red-400 hover:bg-red-500/10 disabled:opacity-50"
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
