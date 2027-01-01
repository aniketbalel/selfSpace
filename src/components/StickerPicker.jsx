import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { STATUS_STICKERS, STICKER_QUICK_EMOJIS } from '../lib/constants.js';
import StatusIcon from './StatusIcon.jsx';

export default function StickerPicker({
  currentStatus,
  activeReactionIds = [],
  stickers = [],
  theme = 'dark',
  onSelectStatus,
  onToggleReaction,
  onCreateSticker,
  onDeleteSticker,
  onClose,
}) {
  const [creating, setCreating] = useState(false);
  const [emoji, setEmoji] = useState('⚡');
  const [label, setLabel] = useState('');
  const [color, setColor] = useState('#10b981');
  const [saving, setSaving] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCloseRef.current?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!label.trim() || saving) return;
    setSaving(true);
    try {
      const created = await onCreateSticker({
        emoji: emoji.trim() || '🏷️',
        label: label.trim(),
        color,
      });
      if (created?.id) {
        await onToggleReaction(created.id);
      }
      setLabel('');
      setCreating(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center overflow-y-auto bg-black/50 backdrop-blur-[1px] p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="React with Task Sticker"
        className="mt-auto sm:my-auto w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl p-4 space-y-4 max-h-[calc(var(--vvh,100dvh)-1rem)] sm:max-h-[85dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              React with Task Sticker
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Set the task status or attach stickers beside this card
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section 1: Task Status Sticker */}
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
            Task Status
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {STATUS_STICKERS.map((s) => {
              const active = currentStatus === s.id;
              const styleClass = theme === 'light' ? s.lightBgClass : s.bgClass;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onSelectStatus(s.id);
                    onClose();
                  }}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-medium transition cursor-pointer ${
                    active
                      ? `${styleClass} ring-2 ring-emerald-400/70`
                      : 'border-[var(--border-subtle)] bg-[var(--bg-hover)]/60 text-[var(--text-primary)] hover:bg-[var(--bg-active)]'
                  }`}
                >
                  <StatusIcon status={s.id} className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 2: Expressive & Custom Stickers */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Stickers & Reactions (multi-select)
            </span>
            <button
              type="button"
              onClick={() => setCreating((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--fg-emerald)] hover:opacity-80 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Sticker
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {stickers.map((st) => {
              const active = activeReactionIds.includes(st.id);
              return (
                <div
                  key={st.id}
                  style={
                    active
                      ? {
                          borderColor: st.color || '#10b981',
                          backgroundColor: `${st.color || '#10b981'}24`,
                        }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1 rounded-full border text-xs font-medium transition ${
                    active
                      ? 'text-[var(--text-primary)] shadow-sm'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-hover)]/60 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleReaction(st.id)}
                    className="inline-flex items-center gap-1.5 pl-2.5 pr-2 py-1.5 cursor-pointer"
                  >
                    <span>{st.emoji}</span>
                    <span>{st.label}</span>
                  </button>
                  {!st.is_builtin && onDeleteSticker && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteSticker(st.id);
                      }}
                      title={`Delete ${st.label}`}
                      aria-label={`Delete ${st.label}`}
                      className="pr-2 pl-0.5 py-1.5 text-[var(--fg-rose)] hover:opacity-80 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {creating && (
            <form
              onSubmit={handleCreate}
              className="mt-3 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-hover)] space-y-2.5"
            >
              <div className="text-xs font-medium text-[var(--text-primary)]">
                Create Custom Sticker
              </div>
              <div className="flex flex-wrap gap-1">
                {STICKER_QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setEmoji(em)}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-sm cursor-pointer ${
                      emoji === em ? 'bg-emerald-500/25 ring-1 ring-emerald-400' : 'hover:bg-black/15'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={emoji}
                  onChange={(e) => setEmoji(e.target.value)}
                  maxLength={4}
                  aria-label="Sticker emoji"
                  className="w-12 text-center px-2 py-1.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-sm"
                />
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Label (e.g. Waiting Client)"
                  maxLength={24}
                  autoFocus
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
                />
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  aria-label="Sticker color"
                  className="w-8 h-8 rounded cursor-pointer bg-transparent"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="px-2.5 py-1 text-xs rounded-lg text-[var(--text-secondary)] hover:bg-black/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!label.trim() || saving}
                  className="px-3 py-1 text-xs font-medium rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Adding...' : 'Create & React'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
