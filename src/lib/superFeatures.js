// Pure-JS helpers for Rich Link Previews, Bookmark Tags, Recurring Habits & Quick Expenses.
// Zero Supabase Storage usage: thumbnails & titles are cached locally on-device only.

export const BOOKMARK_TAGS = [
  { id: 'to_buy', label: 'To Buy', color: '#f59e0b', bg: 'rgba(245,158,11,0.16)' },
  { id: 'to_watch', label: 'To Watch', color: '#38bdf8', bg: 'rgba(56,189,248,0.16)' },
  { id: 'bought', label: 'Bought', color: '#10b981', bg: 'rgba(16,185,129,0.16)' },
  { id: 'watched', label: 'Watched', color: '#a78bfa', bg: 'rgba(167,139,250,0.16)' },
];

export const BOOKMARK_TAG_MAP = Object.fromEntries(BOOKMARK_TAGS.map((t) => [t.id, t]));

export const EXPENSE_CATEGORIES = [
  { id: 'food', label: 'Food', emoji: '🍔', color: '#f59e0b' },
  { id: 'travel', label: 'Travel', emoji: '🚗', color: '#38bdf8' },
  { id: 'shopping', label: 'Shopping', emoji: '🛍️', color: '#ec4899' },
  { id: 'bills', label: 'Bills', emoji: '🧾', color: '#a78bfa' },
  { id: 'health', label: 'Health', emoji: '💊', color: '#10b981' },
  { id: 'other', label: 'Other', emoji: '💸', color: '#94a3b8' },
];

export const EXPENSE_CAT_MAP = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.id, c]));

const URL_RE = /https?:\/\/[^\s<>"')]+/gi;
const LINK_PREVIEW_CACHE_KEY = 'taskchat_link_preview_cache_v1';
const LINK_PREVIEW_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export function extractFirstUrl(text) {
  if (!text || typeof text !== 'string') return null;
  const match = text.match(URL_RE);
  if (!match || !match[0]) return null;
  return match[0].replace(/[.,;:!?)]+$/, '');
}

export function extractAllUrls(text) {
  if (!text || typeof text !== 'string') return [];
  const matches = text.match(URL_RE) || [];
  return Array.from(new Set(matches.map((u) => u.replace(/[.,;:!?)]+$/, ''))));
}

export function extractYouTubeId(rawUrl) {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,15}$/.test(id) ? id : null;
    }
    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,15}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
        return /^[a-zA-Z0-9_-]{6,15}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function classifyUrl(rawUrl) {
  if (!rawUrl) {
    return {
      url: '',
      domain: '',
      site: 'web',
      label: 'Link',
      badgeColor: '#64748b',
      thumbnailUrl: null,
      defaultTag: null,
    };
  }
  let domain = '';
  let pathname = '';
  try {
    const u = new URL(rawUrl);
    domain = u.hostname.replace(/^www\./, '').replace(/^m\./, '').toLowerCase();
    pathname = u.pathname.toLowerCase();
  } catch {
    return {
      url: rawUrl,
      domain: '',
      site: 'web',
      label: 'Link',
      badgeColor: '#64748b',
      thumbnailUrl: null,
      defaultTag: null,
    };
  }

  const ytId = extractYouTubeId(rawUrl);
  if (ytId || domain.includes('youtube.com') || domain === 'youtu.be') {
    const isShort = pathname.includes('/shorts/');
    return {
      url: rawUrl,
      domain: 'youtube.com',
      site: 'youtube',
      label: isShort ? 'YT Shorts' : 'YouTube',
      badgeColor: '#ef4444',
      thumbnailUrl: ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : null,
      defaultTag: 'to_watch',
    };
  }

  if (domain.includes('instagram.com') || domain.includes('instagr.am')) {
    const isReel = pathname.includes('/reel/') || pathname.includes('/reels/');
    return {
      url: rawUrl,
      domain: 'instagram.com',
      site: 'instagram',
      label: isReel ? 'IG Reel' : 'Instagram',
      badgeColor: '#e1306c',
      thumbnailUrl: null,
      defaultTag: 'to_watch',
    };
  }

  if (domain.includes('amazon.') || domain === 'amzn.in' || domain === 'amzn.to' || domain === 'a.co') {
    return {
      url: rawUrl,
      domain,
      site: 'amazon',
      label: 'Amazon',
      badgeColor: '#f59e0b',
      thumbnailUrl: null,
      defaultTag: 'to_buy',
    };
  }

  if (domain.includes('flipkart.com') || domain === 'dl.flipkart.com' || domain === 'fkrt.it') {
    return {
      url: rawUrl,
      domain: 'flipkart.com',
      site: 'flipkart',
      label: 'Flipkart',
      badgeColor: '#3b82f6',
      thumbnailUrl: null,
      defaultTag: 'to_buy',
    };
  }

  if (domain.includes('meesho.com') || domain.includes('myntra.com') || domain.includes('ajio.com')) {
    return {
      url: rawUrl,
      domain,
      site: 'shopping',
      label: domain.split('.')[0].charAt(0).toUpperCase() + domain.split('.')[0].slice(1),
      badgeColor: '#ec4899',
      thumbnailUrl: null,
      defaultTag: 'to_buy',
    };
  }

  return {
    url: rawUrl,
    domain,
    site: 'web',
    label: domain.split('.')[0]?.slice(0, 14) || 'Web',
    badgeColor: '#10b981',
    thumbnailUrl: null,
    defaultTag: null,
  };
}

