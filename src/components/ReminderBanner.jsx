import { AlarmClock, Bell, Check, Clock, ExternalLink, X } from 'lucide-react';
import { formatDurationMs } from '../lib/constants.js';
import { getMessageRemindType } from '../lib/reminders.js';

export default function ReminderBanner({
  reminders = [],
  onOpenTask,
  onMarkDone,
  onSnooze,
  onDismiss,
}) {
  if (!reminders || reminders.length === 0) return null;
  const active = reminders[0];
  const extraCount = reminders.length - 1;
  const isAlarm = getMessageRemindType(active.id) === 'alarm';

  return (
    <div className="bg-amber-500/15 border-b border-amber-500/35 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-7 h-7 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 animate-bounce">
          {isAlarm ? <AlarmClock className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5 fill-current" />}
        </span>
        <div className="min-w-0">
          <div className="font-bold text-[var(--fg-amber)] flex items-center gap-2">
            <span>{isAlarm ? 'Task Alarm' : 'Task Reminder'}</span>
            {active.project_name && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] text-[10px] font-medium text-[var(--text-primary)]">
                {active.project_icon || '📁'} {active.project_name}
              </span>
            )}
            {extraCount > 0 && (
              <span className="text-[10px] text-[var(--fg-amber)] opacity-85">+{extraCount} more</span>
            )}
          </div>
          <div className="truncate text-[var(--text-primary)] max-w-md">
            {active.type === 'voice'
              ? `Voice note (${formatDurationMs(active.duration_ms)})${active.content ? ` — ${active.content}` : ''}`
              : active.content || active.attachment_name || 'Scheduled task'}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onOpenTask(active)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-active)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] font-medium cursor-pointer"
        >
          <ExternalLink className="w-3 h-3" /> Open
        </button>
        <button
          type="button"
          onClick={() => onMarkDone(active)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold cursor-pointer"
        >
          <Check className="w-3 h-3 stroke-[2.5]" /> Done
        </button>
        <button
          type="button"
          onClick={() => onSnooze(active, 15)}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] text-[var(--fg-amber)] font-medium cursor-pointer"
        >
          <Clock className="w-3 h-3" /> +15m
        </button>
        <button
          type="button"
          onClick={() => onSnooze(active, 60)}
          className="px-2 py-1 rounded-lg bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] text-[var(--fg-amber)] font-medium cursor-pointer"
        >
          +1h
        </button>
        <button
          type="button"
          onClick={() => onDismiss(active)}
          aria-label="Dismiss reminder"
          className="p-1 rounded-lg hover:bg-[var(--surface-hover)] text-[var(--text-secondary)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
