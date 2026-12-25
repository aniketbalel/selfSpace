// Pure-JS helpers for Rich Link Previews, Bookmark Tags & Personal Money Ledger (Expense / Income / Transfer).
// Zero Supabase Storage usage: thumbnails & titles are cached locally on-device only.

export const BOOKMARK_TAGS = [
  { id: 'to_buy', label: 'To Buy', color: '#f59e0b', bg: 'rgba(245,158,11,0.16)' },
  { id: 'to_watch', label: 'To Watch', color: '#38bdf8', bg: 'rgba(56,189,248,0.16)' },
  { id: 'bought', label: 'Bought', color: '#10b981', bg: 'rgba(16,185,129,0.16)' },
  { id: 'watched', label: 'Watched', color: '#a78bfa', bg: 'rgba(167,139,250,0.16)' },
];

export const BOOKMARK_TAG_MAP = Object.fromEntries(BOOKMARK_TAGS.map((t) => [t.id, t]));

export const EXPENSE_CATEGORIES = [
  { id: 'food', label: 'Food', emoji: '🍔', color: '#f59e0b', kind: 'expense' },
  { id: 'travel', label: 'Travel', emoji: '🚗', color: '#38bdf8', kind: 'expense' },
  { id: 'shopping', label: 'Shopping', emoji: '🛍️', color: '#ec4899', kind: 'expense' },
  { id: 'bills', label: 'Bills', emoji: '🧾', color: '#a78bfa', kind: 'expense' },
  { id: 'health', label: 'Health', emoji: '💊', color: '#10b981', kind: 'expense' },
  { id: 'other', label: 'Other', emoji: '💸', color: '#94a3b8', kind: 'expense' },
];

export const INCOME_CATEGORIES = [
  { id: 'salary', label: 'Salary', emoji: '💼', color: '#10b981', kind: 'income' },
  { id: 'freelance', label: 'Freelance', emoji: '💻', color: '#38bdf8', kind: 'income' },
  { id: 'business', label: 'Business', emoji: '📈', color: '#f59e0b', kind: 'income' },
  { id: 'cashback', label: 'Refund / Cashback', emoji: '🎁', color: '#ec4899', kind: 'income' },
  { id: 'income_other', label: 'Other Income', emoji: '💰', color: '#22c55e', kind: 'income' },
];

export const EXPENSE_CAT_MAP = Object.fromEntries(
  [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].map((c) => [c.id, c])
);

export const ACCOUNT_TYPES = [
  { id: 'bank', label: 'Bank', emoji: '🏦', color: '#38bdf8' },
  { id: 'cash', label: 'Cash', emoji: '💵', color: '#10b981' },
  { id: 'wallet', label: 'UPI / Wallet', emoji: '📱', color: '#a78bfa' },
  { id: 'card', label: 'Credit Card', emoji: '💳', color: '#f59e0b' },
];

export const DEFAULT_ACCOUNT_GROUPS = [
  { id: 'bank', name: 'Bank Accounts', icon: '🏦', color: '#38bdf8', isDefault: true },
  { id: 'card', name: 'Credit Cards', icon: '💳', color: '#f59e0b', isDefault: true },
  { id: 'cash', name: 'Cash & Wallets', icon: '💵', color: '#10b981', isDefault: true },
  { id: 'other', name: 'Other', icon: '📦', color: '#94a3b8', isDefault: true },
];

export const ACCOUNT_GROUP_COLORS = ['#38bdf8', '#10b981', '#f59e0b', '#a78bfa', '#ec4899', '#94a3b8'];

export function defaultGroupIdForAccountType(type) {
  if (type === 'bank') return 'bank';
  if (type === 'card') return 'card';
  if (type === 'cash' || type === 'wallet') return 'cash';
  return 'other';
}

export function normalizeAccountGroups(raw) {
  if (!Array.isArray(raw)) return [];
  const defaultIds = new Set(DEFAULT_ACCOUNT_GROUPS.map((g) => g.id));
  const seen = new Set();
  const out = [];
  for (const g of raw) {
    if (!g || typeof g !== 'object' || !g.id || !g.name) continue;
    const id = String(g.id).trim();
    if (!id || defaultIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name: String(g.name).trim().slice(0, 32),
      icon: typeof g.icon === 'string' && g.icon ? g.icon.slice(0, 8) : '🗂️',
      color: typeof g.color === 'string' && g.color ? g.color : '#38bdf8',
      isDefault: false,
    });
    if (out.length >= 30) break;
  }
  return out;
}

