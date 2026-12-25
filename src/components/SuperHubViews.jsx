import { useMemo, useState } from 'react';
import { AlarmClock, Check, Flame, Plus, Trash2, Wallet } from 'lucide-react';
import {
  BOOKMARK_TAGS,
  EXPENSE_CATEGORIES,
  EXPENSE_CAT_MAP,
  classifyUrl,
  computeHabitStreak,
  computeNextHabitOccurrence,
  extractFirstUrl,
  formatMoney,
  getLastNDaysKeys,
  parseExpenseFromText,
  todayDateKey,
} from '../lib/superFeatures.js';
import LinkPreviewCard from './LinkPreviewCard.jsx';

export function WebLinksBoard({
  messages = [],
  projects = [],
  linkMeta = {},
  onUpdateLinkMeta,
  onOpenProject,
}) {
  const [filter, setFilter] = useState('all');
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const linkItems = useMemo(() => {
    const out = [];
    for (const m of messages) {
      if (!m.content || m.type === 'voice') continue;
      const url = extractFirstUrl(m.content);
      if (!url) continue;
      const info = classifyUrl(url);
      const proj = projectMap.get(m.project_id);
      out.push({
        msg: m,
        url,
        site: info.site,
        tag: linkMeta[m.id]?.tag,
        projectName: proj ? `${proj.icon || '📁'} ${proj.name}` : undefined,
      });
    }
    return out.sort((a, b) => String(b.msg.created_at).localeCompare(String(a.msg.created_at)));
  }, [messages, linkMeta, projectMap]);

  const filtered = useMemo(() => {
    if (filter === 'all') return linkItems;
    if (filter === 'shopping') {
      return linkItems.filter((x) => x.site === 'amazon' || x.site === 'flipkart' || x.site === 'shopping');
    }
    if (filter === 'youtube' || filter === 'instagram') {
      return linkItems.filter((x) => x.site === filter);
    }
    return linkItems.filter((x) => x.tag === filter);
  }, [linkItems, filter]);

  const chips = [
    { id: 'all', label: `All (${linkItems.length})` },
    { id: 'youtube', label: 'YouTube' },
    { id: 'instagram', label: 'Reels' },
    { id: 'shopping', label: 'Shopping' },
    ...BOOKMARK_TAGS.map((t) => ({ id: t.id, label: t.label })),
  ];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-sidebar)]">
      <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFilter(c.id)}
            className={`shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer transition ${
              filter === c.id
                ? 'bg-emerald-500/18 border-emerald-500/45 text-[var(--fg-emerald)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {filtered.length === 0 ? (
          <div className="text-center py-12 px-4">
            <div className="text-3xl mb-2">🔖</div>
            <p className="text-xs font-semibold text-[var(--text-primary)]">No saved links here yet</p>
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              Paste any YouTube, Instagram Reel, Amazon or Flipkart link in a folder to build your board.
            </p>
          </div>
        ) : (
          filtered.map((item) => (
            <LinkPreviewCard
              key={item.msg.id}
              url={item.url}
              meta={linkMeta[item.msg.id]}
              projectName={item.projectName}
              onChangeMeta={(next) => onUpdateLinkMeta?.(item.msg.id, next)}
              onOpenProject={() => onOpenProject?.(item.msg.project_id)}
            />
          ))
        )}
      </div>
    </div>
  );
}

const HABIT_ICONS = ['⏰', '💧', '🏋️', '💊', '📖', '🧘', '💸', '🎯'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function WebHabitsPanel({ habits = [], onSaveHabits }) {
  const [title, setTitle] = useState('');
  const [schedule, setSchedule] = useState('daily');
  const [time, setTime] = useState('09:00');
  const [icon, setIcon] = useState('⏰');
  const [adding, setAdding] = useState(false);
  const today = todayDateKey();
  const last7 = useMemo(() => getLastNDaysKeys(7), []);

  const doneToday = habits.filter((h) => h.doneDates.includes(today)).length;

  const handleToggleToday = (habit) => {
    const exists = habit.doneDates.includes(today);
    const doneDates = exists
      ? habit.doneDates.filter((d) => d !== today)
      : [...habit.doneDates, today].slice(-60);
    onSaveHabits?.(
      habits.map((h) =>
        h.id === habit.id ? { ...h, doneDates, streak: computeHabitStreak(doneDates) } : h
      )
    );
  };

  const handleCreate = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `h_${Date.now()}`;
    const newHabit = {
      id,
      title: title.trim(),
      icon,
      schedule,
      time: /^\d{2}:\d{2}$/.test(time) ? time : '09:00',
      dayOfWeek: 1,
      dayOfMonth: 1,
      remindType: 'alarm',
      enabled: true,
      doneDates: [],
      streak: 0,
      createdAt: new Date().toISOString(),
    };
    onSaveHabits?.([newHabit, ...habits]);
    setTitle('');
    setAdding(false);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-sidebar)] overflow-y-auto p-3 space-y-2.5">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/70 p-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-[var(--fg-emerald)]">
            <AlarmClock className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-[var(--text-primary)]">
              {doneToday}/{habits.length} done today
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">Recurring alarms &amp; streaks</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#003824] text-[11px] font-bold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>{adding ? 'Close' : 'Add'}</span>
        </button>
      </div>

      {adding && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-emerald-500/35 bg-[var(--bg-modal)] p-3 space-y-2"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Drink water, Gym, Rent, EMI"
            autoFocus
            className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500"
          />
          <div className="flex items-center gap-1 flex-wrap">
            {HABIT_ICONS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setIcon(em)}
                className={`w-7 h-7 rounded-lg text-sm cursor-pointer border ${
                  icon === em
                    ? 'border-emerald-500 bg-emerald-500/20'
                    : 'border-transparent hover:bg-[var(--bg-hover)]'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <select
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              className="flex-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
            >
              <option value="daily">Daily</option>
              <option value="weekdays">Mon–Fri</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-emerald-500 text-[#003824] text-xs font-bold cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {habits.length === 0 ? (
        <div className="text-center py-10 px-4">
          <div className="text-3xl mb-2">⏰</div>
          <p className="text-xs font-semibold text-[var(--text-primary)]">No recurring habits yet</p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1">
            Syncs to your phone as real lock-screen alarms automatically.
          </p>
        </div>
      ) : (
        habits.map((h) => {
          const done = h.doneDates.includes(today);
          const nextOcc = computeNextHabitOccurrence(h);
          return (
            <div
              key={h.id}
              className={`rounded-2xl border p-3 transition ${
                done
                  ? 'border-emerald-500/60 bg-emerald-500/8'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-bubble)]/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleToggleToday(h)}
                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                >
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
                      done
                        ? 'bg-emerald-500 border-emerald-500 text-[#003824]'
                        : 'bg-[var(--bg-hover)] border-[var(--border-subtle)] text-base'
                    }`}
                  >
                    {done ? <Check className="w-4 h-4 stroke-[3]" /> : h.icon}
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-semibold text-[var(--text-primary)] truncate ${
                        done ? 'line-through opacity-75' : ''
                      }`}
                    >
                      {h.title}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] truncate">
                      {h.schedule === 'daily'
                        ? 'Daily'
                        : h.schedule === 'weekdays'
                          ? 'Mon–Fri'
                          : h.schedule === 'weekly'
                            ? WEEKDAYS[h.dayOfWeek ?? 1]
                            : `Day ${h.dayOfMonth ?? 1}`}{' '}
                      · {h.time}
                      {nextOcc && h.enabled ? ` · Next ${nextOcc.toLocaleDateString(undefined, { weekday: 'short' })}` : ''}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  {h.streak > 0 && (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 text-[10px] font-bold">
                      <Flame className="w-3 h-3" />
                      {h.streak}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onSaveHabits?.(habits.filter((x) => x.id !== h.id))}
                    aria-label={`Delete ${h.title}`}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--fg-rose)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-1 mt-2 pt-2 border-t border-[var(--border-subtle)]/55">
                {last7.map((d) => {
                  const hit = h.doneDates.includes(d);
                  return (
                    <span
                      key={d}
                      title={d}
                      className={`w-4 h-4 rounded flex items-center justify-center ${
                        hit ? 'bg-emerald-500 text-[#003824]' : 'bg-[var(--bg-hover)]'
                      } ${d === today ? 'ring-1 ring-emerald-400' : ''}`}
                    >
                      {hit && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

export function WebExpensesPanel({
  expenses = [],
  messages = [],
  projects = [],
  onSaveExpenses,
}) {
  const [input, setInput] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);

  const combined = useMemo(() => {
    const fromChats = [];
    for (const m of messages) {
      if (!m.content || m.type === 'voice') continue;
      if (/https?:\/\//i.test(m.content)) continue;
      const parsed = parseExpenseFromText(m.content, m.created_at?.slice(0, 10) || todayDateKey());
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
    return [...expenses, ...fromChats].sort((a, b) =>
      String(b.createdAt).localeCompare(String(a.createdAt))
    );
  }, [expenses, messages, projectMap]);

  const today = todayDateKey();
  const monthKey = today.slice(0, 7);
  const monthTotal = useMemo(
    () => combined.filter((e) => e.date.startsWith(monthKey)).reduce((s, e) => s + e.amount, 0),
    [combined, monthKey]
  );
  const todayTotal = useMemo(
    () => combined.filter((e) => e.date === today).reduce((s, e) => s + e.amount, 0),
    [combined, today]
  );

  const filtered = useMemo(
    () => (catFilter === 'all' ? combined : combined.filter((e) => e.category === catFilter)),
    [combined, catFilter]
  );
  const preview = useMemo(() => parseExpenseFromText(input), [input]);

  const handleQuickAdd = (e) => {
    e.preventDefault();
    const parsed = parseExpenseFromText(input);
    if (!parsed) return;
    const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `e_${Date.now()}`;
    onSaveExpenses?.([{ id, ...parsed, createdAt: new Date().toISOString() }, ...expenses]);
    setInput('');
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--bg-sidebar)] overflow-y-auto p-3 space-y-2.5">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-bubble)]/70 p-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-[var(--fg-emerald)]">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[10px] text-[var(--text-muted)] font-semibold">This Month</div>
            <div className="text-lg font-bold text-[var(--text-primary)] tabular-nums leading-tight">
              {formatMoney(monthTotal, '₹')}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] text-[var(--text-muted)] font-semibold">Today</div>
          <div className="text-xs font-bold text-[var(--fg-emerald)] tabular-nums">
            {formatMoney(todayTotal, '₹')}
          </div>
        </div>
      </div>

      <form onSubmit={handleQuickAdd} className="flex items-center gap-1.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder='Quick add: "₹450 lunch", "1200 petrol"'
          className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--bg-input-field)] border border-[var(--border-subtle)] focus:border-emerald-500 text-xs text-[var(--text-primary)] outline-none"
        />
        <button
          type="submit"
          className="w-9 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#003824] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
        </button>
      </form>
      {preview && (
        <div className="text-[11px] font-semibold text-[var(--fg-emerald)] px-1 -mt-1">
          Detected: {EXPENSE_CAT_MAP[preview.category].emoji} {formatMoney(preview.amount, preview.currency)} · {preview.title}
        </div>
      )}

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => setCatFilter('all')}
          className={`shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer ${
            catFilter === 'all'
              ? 'bg-emerald-500/18 border-emerald-500/45 text-[var(--fg-emerald)]'
              : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
          }`}
        >
          All ({combined.length})
        </button>
        {EXPENSE_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCatFilter(c.id)}
            className={`shrink-0 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1 ${
              catFilter === c.id
                ? 'bg-[var(--bg-active)] border-[var(--border-subtle)] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            <span>{c.emoji}</span>
            <span>{c.label}</span>
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-10 px-4">
          <div className="text-3xl mb-2">💸</div>
          <p className="text-xs font-semibold text-[var(--text-primary)]">No expenses tracked yet</p>
          <p className="text-[11px] text-[var(--text-muted)] mt-1">
            Add one above or write amounts like &quot;₹250 coffee&quot; in any chat.
          </p>
        </div>
      ) : (
        filtered.map((item) => {
          const cat = EXPENSE_CAT_MAP[item.category] || EXPENSE_CAT_MAP.other;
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
                    {cat.label} · {item.date}
                    {item.projectName ? ` · from ${item.projectName}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums">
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
        })
      )}
    </div>
  );
}
