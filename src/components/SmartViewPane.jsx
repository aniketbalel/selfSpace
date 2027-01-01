import { ArrowLeft, Bell, Clock, Mic, Star } from 'lucide-react';
import ChatWallpaperLayer from './ChatWallpaperLayer.jsx';
import MessageCard from './MessageCard.jsx';

const VIEW_META = {
  pending: {
    title: 'All Pending & Due Tasks',
    subtitle: 'Active tasks across all your projects, sorted by due urgency',
    icon: Clock,
    colorClass: 'text-amber-400',
  },
  reminders: {
    title: 'Scheduled Reminders',
    subtitle: 'Tasks & voice notes with scheduled reminder alerts',
    icon: Bell,
    colorClass: 'text-sky-400',
  },
  starred: {
    title: 'Starred & High Priority',
    subtitle: 'Cards starred or tagged with Priority / Important stickers',
    icon: Star,
    colorClass: 'text-yellow-400',
  },
  voice: {
    title: 'Voice Notes Hub',
    subtitle: 'Listen to all recorded voice tasks across your projects',
    icon: Mic,
    colorClass: 'text-emerald-400',
  },
};

export default function SmartViewPane({
  view = 'pending',
  messages = [],
  projects = [],
  stickers = [],
  loading = false,
  theme = 'dark',
  wallpaperPrefs = null,
  onBackMobile,
  onJumpToProject,
  onUpdateMessage,
  onToggleReaction,
  onCreateSticker,
  onDeleteSticker,
  onMoveMessage,
  onDeleteMessage,
}) {
  const meta = VIEW_META[view] || VIEW_META.pending;
  const Icon = meta.icon;

  return (
    <section className="flex-1 h-full flex flex-col min-w-0 bg-[var(--bg-chat)]">
      <header className="px-3 sm:px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 bg-[var(--bg-header)] border-b border-[var(--border-subtle)] flex items-center gap-3">
        <button
          type="button"
          onClick={onBackMobile}
          aria-label="Back to projects"
          className="md:hidden p-2 -ml-1.5 rounded-lg hover:bg-[var(--surface-hover)] text-[var(--text-primary)] cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="w-10 h-10 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
          <Icon className={`w-5 h-5 ${meta.colorClass}`} />
        </div>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="font-bold text-sm sm:text-base text-[var(--text-primary)] truncate">
              {meta.title}
            </h2>
            <span className="px-2 py-0.5 rounded-md bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
              {messages.length}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] truncate">{meta.subtitle}</p>
        </div>
      </header>

      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--bg-chat)]">
        <ChatWallpaperLayer prefs={wallpaperPrefs} theme={theme} />
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4">
        <div className="max-w-5xl mx-auto w-full space-y-3">
        {loading && messages.length === 0 ? (
          <div className="py-16 text-center text-xs text-[var(--text-secondary)]">
            Loading across projects...
          </div>
        ) : messages.length === 0 ? (
          <div className="max-w-md mx-auto my-12 p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/95 text-center space-y-2.5 shadow-sm">
            <div className="w-11 h-11 rounded-2xl bg-[var(--bg-active)] border border-[var(--border-subtle)] flex items-center justify-center mx-auto">
              <Icon className={`w-5 h-5 ${meta.colorClass}`} />
            </div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              All clear in {meta.title}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Cards matching this view from any project will show up here automatically.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <MessageCard
              key={msg.id}
              message={msg}
              projects={projects}
              stickers={stickers}
              theme={theme}
              showProjectBadge
              onJumpToProject={onJumpToProject}
              onReply={() => onJumpToProject(msg.project_id, msg.id)}
              onUpdate={onUpdateMessage}
              onToggleReaction={onToggleReaction}
              onCreateSticker={onCreateSticker}
              onDeleteSticker={onDeleteSticker}
              onMove={onMoveMessage}
              onDelete={onDeleteMessage}
            />
          ))
        )}
        </div>
        </div>
      </div>
    </section>
  );
}