export function getAllAccountGroups(customGroups = []) {
  return [...DEFAULT_ACCOUNT_GROUPS, ...(Array.isArray(customGroups) ? customGroups : [])];
}

export function resolveAccountGroupId(account, customGroups = []) {
  const validIds = new Set(getAllAccountGroups(customGroups).map((g) => g.id));
  if (account?.groupId && validIds.has(account.groupId)) return account.groupId;
  return defaultGroupIdForAccountType(account?.type);
}

export function groupMoneyAccounts(accounts = [], customGroups = [], balances = {}) {
  const allGroups = getAllAccountGroups(customGroups);
  const buckets = new Map(allGroups.map((g) => [g.id, { group: g, accounts: [], totalBalance: 0 }]));
  for (const acc of Array.isArray(accounts) ? accounts : []) {
    const gid = resolveAccountGroupId(acc, customGroups);
    const bucket = buckets.get(gid) || buckets.get('other');
    if (bucket) {
      bucket.accounts.push(acc);
      bucket.totalBalance += Number(balances[acc.id] ?? acc.openingBalance ?? 0) || 0;
    }
  }
  return allGroups.map((g) => buckets.get(g.id)).filter(Boolean);
}

export const CURRENCIES = ['₹', '$', '€'];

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
    const name = domain.split('.')[0];
    return {
      url: rawUrl,
      domain,
      site: 'shopping',
      label: name.charAt(0).toUpperCase() + name.slice(1),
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

  setCachedLinkPreview(rawUrl, base);
  return base;
}

// ---- Link Metadata (tag + optional price note) ----
export function normalizeLinkMetaMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const validTags = new Set(BOOKMARK_TAGS.map((t) => t.id));
  const out = {};
  for (const [msgId, val] of Object.entries(raw).slice(-300)) {
    if (!msgId || !val || typeof val !== 'object') continue;
    const tag = typeof val.tag === 'string' && validTags.has(val.tag) ? val.tag : undefined;
    const price = typeof val.price === 'string' ? val.price.trim().slice(0, 24) : undefined;
    if (tag || price) {
      out[String(msgId)] = { ...(tag ? { tag } : {}), ...(price ? { price } : {}) };
    }
  }
  return out;
}

export function todayDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ---- Money Accounts, Custom Categories & Expense/Income/Transfer Ledger ----
export function normalizeMoneyAccounts(raw) {
  if (!Array.isArray(raw)) return [];
  const validTypes = new Set(['bank', 'cash', 'wallet', 'card']);
  return raw
    .filter((a) => a && typeof a === 'object' && a.id && a.name)
    .slice(-50)
    .map((a) => ({
      id: String(a.id),
      name: String(a.name).trim().slice(0, 40),
      icon: typeof a.icon === 'string' && a.icon ? a.icon.slice(0, 8) : '🏦',
      color: typeof a.color === 'string' && a.color ? a.color : '#38bdf8',
      type: validTypes.has(a.type) ? a.type : 'bank',
      ...(typeof a.groupId === 'string' && a.groupId.trim() ? { groupId: a.groupId.trim() } : {}),
      openingBalance: Number.isFinite(Number(a.openingBalance))
        ? Math.round(Number(a.openingBalance) * 100) / 100
        : 0,
    }));
}

export function normalizeCustomMoneyCategories(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c) => c && typeof c === 'object' && c.id && c.label)
    .slice(-60)
    .map((c) => ({
      id: String(c.id),
      label: String(c.label).trim().slice(0, 28),
      emoji: typeof c.emoji === 'string' && c.emoji ? c.emoji.slice(0, 8) : '🏷️',
      color: typeof c.color === 'string' && c.color ? c.color : '#10b981',
      kind: c.kind === 'income' ? 'income' : 'expense',
    }));
}

export function getAllMoneyCategories(customCats = [], kind = 'expense') {
  const defaults = kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const custom = (Array.isArray(customCats) ? customCats : []).filter((c) => c.kind === kind);
  return [...defaults, ...custom];
}

export function getMoneyCategoryMeta(catId, customCats = []) {
  const all = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES, ...(Array.isArray(customCats) ? customCats : [])];
  return all.find((c) => c.id === catId) || EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
}

