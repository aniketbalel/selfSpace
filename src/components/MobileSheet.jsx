import { useEffect } from 'react';
import { Check, X } from 'lucide-react';

/**
 * ResponsiveModal:
 * - Mobile (< md): slide-up bottom sheet with drag handle, backdrop dismiss & safe-area bottom padding.
 * - Desktop (md+): crisp centered modal dialog.
 */
export function ResponsiveModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'md:max-w-md',
  maxHeightClass = 'max-h-[90dvh] md:max-h-[85vh]',
  footer,
  headerRight,
  headerIcon,
  children,
  bodyClassName = 'p-4',
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-[1px] p-0 md:p-4"
      onClick={() => onClose?.()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} ${maxHeightClass} flex flex-col rounded-t-3xl md:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl overflow-hidden`}
      >
        {/* Mobile drag handle */}
        <div className="md:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-[var(--border-subtle)]" />
        </div>

        {(title || headerIcon || headerRight) && (
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {headerIcon && <div className="shrink-0">{headerIcon}</div>}
              <div className="min-w-0">
                {title && (
                  <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {title}
                  </h3>
                )}
                {subtitle && (
                  <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {headerRight}
              <button
                type="button"
                onClick={() => onClose?.()}
                aria-label="Close"
                className="w-8 h-8 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className={`flex-1 min-h-0 overflow-y-auto ${bodyClassName}`}>
          {children}
        </div>

        {footer && (
          <div className="px-4 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] md:pb-3 border-t border-[var(--border-subtle)] bg-[var(--bg-modal)] shrink-0">
            {footer}
          </div>
        )}
        {!footer && (
          <div className="md:hidden pb-[max(0.5rem,env(safe-area-inset-bottom))] shrink-0" />
        )}
      </div>
    </div>
  );
}

/**
 * MobileActionSheet:
 * Matches Android ThemedActionSheet 1:1 with drag handle, header, icon boxes, subtitles & Cancel button.
 */
export function MobileActionSheet({
  open,
  title,
  subtitle,
  headerIcon,
  actions = [],
  onClose,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-[1px] p-0 md:p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose?.();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-sm max-h-[82dvh] flex flex-col rounded-t-3xl md:rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl px-3 pt-2.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] md:pb-3"
      >
        <div className="md:hidden flex justify-center mb-2 shrink-0">
          <div className="w-10 h-1 rounded-full bg-[var(--border-subtle)] opacity-80" />
        </div>

        {(title || subtitle || headerIcon) && (
          <div className="flex items-center gap-3 px-2 pb-3 mb-2 border-b border-[var(--border-subtle)] shrink-0">
            {headerIcon && <div className="shrink-0">{headerIcon}</div>}
            <div className="min-w-0 flex-1">
              {title && (
                <div className="text-[15px] font-bold text-[var(--text-primary)] truncate">
                  {title}
                </div>
              )}
              {subtitle && (
                <div className="text-[12px] text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                  {subtitle}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="overflow-y-auto space-y-1 pb-2">
          {actions.map((action, idx) => {
            const Icon = action.icon;
            const isSelected = Boolean(action.selected);
            const textColor = action.danger
              ? 'text-[var(--fg-rose)]'
              : action.accent || isSelected
                ? 'text-[var(--fg-emerald)]'
                : 'text-[var(--text-primary)]';
            const iconWrap = action.danger
              ? 'bg-rose-500/15 text-[var(--fg-rose)]'
              : action.accent || isSelected
                ? 'bg-emerald-500/15 text-[var(--fg-emerald)]'
                : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]';
            return (
              <button
                key={`${action.label}-${idx}`}
                type="button"
                disabled={action.disabled}
                onClick={() => {
                  onClose?.();
                  action.onPress?.();
                }}
                className={`w-full flex items-center gap-3 px-2.5 py-2.5 rounded-2xl hover:bg-[var(--bg-hover)] active:bg-[var(--bg-active)] transition text-left cursor-pointer disabled:opacity-45 ${
                  isSelected ? 'bg-emerald-500/12 ring-1 ring-emerald-500/35' : ''
                }`}
              >
                {Icon && (
                  <div
                    style={action.iconColor ? { color: action.iconColor } : undefined}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconWrap}`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className={`text-[14px] font-semibold truncate ${textColor}`}>
                    {action.label}
                  </div>
                  {action.subtitle && (
                    <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                      {action.subtitle}
                    </div>
                  )}
                </div>
                {isSelected && (
                  <Check className="w-4 h-4 text-[var(--fg-emerald)] shrink-0 stroke-[2.5]" />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onClose?.()}
          className="mt-1 w-full py-2.5 rounded-2xl bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-sm font-semibold text-[var(--text-secondary)] cursor-pointer shrink-0"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

/**
 * ThemedConfirmModal:
 * Replaces browser window.confirm() with a clean SelfSpace themed dialog matching Android.
 */
export function ThemedConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onCancel,
  onConfirm,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        onCancel?.();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 backdrop-blur-[1px] p-4"
      onClick={(e) => {
        e.stopPropagation();
        onCancel?.();
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xs rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-modal)] shadow-2xl p-5 space-y-3"
      >
        <h3 className="text-base font-bold text-[var(--text-primary)]">{title}</h3>
        {message && (
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{message}</p>
        )}
        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={() => onCancel?.()}
            className="flex-1 py-2.5 rounded-xl bg-[var(--bg-hover)] hover:bg-[var(--bg-active)] text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => onConfirm?.()}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
              danger
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
