import {
  Briefcase,
  CheckCircle2,
  FolderKanban,
  Laptop,
  Mic,
  ShieldCheck,
  Smartphone,
  Tablet,
  UserCheck,
} from 'lucide-react';

export default function WhatIsTaskChat({ variant = 'hero' }) {
  const isCompact = variant === 'welcome';

  return (
    <div
      className={`rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-modal)]/95 ${
        isCompact ? 'p-4 space-y-3' : 'p-5 sm:p-6 space-y-4 shadow-2xl flex flex-col justify-between'
      }`}
    >
      <div className="space-y-2">
        <div className="inline-flex items-center px-2 py-0.5 rounded bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          SelfSpace Overview
        </div>

        <h2
          className={`${
            isCompact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'
          } font-extrabold text-[var(--text-primary)] leading-snug tracking-tight`}
        >
          Manage every project at{' '}
          <span className="text-[var(--fg-emerald)]">WhatsApp speed</span> — without the chaos.
        </h2>

        <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed">
          Tired of dumping tasks into a personal WhatsApp group or waiting for heavy docs to load?{' '}
          <strong className="text-[var(--text-primary)]">SelfSpace</strong> turns every project into its
          own clean chat stream — capture voice notes, dictate hands-free, tag priorities, and
          never lose a follow-up again.
        </p>
      </div>

      {/* Key Customer Benefits */}
      <div className={`grid grid-cols-1 ${isCompact ? 'sm:grid-cols-3 gap-2' : 'gap-2.5'}`}>
        <div className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-[var(--bg-hover)]/55 border border-[var(--border-subtle)]">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-[var(--fg-emerald)] flex items-center justify-center shrink-0">
            <Mic className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--text-primary)]">
              Voice-First Capture
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">
              Record 1-tap voice notes or dictate in English, Hinglish &amp; Banglish on the move.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-[var(--bg-hover)]/55 border border-[var(--border-subtle)]">
          <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-[var(--fg-sky)] flex items-center justify-center shrink-0">
            <FolderKanban className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--text-primary)]">
              Zero-Clutter Projects
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">
              Separate Categories &amp; Projects with Done/Due tags, checklists, reminders &amp; stickers.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-[var(--bg-hover)]/55 border border-[var(--border-subtle)]">
          <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-[var(--fg-amber)] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--text-primary)]">
              100% Free &amp; Private
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">
              Runs offline locally (AES-256) or syncs free across devices with your own Supabase DB.
            </p>
          </div>
        </div>
      </div>

      {/* Where You Can Use It */}
      <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Where You Can Use SelfSpace
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
          <div className="p-2.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Briefcase className="w-3.5 h-3.5 text-[var(--fg-emerald)] shrink-0" />
              <span>Work &amp; Clients</span>
            </div>
            <p className="text-[var(--text-secondary)] mt-0.5">
              Client briefs, agency sprints &amp; quick meeting voice recaps.
            </p>
          </div>

          <div className="p-2.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <UserCheck className="w-3.5 h-3.5 text-[var(--fg-sky)] shrink-0" />
              <span>Personal &amp; Study</span>
            </div>
            <p className="text-[var(--text-secondary)] mt-0.5">
              Daily habits, travel plans, shopping lists &amp; voice reminders.
            </p>
          </div>

          <div className="p-2.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)]">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--fg-amber)] shrink-0" />
              <span>Solo Founders</span>
            </div>
            <p className="text-[var(--text-secondary)] mt-0.5">
              Capture ideas in 2 seconds before they slip — online or offline.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--text-primary)]">Ready on every screen:</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-hover)] border border-[var(--border-subtle)]">
            <Smartphone className="w-3 h-3 text-[var(--fg-emerald)]" /> Android &amp; iOS
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-hover)] border border-[var(--border-subtle)]">
            <Tablet className="w-3 h-3 text-[var(--fg-sky)]" /> Tablet
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--bg-hover)] border border-[var(--border-subtle)]">
            <Laptop className="w-3 h-3 text-[var(--fg-amber)]" /> Windows &amp; Mac Web/PWA
          </span>
        </div>
      </div>
    </div>
  );
}