export function computeAccountBalances(accounts = [], entries = []) {
  const map = {};
  for (const a of accounts) {
    map[a.id] = Number(a.openingBalance) || 0;
  }
  for (const e of entries) {
    const amt = Number(e.amount) || 0;
    if (amt <= 0) continue;
    const type = e.type || 'expense';
    if (type === 'income') {
      if (e.accountId && map[e.accountId] !== undefined) map[e.accountId] += amt;
    } else if (type === 'transfer') {
      if (e.accountId && map[e.accountId] !== undefined) map[e.accountId] -= amt;
      if (e.toAccountId && map[e.toAccountId] !== undefined) map[e.toAccountId] += amt;
    } else {
      if (e.accountId && map[e.accountId] !== undefined) map[e.accountId] -= amt;
    }
  }
  return map;
}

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

export function parseExpenseFromText(text, fallbackDate = null, defaultCurrency = '₹') {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  const match = trimmed.match(EXPENSE_AMOUNT_RE);
  if (!match) return null;
  const rawNum = (match[2] || match[3] || '').replace(/,/g, '');
  const amount = Number(rawNum);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) return null;
  const rawSym = (match[1] || '').toLowerCase();
  let currency = defaultCurrency === '$' || defaultCurrency === '€' ? defaultCurrency : '₹';
  if (rawSym === '$' || rawSym === 'usd') currency = '$';
  else if (rawSym === '€' || rawSym === 'eur') currency = '€';
  else if (rawSym === '₹' || rawSym.startsWith('rs') || rawSym === 'inr') currency = '₹';
  const cleanedTitle = trimmed
    .replace(match[0], '')
    .replace(/^[-–—:,\s]+|[-–—:,\s]+$/g, '')
    .trim();
  return {
    type: 'expense',
    title: cleanedTitle || 'Expense',
    amount: Math.round(amount * 100) / 100,
    currency,
    category: guessExpenseCategory(trimmed),
    date: fallbackDate || todayDateKey(),
  };
}

export function normalizeMoneySubcategories(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [catId, list] of Object.entries(raw)) {
    const cleanCat = String(catId || '').trim();
    if (!cleanCat || !Array.isArray(list)) continue;
    const seen = new Set();
    const cleaned = [];
    for (const item of list) {
      if (typeof item !== 'string') continue;
      const val = item.trim().slice(0, 28);
      if (!val || seen.has(val.toLowerCase())) continue;
      seen.add(val.toLowerCase());
      cleaned.push(val);
      if (cleaned.length >= 40) break;
    }
    if (cleaned.length > 0) out[cleanCat] = cleaned;
  }
  return out;
}

export function nowTimeKey(d = new Date()) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDisplayTime12h(hhmm, fallbackIso = null) {
  let h = null;
  let m = null;
  if (typeof hhmm === 'string') {
    const match = hhmm.match(/^(\d{1,2}):(\d{2})$/);
    if (match) {
      h = Number(match[1]);
      m = Number(match[2]);
    }
  }
  if (h === null && fallbackIso) {
    const dt = new Date(fallbackIso);
    if (!Number.isNaN(dt.getTime())) {
      h = dt.getHours();
      m = dt.getMinutes();
    }
  }
  if (h === null || m === null || h < 0 || h > 23 || m < 0 || m > 59) return '';
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function normalizeExpenses(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e) => e && typeof e === 'object' && e.id && Number(e.amount) > 0)
    .slice(-500)
    .map((e) => ({
      id: String(e.id),
      type: e.type === 'income' || e.type === 'transfer' ? e.type : 'expense',
      title: String(e.title || (e.type === 'income' ? 'Income' : e.type === 'transfer' ? 'Transfer' : 'Expense')).trim().slice(0, 80),
      amount: Math.round(Number(e.amount) * 100) / 100,
      currency: e.currency === '$' || e.currency === '€' ? e.currency : '₹',
      category: typeof e.category === 'string' && e.category ? e.category : e.type === 'income' ? 'income_other' : 'other',
      ...(typeof e.subcategory === 'string' && e.subcategory.trim()
        ? { subcategory: e.subcategory.trim().slice(0, 28) }
        : {}),
      ...(e.accountId ? { accountId: String(e.accountId) } : {}),
      ...(e.toAccountId ? { toAccountId: String(e.toAccountId) } : {}),
      date: typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : todayDateKey(),
      ...(typeof e.time === 'string' && /^\d{2}:\d{2}$/.test(e.time) ? { time: e.time } : {}),
      createdAt: typeof e.createdAt === 'string' ? e.createdAt : new Date().toISOString(),
    }));
}

