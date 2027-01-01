import { useEffect, useState } from 'react';
import {
  AlarmClock,
  AlertCircle,
  ArrowRightLeft,
  Bell,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  FolderOpen,
  Monitor,
  MoreVertical,
  Pin,
  Plus,
  Reply,
  RotateCcw,
  SmilePlus,
  Star,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  STATUS_MAP,
  formatDueLabel,
  formatDurationMs,
  formatRemindAt,
  formatTime,
  isOverdueDate,
  isReminderDue,
  offsetIsoDate,
  reminderPresetIso,
  toLocalDateTimeInputValue,
  todayIsoDate,
} from '../lib/constants.js';
import StickerPicker from './StickerPicker.jsx';
import VoicePlayer from './VoicePlayer.jsx';
import StatusIcon from './StatusIcon.jsx';
import { convertHeicBlobToJpeg, isHeicFile } from '../lib/imageCompress.js';
import { extractFirstUrl } from '../lib/superFeatures.js';
import LinkPreviewCard from './LinkPreviewCard.jsx';
import {
  ensureNativeNotificationPermission,
  getMessageRemindType,
  setDefaultRemindType,
  setMessageRemindType,
} from '../lib/reminders.js';

export default function MessageCard({
  message,
  isFolder = false,
  projects = [],
  stickers = [],
  theme = 'dark',
  showProjectBadge = false,
  linkMeta,
  onUpdateLinkMeta,
  onJumpToProject,
  onJumpToMessage,
  onReply,
  onUpdate,
  onToggleReaction,
  onCreateSticker,
  onDeleteSticker,
  onMove,
  onDelete,
  onRetrySend,
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftContent, setDraftContent] = useState(message.content || '');
  const [addingStep, setAddingStep] = useState(false);
  const [newStepText, setNewStepText] = useState('');
  const [showMoveMenu, setShowMoveMenu] = useState(false);
  const [showDueMenu, setShowDueMenu] = useState(false);
  const [showRemindMenu, setShowRemindMenu] = useState(false);
  const [remindTypeDraft, setRemindTypeDraft] = useState(() => getMessageRemindType(message.id));
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [resolvedImgUrl, setResolvedImgUrl] = useState(message.attachment_url || '');
  const [convertingHeic, setConvertingHeic] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const statusMeta = STATUS_MAP[message.status] || STATUS_MAP.pending;
  const statusPillClass = theme === 'light' ? statusMeta.lightBgClass : statusMeta.bgClass;
  const overdue = isOverdueDate(message.due_at, message.status);
  const remindDue = isReminderDue(message.remind_at, message.status);
  const isDone = message.status === 'done';
  const isQueuedOffline = Boolean(message.__queuedOffline);

  const bubbleBg =
    message.status === 'done'
      ? 'bg-[var(--bg-bubble-done)]'
      : message.status === 'due' || overdue || remindDue
        ? 'bg-[var(--bg-bubble-due)]'
        : 'bg-[var(--bg-bubble)]';

  const handleQuickDone = () => {
    if (isQueuedOffline) return;
    onUpdate(message.id, { status: isDone ? 'pending' : 'done' });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (isQueuedOffline) return;
    await onUpdate(message.id, { content: draftContent });
    setEditing(false);
  };

  const handleToggleChecklistItem = (idx) => {
    if (isQueuedOffline) return;
    const next = (message.checklist || []).map((item, i) =>
      i === idx ? { ...item, done: !item.done } : item
    );
    onUpdate(message.id, { checklist: next });
  };

  const handleAddChecklistItem = async (e) => {
    e.preventDefault();
    if (isQueuedOffline) return;
    const text = newStepText.trim();
    if (!text) return;
    const newId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `chk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const next = [...(message.checklist || []), { id: newId, text, done: false }];
    await onUpdate(message.id, { checklist: next });
    setNewStepText('');
    setAddingStep(false);
  };

  const handleRemoveChecklistItem = (idx) => {
    if (isQueuedOffline) return;
    const next = (message.checklist || []).filter((_, i) => i !== idx);
    onUpdate(message.id, { checklist: next });
  };

  const activeReactionIds = (message.reactions || []).map((r) => r.id);
  const isSvgAttachment =
    String(message.attachment_mime || '').toLowerCase().includes('svg') ||
    String(message.attachment_name || '').toLowerCase().endsWith('.svg');
  const isHeicAttachment = isHeicFile(message.attachment_name, message.attachment_mime);
  const isImageAttachment =
    Boolean(message.attachment_url) &&
    !isSvgAttachment &&
    (String(message.attachment_mime || '').startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(String(message.attachment_name || '')));

  useEffect(() => {
    setImgFailed(false);
    setResolvedImgUrl(message.attachment_url || '');
    if (!isImageAttachment || !isHeicAttachment || !message.attachment_url) {
      setConvertingHeic(false);
      return undefined;
    }
    let cancelled = false;
    let objectUrl = '';
    setConvertingHeic(true);
    fetch(message.attachment_url)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch HEIC image');
        return res.blob();
      })
      .then((blob) => convertHeicBlobToJpeg(blob, 0.85))
      .then((jpegBlob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(jpegBlob);
        setResolvedImgUrl(objectUrl);
      })
      .catch(() => {
        if (!cancelled) setImgFailed(true);
      })
      .finally(() => {
        if (!cancelled) setConvertingHeic(false);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [message.attachment_url, isImageAttachment, isHeicAttachment]);

  useEffect(() => {
    if (!lightboxOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen]);

  return (
    <div
      id={`msg-${message.id}`}
      className="group relative flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 transition-all"
    >
      {/* Main Chat / Voice Card Bubble */}
      <div
        className={`relative max-w-full sm:max-w-[78%] lg:max-w-[68%] xl:max-w-[62%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 border border-[var(--border-subtle)] shadow-sm ${bubbleBg}`}
      >
        {/* Optional Project Origin Chip (Smart Views & Search) */}
        {showProjectBadge && message.project_name && (
          <button
            type="button"
            onClick={() => onJumpToProject?.(message.project_id, message.id)}
            className="mb-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] cursor-pointer"
          >
            <span>{message.project_icon || '📁'}</span>
            <span>{message.project_name}</span>
            <FolderOpen className="w-3 h-3 opacity-70" />
          </button>
        )}

        {/* Quoted Reply Preview */}
        {message.reply_to && (
          <button
            type="button"
            onClick={() => onJumpToMessage?.(message.reply_to.id)}
            className="w-full text-left mb-2 px-2.5 py-1.5 rounded-lg bg-[var(--surface-elevated)] border-l-3 border-emerald-500 text-xs hover:bg-[var(--surface-hover)] transition cursor-pointer"
          >
            <div className="font-semibold text-[var(--fg-emerald)] text-[11px]">
              {message.reply_to.type === 'voice'
                ? `Voice note (${formatDurationMs(message.reply_to.duration_ms)})`
                : 'Replying to task'}
            </div>
            <div className="truncate text-[var(--text-secondary)]">
              {message.reply_to.content || message.reply_to.attachment_name || 'Media card'}
            </div>
          </button>
        )}

        {/* Voice Note Player */}
        {message.type === 'voice' && message.audio_url && (
          <VoicePlayer
            messageId={message.id}
            src={message.audio_url}
            durationMs={message.duration_ms}
            waveform={message.waveform}
            theme={theme}
          />
        )}

        {/* Image / File Attachment */}
        {message.attachment_url && (
          <div className="mt-1 mb-1.5">
            {isImageAttachment && !imgFailed ? (
              convertingHeic ? (
                <div className="flex items-center gap-2 px-3 py-4 rounded-xl bg-black/25 border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin shrink-0" />
                  <span>Rendering photo preview...</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="group/img relative block w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black/25 cursor-zoom-in text-left"
                >
                  <img
                    src={resolvedImgUrl || message.attachment_url}
                    alt={message.attachment_name || 'Photo'}
                    loading="lazy"
                    onError={() => setImgFailed(true)}
                    className="w-full max-h-72 object-cover transition-transform duration-200 group-hover/img:scale-[1.02]"
                  />
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/65 backdrop-blur-sm text-white text-[10px] font-medium opacity-0 group-hover/img:opacity-100 transition">
                    <ZoomIn className="w-3 h-3" />
                    Preview
                  </span>
                </button>
              )
            ) : (
              <a
                href={message.attachment_url}
                download={message.attachment_name || true}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-black/20 hover:bg-black/30 border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              >
                <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="truncate max-w-[200px]">
                  {message.attachment_name || 'Download attachment'}
                </span>
                <Download className="w-3.5 h-3.5 opacity-70 shrink-0" />
              </a>
            )}
          </div>
        )}

        {/* WhatsApp-style Full-Screen Image Lightbox */}
        {lightboxOpen && isImageAttachment && !imgFailed && (
          <div
            onClick={() => setLightboxOpen(false)}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-3 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl flex items-center justify-between gap-3 pb-3 text-white"
            >
              <span className="text-xs sm:text-sm font-medium truncate text-slate-200">
                {message.attachment_name || 'Photo'}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={resolvedImgUrl || message.attachment_url}
                  download={message.attachment_name || 'photo.webp'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
                <a
                  href={resolvedImgUrl || message.attachment_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition"
                  title="Open in new tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label="Close image preview"
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img
              src={resolvedImgUrl || message.attachment_url}
              alt={message.attachment_name || 'Photo'}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[calc(var(--vvh,100dvh)-7rem)] sm:max-h-[82dvh] max-w-full rounded-xl object-contain shadow-2xl"
            />
            {message.content && (
              <p
                onClick={(e) => e.stopPropagation()}
                className="mt-3 max-w-2xl text-center text-sm text-slate-200 whitespace-pre-wrap break-words"
              >
                {message.content}
              </p>
            )}
          </div>
        )}

        {/* Text / Caption / Edit Mode */}
        {editing ? (
          <form onSubmit={handleSaveEdit} className="mt-1 space-y-1.5">
            <textarea
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              rows={2}
              autoFocus
              placeholder="Write task or voice summary..."
              className="w-full min-w-[220px] rounded-lg px-2.5 py-1.5 text-sm bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-emerald-500"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setDraftContent(message.content || '');
                }}
                className="px-2 py-1 text-xs rounded-md text-[var(--text-secondary)] hover:bg-black/15 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-500 text-slate-950 cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        ) : (
          <>
            {message.content ? (
              <p
                className={`text-[14px] leading-relaxed whitespace-pre-wrap break-words ${
                  message.type === 'voice' ? 'mt-1.5' : ''
                } ${!isFolder && isDone ? 'line-through opacity-75' : ''}`}
              >
                {message.content}
              </p>
            ) : (
              message.type === 'voice' && !isQueuedOffline && !message.__pending && !message.__failed && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftContent('');
                    setEditing(true);
                  }}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:text-emerald-400 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add text note
                </button>
              )
            )}
          </>
        )}

        {/* Rich Link Preview Card (Reels, YouTube, Amazon, Flipkart, Web) */}
        {!editing && message.content && message.type !== 'voice' && (() => {
          const firstUrl = extractFirstUrl(message.content);
          if (!firstUrl) return null;
          return (
            <LinkPreviewCard
              url={firstUrl}
              meta={linkMeta}
              compact
              onChangeMeta={onUpdateLinkMeta ? (next) => onUpdateLinkMeta(message.id, next) : undefined}
            />
          );
        })()}

        {/* Sub-Checklist Items */}
        {Array.isArray(message.checklist) && message.checklist.length > 0 && (
          <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] space-y-1">
            {message.checklist.map((item, idx) => (
              <div key={item.id || idx} className="flex items-center gap-2 text-xs group/chk">
                <button
                  type="button"
                  disabled={isQueuedOffline}
                  onClick={() => handleToggleChecklistItem(idx)}
                  className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                    item.done
                      ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                      : 'border-[var(--text-secondary)]/60 hover:border-emerald-400'
                  }`}
                >
                  {item.done && <Check className="w-3 h-3 stroke-[3]" />}
                </button>
                <span className={`flex-1 ${item.done ? 'line-through opacity-60' : ''}`}>
                  {item.text}
                </span>
                <button
                  type="button"
                  disabled={isQueuedOffline}
                  onClick={() => handleRemoveChecklistItem(idx)}
                  className="opacity-70 md:opacity-0 md:group-hover/chk:opacity-100 text-[var(--text-muted)] hover:text-[var(--fg-rose)] cursor-pointer disabled:hidden p-0.5"
                  aria-label="Remove step"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {addingStep && (
          <form onSubmit={handleAddChecklistItem} className="mt-2 flex items-center gap-1.5">
            <input
              type="text"
              value={newStepText}
              onChange={(e) => setNewStepText(e.target.value)}
              placeholder="New sub-task step..."
              autoFocus
              className="flex-1 px-2 py-1 rounded-md text-xs bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-[var(--text-primary)] outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="px-2 py-1 text-xs rounded-md bg-emerald-500 text-slate-950 font-medium cursor-pointer"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setAddingStep(false)}
              className="p-1 text-[var(--text-secondary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        )}

        {/* Footer Metadata + Hover/Mobile Actions Trigger */}
        <div className="mt-1.5 flex items-center justify-between gap-3 text-[11px] text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5 flex-wrap">
            {message.remind_at && (
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-medium ${
                  remindDue
                    ? 'bg-amber-500/20 text-[var(--fg-amber)] ring-1 ring-amber-500/45'
                    : 'bg-sky-500/15 text-[var(--fg-sky)]'
                }`}
              >
                <Bell className="w-3 h-3" />
                {formatRemindAt(message.remind_at)}
              </span>
            )}
            {message.due_at && (
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-medium ${
                  overdue
                    ? 'bg-rose-500/20 text-[var(--fg-rose)]'
                    : 'bg-amber-500/15 text-[var(--fg-amber)]'
                }`}
              >
                <Calendar className="w-3 h-3" />
                {overdue ? `Overdue (${formatDueLabel(message.due_at)})` : formatDueLabel(message.due_at)}
              </span>
            )}
            {message.is_pinned && (
              <span className="inline-flex items-center gap-0.5 text-emerald-500" title="Pinned">
                <Pin className="w-3 h-3 fill-current" />
              </span>
            )}
            {message.is_starred && (
              <span className="inline-flex items-center gap-0.5 text-amber-500" title="Starred">
                <Star className="w-3 h-3 fill-current" />
              </span>
            )}
            {message.edited_at && <span className="italic opacity-75">edited</span>}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            {message.__pending ? (
              <span
                title={message.__pendingLabel || 'Saving...'}
                className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--fg-amber)]"
              >
                <Clock className="w-3 h-3 animate-spin" />
                <span>{message.__pendingLabel || 'Saving...'}</span>
              </span>
            ) : message.__queuedOffline ? (
              <span
                title="Saved temporarily offline — will auto-sync to Cloud when internet returns"
                className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--fg-sky)]"
              >
                <Clock className="w-3 h-3" />
                <span>Offline · Auto-sync</span>
              </span>
            ) : message.__failed ? (
              <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-[var(--fg-rose)]">
                <AlertCircle className="w-3 h-3" />
                <span>Failed</span>
                {onRetrySend && (
                  <button
                    type="button"
                    onClick={() => onRetrySend(message)}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-[var(--fg-rose)] cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5" /> Retry
                  </button>
                )}
              </span>
            ) : null}
            <span className="tabular-nums">{formatTime(message.created_at)}</span>
            {!message.__pending && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen((v) => !v);
                  setShowDueMenu(false);
                  setShowRemindMenu(false);
                  setShowMoveMenu(false);
                }}
                aria-label="Card actions"
                className="p-1.5 -mr-1 -my-0.5 rounded-md hover:bg-[var(--surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Context Action Popover */}
        {menuOpen && (
          <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-1 text-xs">
            <button
              type="button"
              disabled={isQueuedOffline}
              onClick={() => {
                if (isQueuedOffline) return;
                onReply(message);
                setMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Reply className="w-3.5 h-3.5" /> Reply
            </button>
            <button
              type="button"
              disabled={isQueuedOffline}
              onClick={() => {
                if (isQueuedOffline) return;
                setShowRemindMenu((v) => !v);
                setShowDueMenu(false);
                setShowMoveMenu(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] text-[var(--fg-amber)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Bell className="w-3.5 h-3.5" /> Remind
            </button>
            <button
              type="button"
              disabled={isQueuedOffline}
              onClick={() => {
                if (isQueuedOffline) return;
                setShowDueMenu((v) => !v);
                setShowRemindMenu(false);
                setShowMoveMenu(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Calendar className="w-3.5 h-3.5" /> Due
            </button>
            <button
              type="button"
              disabled={isQueuedOffline}
              onClick={() => {
                if (isQueuedOffline) return;
                onUpdate(message.id, { is_pinned: !message.is_pinned });
                setMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Pin className="w-3.5 h-3.5" /> {message.is_pinned ? 'Unpin' : 'Pin'}
            </button>
            <button
              type="button"
              disabled={isQueuedOffline}
              onClick={() => {
                if (isQueuedOffline) return;
                onUpdate(message.id, { is_starred: !message.is_starred });
                setMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Star className="w-3.5 h-3.5" /> {message.is_starred ? 'Unstar' : 'Star'}
            </button>
            <button
              type="button"
              disabled={isQueuedOffline}
              onClick={() => {
                if (isQueuedOffline) return;
                setAddingStep(true);
                setMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <CheckSquare className="w-3.5 h-3.5" /> + Step
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(message.content || message.attachment_name || '').catch(() => {});
                setMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
            <button
              type="button"
              disabled={isQueuedOffline}
              onClick={() => {
                if (isQueuedOffline) return;
                setDraftContent(message.content || '');
                setEditing(true);
                setMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit
            </button>
            {projects.length > 1 && (
              <button
                type="button"
                disabled={isQueuedOffline}
                onClick={() => {
                  if (isQueuedOffline) return;
                  setShowMoveMenu((v) => !v);
                  setShowDueMenu(false);
                  setShowRemindMenu(false);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" /> Move
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onDelete(message.id);
                setMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 text-[var(--fg-rose)] hover:bg-rose-500/25 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>

            {showRemindMenu && (
              <div className="w-full mt-1.5 pt-1.5 border-t border-[var(--border-subtle)] space-y-1.5">
                <div className="flex flex-wrap items-center gap-1">
                  {[
                    { id: 'in_app', label: 'In-App', icon: Monitor },
                    { id: 'notification', label: 'Notify', icon: Bell },
                    { id: 'alarm', label: 'Alarm', icon: AlarmClock },
                  ].map((mode) => {
                    const ModeIcon = mode.icon;
                    const active = remindTypeDraft === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          setRemindTypeDraft(mode.id);
                          setMessageRemindType(message.id, mode.id);
                          setDefaultRemindType(mode.id);
                          if (mode.id !== 'in_app') {
                            ensureNativeNotificationPermission().catch(() => {});
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                          active
                            ? 'bg-amber-500/25 border-amber-500/50 text-[var(--fg-amber)] font-semibold'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <ModeIcon className="w-3 h-3" />
                        <span>{mode.label}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: '15m', label: 'In 15m' },
                  { id: '1h', label: 'In 1h' },
                  { id: 'today6pm', label: 'Today 6 PM' },
                  { id: 'tomorrow9am', label: 'Tomorrow 9 AM' },
                ].map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setMessageRemindType(message.id, remindTypeDraft);
                      if (remindTypeDraft !== 'in_app') {
                        ensureNativeNotificationPermission().catch(() => {});
                      }
                      onUpdate(message.id, {
                        remind_at: reminderPresetIso(preset.id),
                        reminded_at: null,
                      });
                      setMenuOpen(false);
                    }}
                    className="px-2 py-1 rounded bg-amber-500/20 text-[var(--fg-amber)] font-medium cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
                <input
                  type="datetime-local"
                  value={toLocalDateTimeInputValue(message.remind_at)}
                  onChange={(e) => {
                    setMessageRemindType(message.id, remindTypeDraft);
                    if (e.target.value && remindTypeDraft !== 'in_app') {
                      ensureNativeNotificationPermission().catch(() => {});
                    }
                    onUpdate(message.id, {
                      remind_at: e.target.value ? new Date(e.target.value).toISOString() : null,
                      reminded_at: null,
                    });
                    setMenuOpen(false);
                  }}
                  className="px-1.5 py-0.5 rounded bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs"
                />
                {message.remind_at && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdate(message.id, { remind_at: null, reminded_at: null });
                      setMenuOpen(false);
                    }}
                    className="px-2 py-1 rounded bg-[var(--surface-elevated)] text-[var(--text-secondary)] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                </div>
              </div>
            )}

            {showDueMenu && (
              <div className="w-full mt-1.5 pt-1.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onUpdate(message.id, { due_at: todayIsoDate() });
                    setMenuOpen(false);
                  }}
                  className="px-2 py-1 rounded bg-amber-500/20 text-[var(--fg-amber)] font-medium cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdate(message.id, { due_at: offsetIsoDate(1) });
                    setMenuOpen(false);
                  }}
                  className="px-2 py-1 rounded bg-sky-500/20 text-[var(--fg-sky)] font-medium cursor-pointer"
                >
                  Tomorrow
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdate(message.id, { due_at: offsetIsoDate(7) });
                    setMenuOpen(false);
                  }}
                  className="px-2 py-1 rounded bg-violet-500/20 text-[var(--fg-violet)] font-medium cursor-pointer"
                >
                  +7 Days
                </button>
                <input
                  type="date"
                  value={message.due_at || ''}
                  onChange={(e) => {
                    onUpdate(message.id, { due_at: e.target.value || null });
                    setMenuOpen(false);
                  }}
                  className="px-1.5 py-0.5 rounded bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs"
                />
                {message.due_at && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdate(message.id, { due_at: null });
                      setMenuOpen(false);
                    }}
                    className="px-2 py-1 rounded bg-[var(--surface-elevated)] text-[var(--text-secondary)] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}

            {showMoveMenu && (
              <div className="w-full mt-1.5 pt-1.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-1.5">
                <span className="text-[var(--text-secondary)]">Move to:</span>
                {projects
                  .filter((p) => p.id !== message.project_id)
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onMove(message.id, p.id);
                        setMenuOpen(false);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--surface-elevated)] hover:bg-emerald-500/20 cursor-pointer"
                    >
                      <span>{p.icon}</span>
                      <span>{p.name}</span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* BESIDE-CARD STICKER & REACTION ZONE */}
      {!message.__pending && !message.__failed && (
        <div className="flex flex-wrap items-center gap-1.5 pl-1 sm:pl-0">
        {!isFolder && (
          <button
            type="button"
            disabled={isQueuedOffline}
            onClick={handleQuickDone}
            title={isQueuedOffline ? 'Waiting for sync before updating' : isDone ? 'Mark as Pending' : 'Mark as Done'}
            aria-label={isDone ? 'Mark task as pending' : 'Mark task as done'}
            className={`w-7 h-7 rounded-full border flex items-center justify-center transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              isDone
                ? 'bg-emerald-500 border-emerald-400 text-slate-950 shadow-sm'
                : 'border-[var(--border-subtle)] bg-[var(--bg-bubble)]/80 text-[var(--text-secondary)] hover:border-emerald-400 hover:text-emerald-400'
            }`}
          >
            <Check className="w-3.5 h-3.5 stroke-[2.6]" />
          </button>
        )}

        {!isFolder && (
          <button
            type="button"
            disabled={isQueuedOffline}
            onClick={() => {
              if (!isQueuedOffline) setPickerOpen(true);
            }}
            title={isQueuedOffline ? 'Waiting for sync before changing status' : 'Change task status'}
            className={`sticker-pop inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-xs font-medium transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${statusPillClass}`}
          >
            <StatusIcon status={message.status || 'pending'} className="w-3 h-3 shrink-0" />
            <span>{statusMeta.shortLabel}</span>
          </button>
        )}

        {(message.reactions || []).map((st) => (
          <button
            key={st.id}
            type="button"
            disabled={isQueuedOffline}
            onClick={() => {
              if (!isQueuedOffline) onToggleReaction(message.id, st.id);
            }}
            title={isQueuedOffline ? 'Waiting for sync' : `${st.label} (click to remove)`}
            style={{
              borderColor: `${st.color || '#64748b'}55`,
              backgroundColor: `${st.color || '#64748b'}22`,
            }}
            className="sticker-pop inline-flex items-center gap-1 px-2 py-1 rounded-full border text-xs font-medium text-[var(--text-primary)] hover:opacity-80 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <span>{st.emoji}</span>
            <span>{st.label}</span>
          </button>
        ))}

        <button
          type="button"
          disabled={isQueuedOffline}
          onClick={() => {
            if (!isQueuedOffline) setPickerOpen(true);
          }}
          title={isQueuedOffline ? 'Waiting for sync before reacting' : 'React with sticker'}
          aria-label="React with sticker"
          className="w-7 h-7 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/70 hover:bg-[var(--bg-active)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <SmilePlus className="w-3.5 h-3.5" />
        </button>
        </div>
      )}

      {pickerOpen && !isQueuedOffline && (
        <StickerPicker
          currentStatus={message.status}
          activeReactionIds={activeReactionIds}
          stickers={stickers}
          theme={theme}
          onSelectStatus={(nextStatus) => onUpdate(message.id, { status: nextStatus })}
          onToggleReaction={(stickerId) => onToggleReaction(message.id, stickerId)}
          onCreateSticker={onCreateSticker}
          onDeleteSticker={onDeleteSticker}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