let webPreviewCache = null;

function readWebPreviewCache() {
  if (webPreviewCache) return webPreviewCache;
  try {
    const raw = localStorage.getItem(LINK_PREVIEW_CACHE_KEY);
    webPreviewCache = raw ? JSON.parse(raw) : {};
  } catch {
    webPreviewCache = {};
  }
  return webPreviewCache;
}

function writeWebPreviewCache(map) {
  webPreviewCache = map;
  try {
    const keys = Object.keys(map);
    if (keys.length > 250) {
      const trimmed = {};
      for (const k of keys.slice(-200)) trimmed[k] = map[k];
      webPreviewCache = trimmed;
    }
    localStorage.setItem(LINK_PREVIEW_CACHE_KEY, JSON.stringify(webPreviewCache));
  } catch {
    // ignore quota errors
  }
}

export function getCachedLinkPreview(rawUrl) {
  if (!rawUrl) return null;
  const cache = readWebPreviewCache();
  const hit = cache[rawUrl];
  if (!hit) return null;
  if (hit.ts && Date.now() - hit.ts > LINK_PREVIEW_TTL_MS) return null;
  return hit;
}

export function setCachedLinkPreview(rawUrl, data) {
  if (!rawUrl || !data) return;
  const cache = readWebPreviewCache();
  cache[rawUrl] = { ...data, ts: Date.now() };
  writeWebPreviewCache(cache);
}

export async function fetchLinkPreview(rawUrl) {
  if (!rawUrl) return null;
  const cached = getCachedLinkPreview(rawUrl);
  if (cached) return cached;
  const info = classifyUrl(rawUrl);
  const base = {
    url: rawUrl,
    site: info.site,
    label: info.label,
    domain: info.domain,
    badgeColor: info.badgeColor,
    title: '',
    thumbnailUrl: info.thumbnailUrl || null,
    author: '',
  };

  if (typeof fetch !== 'function') return base;

  // Lightweight zero-key oEmbed fetch for YouTube / supported sites (never blocks or stores in Supabase)
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
    const endpoint = `https://noembed.com/embed?url=${encodeURIComponent(rawUrl)}`;
    const res = await fetch(endpoint, { signal: controller?.signal });
    if (timer) clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      if (json && !json.error) {
        const merged = {
          ...base,
          title: typeof json.title === 'string' ? json.title.trim() : base.title,
          thumbnailUrl:
            typeof json.thumbnail_url === 'string' && json.thumbnail_url.startsWith('https://')
              ? json.thumbnail_url
              : base.thumbnailUrl,
          author: typeof json.author_name === 'string' ? json.author_name.trim() : '',
        };
        setCachedLinkPreview(rawUrl, merged);
        return merged;
      }
    }
  } catch {
    // offline or CORS/blocked — fall back gracefully to local classification
  }

  // Still return base classification (with instant YouTube thumbnail if applicable)
  setCachedLinkPreview(rawUrl, base);
  return base;
}

