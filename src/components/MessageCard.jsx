import { useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Bell,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  Download,
  Edit3,
  FileText,
  FolderOpen,
  MoreVertical,
  Pin,
  Plus,
  Reply,
  RotateCcw,
  SmilePlus,
  Star,
  Trash2,
  X,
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

export default function MessageCard({
  message,
  projects = [],
  stickers = [],
  theme = 'dark',
  showProjectBadge = false,
  onJumpToProject,
  onJumpToMessage,
  onReply,
  onUpdate,
  onToggleReaction,
  onCreateSticker,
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

  const statusMeta = STATUS_MAP[message.status] || STATUS_MAP.pending;
  const statusPillClass = theme === 'light' ? statusMeta.lightBgClass : statusMeta.bgClass;
  const overdue = isOverdueDate(message.due_at, message.status);
  const remindDue = isReminderDue(message.remind_at, message.status);
  const isDone = message.status === 'done';

  const bubbleBg =
    message.status === 'done'
      ? 'bg-[var(--bg-bubble-done)]'
      : message.status === 'due' || overdue || remindDue
        ? 'bg-[var(--bg-bubble-due)]'
        : 'bg-[var(--bg-bubble)]';

  const handleQuickDone = () => {
    onUpdate(message.id, { status: isDone ? 'pending' : 'done' });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    await onUpdate(message.id, { content: draftContent });
    setEditing(false);
  };

  const handleToggleChecklistItem = (idx) => {
    const next = (message.checklist || []).map((item, i) =>
      i === idx ? { ...item, done: !item.done } : item
    );
    onUpdate(message.id, { checklist: next });
  };

  const handleAddChecklistItem = async (e) => {
    e.preventDefault();
    const text = newStepText.trim();
    if (!text) return;
    const next = [...(message.checklist || []), { text, done: false }];
    await onUpdate(message.id, { checklist: next });
    setNewStepText('');
    setAddingStep(false);
  };

  const handleRemoveChecklistItem = (idx) => {
    const next = (message.checklist || []).filter((_, i) => i !== idx);
    onUpdate(message.id, { checklist: next });
  };

  const activeReactionIds = (message.reactions || []).map((r) => r.id);
  const isImageAttachment =
    message.attachment_url && String(message.attachment_mime || '').startsWith('image/');

  return (
    <div
      id={`msg-${message.id}`}
      className="group relative flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5 transition-all"
    >
      {/* Main Chat / Voice Card Bubble */}
      <div
        className={`relative max-w-full sm:max-w-[68%] lg:max-w-[62%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 border border-[var(--border-subtle)] shadow-sm ${bubbleBg}`}
      >
        {/* Optional Project Origin Chip (Smart Views & Search) */}
        {showProjectBadge && message.project_name && (
          <button
            type="button"
            onClick={() => onJumpToProject?.(message.project_id, message.id)}
            className="mb-1.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-black/20 hover:bg-black/30 text-[var(--text-primary)] cursor-pointer"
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
            className="w-full text-left mb-2 px-2.5 py-1.5 rounded-lg bg-black/20 border-l-3 border-emerald-400 text-xs hover:bg-black/30 transition cursor-pointer"
          >
            <div className="font-semibold text-emerald-400 text-[11px]">
              {message.reply_to.type === 'voice'
                ? `🎤 Voice note (${formatDurationMs(message.reply_to.duration_ms)})`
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
            {isImageAttachment &&
            !String(message.attachment_mime || '').includes('svg') &&
            !String(message.attachment_name || '').toLowerCase().endsWith('.svg') ? (
              <a
                href={message.attachment_url}
                target="_blank"
                rel="noopener noreferrer"
                className="block"
              >
                <img
                  src={message.attachment_url}
                  alt={message.attachment_name || 'Attachment'}
                  className="max-h-64 rounded-xl object-contain border border-[var(--border-subtle)] bg-black/20"
                />
              </a>
            ) : (
              <a
                href={message.attachment_url}
                download={message.attachment_name || true}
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
                } ${isDone ? 'line-through opacity-75' : ''}`}
              >
                {message.content}
              </p>
            ) : (
              message.type === 'voice' && (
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

        {/* Sub-Checklist Items */}
        {Array.isArray(message.checklist) && message.checklist.length > 0 && (
          <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] space-y-1">
            {message.checklist.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2 text-xs group/chk">
                <button
                  type="button"
                  onClick={() => handleToggleChecklistItem(idx)}
                  className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 cursor-pointer ${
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
                  onClick={() => handleRemoveChecklistItem(idx)}
                  className="opacity-0 group-hover/chk:opacity-100 text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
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
                    ? 'bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50'
                    : 'bg-sky-500/15 text-sky-300'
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
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                <Calendar className="w-3 h-3" />
                {overdue ? `Overdue (${formatDueLabel(message.due_at)})` : formatDueLabel(message.due_at)}
              </span>
            )}
            {message.is_pinned && (
              <span className="inline-flex items-center gap-0.5 text-emerald-400" title="Pinned">
                <Pin className="w-3 h-3 fill-current" />
              </span>
            )}
            {message.is_starred && (
              <span className="inline-flex items-center gap-0.5 text-amber-400" title="Starred">
                <Star className="w-3 h-3 fill-current" />
              </span>
            )}
            {message.edited_at && <span className="italic opacity-75">edited</span>}
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            {message.__pending ? (
              <span
                title={message.__pendingLabel || 'Saving...'}
                className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-300"
              >
                <Clock className="w-3 h-3 animate-spin" />
                <span>{message.__pendingLabel || 'Saving...'}</span>
              </span>
            ) : message.__queuedOffline ? (
              <span
                title="Saved temporarily offline — will auto-sync to Cloud when internet returns"
                className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-300"
              >
                <Clock className="w-3 h-3" />
                <span>Offline · Auto-sync</span>
              </span>
            ) : message.__failed ? (
              <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-rose-300">
                <AlertCircle className="w-3 h-3" />
                <span>Failed</span>
                {onRetrySend && (
                  <button
                    type="button"
                    onClick={() => onRetrySend(message)}
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 cursor-pointer"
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
                className="p-0.5 rounded hover:bg-black/20 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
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
              onClick={() => {
                onReply(message);
                setMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/15 hover:bg-black/25 cursor-pointer"
            >
              <Reply className="w-3.5 h-3.5" /> Reply
            </button>
            <button
              type="button"
              onClick={() => {
                setShowRemindMenu((v) => !v);
                setShowDueMenu(false);
                setShowMoveMenu(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/15 hover:bg-black/25 text-amber-300 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" /> Remind
            </button>
            <button
              type="button"
              onClick={() => {
                setShowDueMenu((v) => !v);
                setShowRemindMenu(false);
                setShowMoveMenu(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/15 hover:bg-black/25 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" /> Due
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdate(message.id, { is_pinned: !message.is_pinned });
                setMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/15 hover:bg-black/25 cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5" /> {message.is_pinned ? 'Unpin' : 'Pin'}
            </button>
            <button
              type="button"
              onClick={() => {
                onUpdate(message.id, { is_starred: !message.is_starred });
                setMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/15 hover:bg-black/25 cursor-pointer"
            >
              <Star className="w-3.5 h-3.5" /> {message.is_starred ? 'Unstar' : 'Star'}
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingStep(true);
                setMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/15 hover:bg-black/25 cursor-pointer"
            >
              <CheckSquare className="w-3.5 h-3.5" /> + Step
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftContent(message.content || '');
                setEditing(true);
                setMenuOpen(false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/15 hover:bg-black/25 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" /> Edit
            </button>
            {projects.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  setShowMoveMenu((v) => !v);
                  setShowDueMenu(false);
                  setShowRemindMenu(false);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/15 hover:bg-black/25 cursor-pointer"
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
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>

            {showRemindMenu && (
              <div className="w-full mt-1.5 pt-1.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-1.5">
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
                      onUpdate(message.id, {
                        remind_at: reminderPresetIso(preset.id),
                        reminded_at: null,
                      });
                      setMenuOpen(false);
                    }}
                    className="px-2 py-1 rounded bg-amber-500/20 text-amber-200 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
                <input
                  type="datetime-local"
                  value={toLocalDateTimeInputValue(message.remind_at)}
                  onChange={(e) => {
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
                    className="px-2 py-1 rounded bg-black/20 text-[var(--text-secondary)] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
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
                  className="px-2 py-1 rounded bg-amber-500/20 text-amber-300 cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdate(message.id, { due_at: offsetIsoDate(1) });
                    setMenuOpen(false);
                  }}
                  className="px-2 py-1 rounded bg-sky-500/20 text-sky-300 cursor-pointer"
                >
                  Tomorrow
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdate(message.id, { due_at: offsetIsoDate(7) });
                    setMenuOpen(false);
                  }}
                  className="px-2 py-1 rounded bg-violet-500/20 text-violet-300 cursor-pointer"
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
                    className="px-2 py-1 rounded bg-black/20 text-[var(--text-secondary)] cursor-pointer"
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
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-black/20 hover:bg-emerald-500/20 cursor-pointer"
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
        <button
          type="button"
          onClick={handleQuickDone}
          title={isDone ? 'Mark as Pending' : 'Mark as Done'}
          aria-label={isDone ? 'Mark task as pending' : 'Mark task as done'}
          className={`w-7 h-7 rounded-full border flex items-center justify-center transition cursor-pointer ${
            isDone
              ? 'bg-emerald-500 border-emerald-400 text-slate-950 shadow-sm'
              : 'border-[var(--border-subtle)] bg-[var(--bg-bubble)]/80 text-[var(--text-secondary)] hover:border-emerald-400 hover:text-emerald-400'
          }`}
        >
          <Check className="w-3.5 h-3.5 stroke-[2.6]" />
        </button>

        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          title="Change task status sticker"
          className={`sticker-pop inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-medium transition cursor-pointer ${statusPillClass}`}
        >
          <span>{statusMeta.emoji}</span>
          <span>{statusMeta.shortLabel}</span>
        </button>

        {(message.reactions || []).map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => onToggleReaction(message.id, st.id)}
            title={`${st.label} (click to remove)`}
            style={{
              borderColor: `${st.color || '#64748b'}55`,
              backgroundColor: `${st.color || '#64748b'}22`,
            }}
            className="sticker-pop inline-flex items-center gap-1 px-2 py-1 rounded-full border text-xs font-medium text-[var(--text-primary)] hover:opacity-80 transition cursor-pointer"
          >
            <span>{st.emoji}</span>
            <span>{st.label}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          title="React with sticker"
          aria-label="React with sticker"
          className="w-7 h-7 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/70 hover:bg-[var(--bg-active)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition cursor-pointer"
        >
          <SmilePlus className="w-3.5 h-3.5" />
        </button>
        </div>
      )}

      {pickerOpen && (
        <StickerPicker
          currentStatus={message.status}
          activeReactionIds={activeReactionIds}
          stickers={stickers}
          theme={theme}
          onSelectStatus={(nextStatus) => onUpdate(message.id, { status: nextStatus })}
          onToggleReaction={(stickerId) => onToggleReaction(message.id, stickerId)}
          onCreateSticker={onCreateSticker}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  );
}