export function formatMoney(amount, currency = '₹') {
  const n = Number(amount) || 0;
  const abs = Math.abs(n);
  const formatted =
    abs % 1 === 0
      ? abs.toLocaleString('en-IN')
      : abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? '-' : ''}${currency}${formatted}`;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function shiftMonthKey(monthKey, delta = 0) {
  const m = String(monthKey || todayDateKey().slice(0, 7)).match(/^(\d{4})-(\d{2})$/);
  const baseYear = m ? Number(m[1]) : new Date().getFullYear();
  const baseMonth = m ? Number(m[2]) - 1 : new Date().getMonth();
  const d = new Date(baseYear, baseMonth + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey) {
  const m = String(monthKey || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return monthKey;
  const idx = Number(m[2]) - 1;
  return `${FULL_MONTH_NAMES[idx] || m[2]} ${m[1]}`;
}

export function formatDateGroupLabel(dateKey, todayKey = todayDateKey()) {
  const m = String(dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(dateKey || '');
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const short = `${d} ${MONTH_NAMES[mo] || m[2]}`;
  if (dateKey === todayKey) return `Today · ${short}`;
  const tMatch = todayKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (tMatch) {
    const td = new Date(Number(tMatch[1]), Number(tMatch[2]) - 1, Number(tMatch[3]));
    td.setDate(td.getDate() - 1);
    const yestKey = `${td.getFullYear()}-${String(td.getMonth() + 1).padStart(2, '0')}-${String(td.getDate()).padStart(2, '0')}`;
    if (dateKey === yestKey) return `Yesterday · ${short}`;
    if (y === Number(tMatch[1])) return short;
  }
  return `${short} ${y}`;
}

// Pure safe arithmetic expression evaluator (zero eval/Function). Supports +, -, ×, ÷, %, decimals.
export function evaluateCalcExpression(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let expr = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\s+/g, '')
    .replace(/,/g, '');
  if (!expr) return null;
  // Strip trailing dangling operator for live preview
  expr = expr.replace(/[+\-*/]+$/, '');
  if (!expr) return null;
  if (!/^[0-9.+\-*/%]+$/.test(expr)) return null;

  // Tokenize into numbers and operators
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (
      (ch === '-' && (tokens.length === 0 || typeof tokens[tokens.length - 1] === 'string')) ||
      /[0-9.]/.test(ch)
    ) {
      let numStr = ch;
      i += 1;
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i];
        i += 1;
      }
      if ((numStr.match(/\./g) || []).length > 1) return null;
      const num = Number(numStr);
      if (!Number.isFinite(num)) return null;
      // Handle trailing % on number
      if (i < expr.length && expr[i] === '%') {
        i += 1;
        tokens.push({ val: num, pct: true });
      } else {
        tokens.push({ val: num, pct: false });
      }
    } else if ('+-*/'.includes(ch)) {
      tokens.push(ch);
      i += 1;
    } else {
      return null;
    }
  }

  if (tokens.length === 0 || typeof tokens[tokens.length - 1] === 'string') return null;

  // Resolve standalone % tokens relative to preceding value for + / -, else divide by 100
  const resolved = [];
  for (let t = 0; t < tokens.length; t += 1) {
    const tok = tokens[t];
    if (typeof tok === 'string') {
      resolved.push(tok);
    } else if (tok.pct) {
      const prevOp = resolved.length >= 2 ? resolved[resolved.length - 1] : null;
      const prevVal = resolved.length >= 2 ? resolved[resolved.length - 2] : null;
      if ((prevOp === '+' || prevOp === '-') && typeof prevVal === 'number') {
        resolved.push((prevVal * tok.val) / 100);
      } else {
        resolved.push(tok.val / 100);
      }
    } else {
      resolved.push(tok.val);
    }
  }

  // Pass 1: * and /
  const pass1 = [resolved[0]];
  for (let t = 1; t < resolved.length; t += 2) {
    const op = resolved[t];
    const rhs = resolved[t + 1];
    if (typeof rhs !== 'number') return null;
    if (op === '*') {
      pass1[pass1.length - 1] *= rhs;
    } else if (op === '/') {
      if (rhs === 0) return null;
      pass1[pass1.length - 1] /= rhs;
    } else {
      pass1.push(op, rhs);
    }
  }

  // Pass 2: + and -
  let acc = pass1[0];
  for (let t = 1; t < pass1.length; t += 2) {
    const op = pass1[t];
    const rhs = pass1[t + 1];
    if (op === '+') acc += rhs;
    else if (op === '-') acc -= rhs;
  }

  if (!Number.isFinite(acc)) return null;
  return Math.round(acc * 100) / 100;
}