// ---- Link Metadata (tag + optional price note) ----
export function normalizeLinkMetaMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const validTags = new Set(BOOKMARK_TAGS.map((t) => t.id));
  const out = {};
  const entries = Object.entries(raw).slice(-300);
  for (const [msgId, val] of entries) {
    if (!msgId || !val || typeof val !== 'object') continue;
    const tag = typeof val.tag === 'string' && validTags.has(val.tag) ? val.tag : undefined;
    const price = typeof val.price === 'string' ? val.price.trim().slice(0, 24) : undefined;
    if (tag || price) {
      out[String(msgId)] = { ...(tag ? { tag } : {}), ...(price ? { price } : {}) };
    }
  }
  return out;
}

// ---- Recurring Alarms & Habits ----
export function todayDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getLastNDaysKeys(n = 7, refDate = new Date()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(refDate);
    d.setDate(d.getDate() - i);
    out.push(todayDateKey(d));
  }
  return out;
}

export function computeHabitStreak(doneDates = [], refDate = new Date()) {
  if (!Array.isArray(doneDates) || doneDates.length === 0) return 0;
  const set = new Set(doneDates);
  const d = new Date(refDate);
  // Allow streak to continue if today isn't checked yet but yesterday was
  if (!set.has(todayDateKey(d))) {
    d.setDate(d.getDate() - 1);
    if (!set.has(todayDateKey(d))) return 0;
  }
  let streak = 0;
  while (set.has(todayDateKey(d))) {
    streak += 1;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

export function computeNextHabitOccurrence(habit, now = new Date()) {
  if (!habit || !habit.enabled) return null;
  const [hhStr = '09', mmStr = '00'] = String(habit.time || '09:00').split(':');
  const hh = Math.max(0, Math.min(23, Number(hhStr) || 0));
  const mm = Math.max(0, Math.min(59, Number(mmStr) || 0));
  const schedule = habit.schedule || 'daily';

  const candidate = new Date(now);
  candidate.setSeconds(0, 0);
  candidate.setHours(hh, mm, 0, 0);
  if (candidate.getTime() <= now.getTime() + 5000) {
    candidate.setDate(candidate.getDate() + 1);
  }

  for (let guard = 0; guard < 370; guard++) {
    const dow = candidate.getDay(); // 0=Sun..6=Sat
    if (schedule === 'daily') return candidate;
    if (schedule === 'weekdays' && dow >= 1 && dow <= 5) return candidate;
    if (schedule === 'weekly') {
      const targetDow = Number.isFinite(Number(habit.dayOfWeek)) ? Number(habit.dayOfWeek) : 1;
      if (dow === targetDow) return candidate;
    }
    if (schedule === 'monthly') {
      const targetDom = Math.max(1, Math.min(28, Number(habit.dayOfMonth) || 1));
      if (candidate.getDate() === targetDom) return candidate;
    }
    candidate.setDate(candidate.getDate() + 1);
  }
  return candidate;
}

export function normalizeHabits(raw) {
  if (!Array.isArray(raw)) return [];
  const validSchedules = new Set(['daily', 'weekdays', 'weekly', 'monthly']);
  const validRemindTypes = new Set(['in_app', 'notification', 'alarm']);
  return raw
    .filter((h) => h && typeof h === 'object' && h.id && h.title)
    .slice(-100)
    .map((h) => {
      const doneDates = Array.isArray(h.doneDates)
        ? Array.from(new Set(h.doneDates.filter((x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)))).slice(-60)
        : [];
      return {
        id: String(h.id),
        title: String(h.title).trim().slice(0, 80),
        icon: typeof h.icon === 'string' && h.icon ? h.icon.slice(0, 8) : '⏰',
        schedule: validSchedules.has(h.schedule) ? h.schedule : 'daily',
        time: /^\d{2}:\d{2}$/.test(String(h.time || '')) ? String(h.time) : '09:00',
        dayOfWeek: Number.isFinite(Number(h.dayOfWeek)) ? Number(h.dayOfWeek) : 1,
        dayOfMonth: Math.max(1, Math.min(28, Number(h.dayOfMonth) || 1)),
        remindType: validRemindTypes.has(h.remindType) ? h.remindType : 'alarm',
        enabled: h.enabled !== false,
        doneDates,
        streak: computeHabitStreak(doneDates),
        createdAt: typeof h.createdAt === 'string' ? h.createdAt : new Date().toISOString(),
      };
    });
}

// ---- Quick Expense Parser & Normalizer ----
const EXPENSE_AMOUNT_RE =
  /(?:(₹|rs\.?|inr|\$|usd|€|eur)\s*([\d,]+(?:\.\d{1,2})?))|(?:([\d,]+(?:\.\d{1,2})?)\s*(?:\/-|rs\b|inr\b|₹|bucks\b))/i;

export function guessExpenseCategory(text = '') {
  const s = text.toLowerCase();
  if (/food|lunch|dinner|breakfast|tea|chai|coffee|pizza|burger|swiggy|zomato|snack|meal|grocer|milk|fruit/.test(s)) {
    return 'food';
  }
  if (/uber|ola|rapido|auto|bus|train|metro|flight|petrol|diesel|fuel|cab|ticket|parking|toll/.test(s)) {
    return 'travel';
  }
  if (/amazon|flipkart|myntra|meesho|shop|shoe|shirt|cloth|phone|watch|gadget|bag|gift|buy|bought/.test(s)) {
    return 'shopping';
  }
  if (/bill|rent|emi|wifi|broadband|electric|power|water|recharge|mobile|subscription|netflix|spotify|gas/.test(s)) {
    return 'bills';
  }
  if (/med|doctor|clinic|pharmacy|hospital|gym|protein|vitamin|health|test/.test(s)) {
    return 'health';
  }
  return 'other';
}

export function parseExpenseFromText(text, fallbackDate = null) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  const match = trimmed.match(EXPENSE_AMOUNT_RE);
  if (!match) return null;
  const rawNum = (match[2] || match[3] || '').replace(/,/g, '');
  const amount = Number(rawNum);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) return null;
  const rawSym = (match[1] || '').toLowerCase();
  let currency = '₹';
  if (rawSym === '$' || rawSym === 'usd') currency = '$';
  else if (rawSym === '€' || rawSym === 'eur') currency = '€';
  const cleanedTitle = trimmed
    .replace(match[0], '')
    .replace(/^[-–—:,\s]+|[-–—:,\s]+$/g, '')
    .trim();
  return {
    title: cleanedTitle || 'Expense',
    amount: Math.round(amount * 100) / 100,
    currency,
    category: guessExpenseCategory(trimmed),
    date: fallbackDate || todayDateKey(),
  };
}

export function normalizeExpenses(raw) {
  if (!Array.isArray(raw)) return [];
  const validCats = new Set(EXPENSE_CATEGORIES.map((c) => c.id));
  return raw
    .filter((e) => e && typeof e === 'object' && e.id && Number(e.amount) > 0)
    .slice(-400)
    .map((e) => ({
      id: String(e.id),
      title: String(e.title || 'Expense').trim().slice(0, 80),
      amount: Math.round(Number(e.amount) * 100) / 100,
      currency: e.currency === '$' || e.currency === '€' ? e.currency : '₹',
      category: validCats.has(e.category) ? e.category : 'other',
      date: typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : todayDateKey(),
      createdAt: typeof e.createdAt === 'string' ? e.createdAt : new Date().toISOString(),
    }));
}

export function formatMoney(amount, currency = '₹') {
  const n = Number(amount) || 0;
  const formatted = n % 1 === 0 ? n.toLocaleString('en-IN') : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currency}${formatted}`;
}
