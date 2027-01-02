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
  { id: 'emi', label: 'EMI', emoji: '📅', color: '#f43f5e', kind: 'expense' },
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
  { id: 'bank', label: 'Bank Account', emoji: '🏦', color: '#38bdf8' },
  { id: 'wallet', label: 'UPI / Wallet', emoji: '📱', color: '#a78bfa' },
  { id: 'debit_card', label: 'Debit Card', emoji: '🏧', color: '#06b6d4' },
  { id: 'card', label: 'Credit Card', emoji: '💳', color: '#f59e0b' },
  { id: 'cash', label: 'Cash', emoji: '💵', color: '#10b981' },
  { id: 'emi', label: 'EMI / Loan', emoji: '📅', color: '#f43f5e' },
  { id: 'investment', label: 'Investment', emoji: '📈', color: '#22c55e' },
  { id: 'other', label: 'Other', emoji: '📦', color: '#94a3b8' },
];

export const DEFAULT_ACCOUNT_GROUPS = [
  { id: 'bank', name: 'Bank Accounts', icon: '🏦', color: '#38bdf8', isDefault: true },
  { id: 'card', name: 'Credit Cards', icon: '💳', color: '#f59e0b', isDefault: true },
  { id: 'cash', name: 'Cash & UPI', icon: '💵', color: '#10b981', isDefault: true },
  { id: 'investment', name: 'Investments', icon: '📈', color: '#22c55e', isDefault: true },
  { id: 'emi', name: 'Loans & EMIs', icon: '📅', color: '#f43f5e', isDefault: true },
  { id: 'other', name: 'Other', icon: '📦', color: '#94a3b8', isDefault: true },
];

export function accountTypeForGroupId(groupId) {
  if (groupId === 'bank') return 'bank';
  if (groupId === 'card') return 'card';
  if (groupId === 'cash') return 'cash';
  if (groupId === 'investment') return 'investment';
  if (groupId === 'emi') return 'emi';
  return 'other';
}

export const ACCOUNT_GROUP_COLORS = ['#38bdf8', '#10b981', '#f59e0b', '#a78bfa', '#ec4899', '#f43f5e', '#22c55e', '#94a3b8'];

export function defaultGroupIdForAccountType(type) {
  if (type === 'bank' || type === 'debit_card') return 'bank';
  if (type === 'card') return 'card';
  if (type === 'cash' || type === 'wallet') return 'cash';
  if (type === 'emi') return 'emi';
  if (type === 'investment') return 'investment';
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

export function daysInMonth(year, month1to12) {
  return new Date(Date.UTC(Number(year), Number(month1to12), 0)).getUTCDate();
}

export function clampDayToMonth(year, month1to12, targetDay) {
  const maxDay = daysInMonth(year, month1to12);
  const d = Math.round(Number(targetDay) || 1);
  return Math.max(1, Math.min(maxDay, d));
}

export function buildClampedDateKey(year, month1to12, targetDay) {
  const clamped = clampDayToMonth(year, month1to12, targetDay);
  return `${year}-${String(month1to12).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
}

function addMonthsYM(year, month1to12, delta) {
  const idx = year * 12 + (month1to12 - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

function parseYMKey(ym) {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})/);
  if (!m) {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  }
  return { year: Number(m[1]), month: Number(m[2]) };
}

// ---- Money Accounts, Custom Categories, Tags, EMI & Expense/Income/Transfer Ledger ----
export function normalizeMoneyAccounts(raw) {
  if (!Array.isArray(raw)) return [];
  const validTypes = new Set(['bank', 'cash', 'wallet', 'debit_card', 'card', 'emi', 'investment', 'other']);
  return raw
    .filter((a) => a && typeof a === 'object' && a.id && a.name)
    .slice(-50)
    .map((a) => {
      const type = validTypes.has(a.type) ? a.type : 'bank';
      const creditLimitNum = Number(a.creditLimit);
      let cardBilling = undefined;
      if (type === 'card' && a.cardBilling && typeof a.cardBilling === 'object') {
        const rawStmt = Number(a.cardBilling.statementDay);
        const rawDue = Number(a.cardBilling.dueDay);
        const statementDay =
          Number.isFinite(rawStmt) && rawStmt >= 1 && rawStmt <= 31 ? Math.round(rawStmt) : undefined;
        const dueDay =
          Number.isFinite(rawDue) && rawDue >= 1 && rawDue <= 31 ? Math.round(rawDue) : undefined;
        if (statementDay || dueDay) {
          cardBilling = {
            ...(statementDay ? { statementDay } : {}),
            ...(dueDay ? { dueDay } : {}),
          };
        }
      }
      let emi = undefined;
      if (type === 'emi' && a.emi && typeof a.emi === 'object') {
        const totalAmount = Math.max(0, Math.round((Number(a.emi.totalAmount) || 0) * 100) / 100);
        const monthlyEmi = Math.max(0, Math.round((Number(a.emi.monthlyEmi) || 0) * 100) / 100);
        const rawTenure = Number(a.emi.tenureMonths);
        const tenureMonths = Math.max(
          1,
          Number.isFinite(rawTenure) && rawTenure > 0
            ? Math.round(rawTenure)
            : monthlyEmi > 0
              ? Math.ceil(totalAmount / monthlyEmi)
              : 1
        );
        const initialPaidMonths = Math.max(
          0,
          Math.min(tenureMonths, Math.round(Number(a.emi.initialPaidMonths) || 0))
        );
        const rawDueDay = Number(a.emi.dueDay);
        const dueDay =
          Number.isFinite(rawDueDay) && rawDueDay >= 1 && rawDueDay <= 31
            ? Math.round(rawDueDay)
            : undefined;
        const startMonth =
          typeof a.emi.startMonth === 'string' && /^\d{4}-\d{2}$/.test(a.emi.startMonth.trim())
            ? a.emi.startMonth.trim()
            : undefined;
        const linkedAccountId =
          typeof a.emi.linkedAccountId === 'string' && a.emi.linkedAccountId.trim()
            ? a.emi.linkedAccountId.trim()
            : undefined;
        emi = {
          totalAmount,
          monthlyEmi,
          tenureMonths,
          ...(initialPaidMonths > 0 ? { initialPaidMonths } : {}),
          ...(dueDay ? { dueDay } : {}),
          ...(startMonth ? { startMonth } : {}),
          ...(linkedAccountId ? { linkedAccountId } : {}),
        };
      }
      return {
        id: String(a.id),
        name: String(a.name).trim().slice(0, 40),
        icon: typeof a.icon === 'string' && a.icon ? a.icon.slice(0, 8) : '🏦',
        color: typeof a.color === 'string' && a.color ? a.color : '#38bdf8',
        type,
        ...(typeof a.groupId === 'string' && a.groupId.trim() ? { groupId: a.groupId.trim() } : {}),
        openingBalance: Number.isFinite(Number(a.openingBalance))
          ? Math.round(Number(a.openingBalance) * 100) / 100
          : 0,
        ...(Number.isFinite(creditLimitNum) && creditLimitNum > 0
          ? { creditLimit: Math.round(creditLimitNum * 100) / 100 }
          : {}),
        ...(cardBilling ? { cardBilling } : {}),
        ...(emi ? { emi } : {}),
      };
    });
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
      if (e.emiAccountId && map[e.emiAccountId] !== undefined) map[e.emiAccountId] += amt;
    }
  }
  return map;
}

export function computeLiquidBalance(accounts = [], balances = {}) {
  let total = 0;
  for (const a of Array.isArray(accounts) ? accounts : []) {
    if (a?.type === 'emi') continue;
    total += Number(balances[a.id] ?? a.openingBalance ?? 0) || 0;
  }
  return Math.round(total * 100) / 100;
}

export function computeEmiStats(
  account,
  entries = [],
  selectedMonth = todayDateKey().slice(0, 7),
  allAccounts = []
) {
  const totalAmount = Math.max(
    0,
    Number(account?.emi?.totalAmount) || Math.abs(Number(account?.openingBalance) || 0)
  );
  const monthlyEmi = Math.max(0, Number(account?.emi?.monthlyEmi) || 0);
  const tenureMonths = Math.max(
    1,
    Number(account?.emi?.tenureMonths) || (monthlyEmi > 0 ? Math.ceil(totalAmount / monthlyEmi) : 1)
  );
  const initialPaidMonths = Math.max(0, Number(account?.emi?.initialPaidMonths) || 0);
  const initialPaidAmount = Math.min(totalAmount, initialPaidMonths * monthlyEmi);
  let recordedPaid = 0;
  let paidThisMonth = false;
  for (const e of Array.isArray(entries) ? entries : []) {
    const amt = Number(e?.amount) || 0;
    if (amt <= 0) continue;
    const isPayment =
      (e.type === 'transfer' && e.toAccountId === account?.id) ||
      (e.type !== 'income' && e.type !== 'transfer' && e.emiAccountId === account?.id);
    if (isPayment) {
      recordedPaid += amt;
      if (selectedMonth && String(e.date || '').startsWith(selectedMonth)) {
        paidThisMonth = true;
      }
    }
  }
  const paidAmount = Math.min(totalAmount, Math.round((initialPaidAmount + recordedPaid) * 100) / 100);
  const remainingDue = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);
  const paidInstallments =
    monthlyEmi > 0 ? Math.min(tenureMonths, Math.floor((paidAmount + 0.01) / monthlyEmi)) : 0;
  const remainingInstallments = monthlyEmi > 0 ? Math.ceil(remainingDue / monthlyEmi) : 0;
  const progressPct = totalAmount > 0 ? Math.min(100, Math.round((paidAmount / totalAmount) * 100)) : 0;
  const dueDay = account?.emi?.dueDay || null;
  const startMonth =
    typeof account?.emi?.startMonth === 'string' && /^\d{4}-\d{2}$/.test(account.emi.startMonth)
      ? account.emi.startMonth
      : null;

  const { year: sy, month: sm } = parseYMKey(selectedMonth);
  const effectiveDueDay = dueDay ? clampDayToMonth(sy, sm, dueDay) : null;
  const dueDate = dueDay ? buildClampedDateKey(sy, sm, dueDay) : null;

  const notStarted = Boolean(startMonth && selectedMonth && selectedMonth < startMonth);
  const isCompleted = remainingDue <= 0;
  const dueThisMonth = isCompleted || paidThisMonth || notStarted
    ? 0
    : Math.min(remainingDue, Math.round(monthlyEmi * 100) / 100);

  let monthlyStatus = 'due_this_month';
  if (isCompleted) monthlyStatus = 'completed';
  else if (paidThisMonth) monthlyStatus = 'paid';
  else if (notStarted) monthlyStatus = 'not_started';

  const linkedCard =
    account?.emi?.linkedAccountId && Array.isArray(allAccounts)
      ? allAccounts.find((a) => a?.id === account.emi.linkedAccountId && a?.type === 'card') || null
      : null;

  return {
    totalAmount,
    monthlyEmi,
    tenureMonths,
    initialPaidMonths,
    paidAmount,
    remainingDue,
    paidInstallments,
    remainingInstallments,
    progressPct,
    paidThisMonth,
    dueDay,
    effectiveDueDay,
    dueDate,
    startMonth,
    notStarted,
    dueThisMonth,
    monthlyStatus,
    linkedCard,
  };
}

export function computeCardStatementStats(
  cardAccount,
  allAccounts = [],
  entries = [],
  referenceDate = todayDateKey()
) {
  const safeRef = /^\d{4}-\d{2}-\d{2}$/.test(String(referenceDate || ''))
    ? String(referenceDate)
    : todayDateKey();
  const refYear = Number(safeRef.slice(0, 4));
  const refMonth = Number(safeRef.slice(5, 7));
  const refDay = Number(safeRef.slice(8, 10));
  const refYM = safeRef.slice(0, 7);

  const stmtDay = Number(cardAccount?.cardBilling?.statementDay) || null;
  const rawDueDay = Number(cardAccount?.cardBilling?.dueDay) || null;
  const creditLimit = Number(cardAccount?.creditLimit) > 0 ? Number(cardAccount.creditLimit) : null;

  const linkedEmis = (Array.isArray(allAccounts) ? allAccounts : []).filter(
    (a) => a?.type === 'emi' && a?.emi?.linkedAccountId === cardAccount?.id
  );

  // Compute current card total outstanding from openingBalance + all entries
  let outstanding = Number(cardAccount?.openingBalance) || 0;
  for (const e of Array.isArray(entries) ? entries : []) {
    const amt = Number(e?.amount) || 0;
    if (amt <= 0) continue;
    const t = e.type || 'expense';
    if (t === 'income' && e.accountId === cardAccount?.id) outstanding += amt;
    else if (t === 'transfer') {
      if (e.accountId === cardAccount?.id) outstanding -= amt;
      if (e.toAccountId === cardAccount?.id) outstanding += amt;
    } else if (e.accountId === cardAccount?.id) outstanding -= amt;
  }
  const totalOutstanding = Math.max(0, Math.round(-outstanding * 100) / 100);
  const utilizationPct =
    creditLimit && creditLimit > 0 ? Math.min(100, Math.round((totalOutstanding / creditLimit) * 100)) : null;

  const hasBillingCycle = Boolean(stmtDay || rawDueDay);
  if (!hasBillingCycle) {
    const linkedEmiDue = linkedEmis.reduce(
      (sum, emiAcc) => sum + computeEmiStats(emiAcc, entries, refYM, allAccounts).dueThisMonth,
      0
    );
    return {
      hasBillingCycle: false,
      statementDay: null,
      dueDay: null,
      statementDate: null,
      dueDate: null,
      effectiveDueDay: null,
      nextStatementDate: null,
      nextDueDate: null,
      billedAmount: 0,
      paidTowardStatement: 0,
      remainingStatementDue: totalOutstanding,
      unbilledAmount: 0,
      linkedEmis,
      linkedEmiMonthlyTotal: Math.round(linkedEmiDue * 100) / 100,
      totalOutstanding,
      creditLimit,
      utilizationPct,
      dueBucket: totalOutstanding > 0 ? 'this_month' : 'clear',
    };
  }

  const effectiveStmtSetting = stmtDay || 1;
  const effectiveDueSetting = rawDueDay || effectiveStmtSetting;

  // Most recent closed statement cycle (clamped to real month lengths: 28/29/30/31!)
  const thisMonthStmtClamped = clampDayToMonth(refYear, refMonth, effectiveStmtSetting);
  const closedYM =
    refDay >= thisMonthStmtClamped
      ? { year: refYear, month: refMonth }
      : addMonthsYM(refYear, refMonth, -1);
  const prevClosedYM = addMonthsYM(closedYM.year, closedYM.month, -1);
  const nextStmtYM = addMonthsYM(closedYM.year, closedYM.month, 1);

  const statementDate = buildClampedDateKey(closedYM.year, closedYM.month, effectiveStmtSetting);
  const prevStatementDate = buildClampedDateKey(prevClosedYM.year, prevClosedYM.month, effectiveStmtSetting);
  const nextStatementDate = buildClampedDateKey(nextStmtYM.year, nextStmtYM.month, effectiveStmtSetting);

  // If dueDay < statementDay (e.g. stmt 15, due 5), due falls in the FOLLOWING month (clamped to 28/29/30/31)
  const dueOffset = effectiveDueSetting < effectiveStmtSetting ? 1 : 0;
  const dueYM = addMonthsYM(closedYM.year, closedYM.month, dueOffset);
  const nextDueYM = addMonthsYM(nextStmtYM.year, nextStmtYM.month, dueOffset);

  const dueDate = buildClampedDateKey(dueYM.year, dueYM.month, effectiveDueSetting);
  const nextDueDate = buildClampedDateKey(nextDueYM.year, nextDueYM.month, effectiveDueSetting);
  const effectiveDueDay = Number(dueDate.slice(8, 10));

  let billedSpend = 0;
  let unbilledSpend = 0;
  let paidTowardStatement = 0;
  let hadAnyDatedExpense = false;

  for (const e of Array.isArray(entries) ? entries : []) {
    const amt = Number(e?.amount) || 0;
    if (amt <= 0) continue;
    const d = String(e.date || '');
    const t = e.type || 'expense';
    if (t === 'expense' && e.accountId === cardAccount?.id) {
      hadAnyDatedExpense = true;
      if (d > prevStatementDate && d <= statementDate) {
        billedSpend += amt;
      } else if (d > statementDate && d <= nextStatementDate) {
        unbilledSpend += amt;
      }
    } else if (t === 'transfer' && e.toAccountId === cardAccount?.id) {
      if (d >= statementDate) {
        paidTowardStatement += amt;
      }
    } else if (t === 'income' && e.accountId === cardAccount?.id) {
      if (d >= statementDate) {
        paidTowardStatement += amt;
      }
    }
  }

  // Roll active linked EMIs into the statement month due
  const dueMonthKey = dueDate.slice(0, 7);
  const linkedEmiMonthlyTotal = linkedEmis.reduce(
    (sum, emiAcc) => sum + computeEmiStats(emiAcc, entries, dueMonthKey, allAccounts).dueThisMonth,
    0
  );

  // If user only entered a negative openingBalance with zero dated expenses, reflect that cleanly
  const openingDebtFallback =
    !hadAnyDatedExpense && (Number(cardAccount?.openingBalance) || 0) < 0
      ? Math.abs(Number(cardAccount.openingBalance))
      : 0;

  const billedAmount = Math.round((billedSpend + openingDebtFallback + linkedEmiMonthlyTotal) * 100) / 100;
  const remainingStatementDue = Math.max(0, Math.round((billedAmount - paidTowardStatement) * 100) / 100);
  const unbilledAmount = Math.round(unbilledSpend * 100) / 100;

  let dueBucket = 'clear';
  if (remainingStatementDue > 0) {
    dueBucket = dueMonthKey <= refYM ? 'this_month' : 'next_month';
  } else if (unbilledAmount > 0) {
    dueBucket = 'next_month';
  }

  return {
    hasBillingCycle: true,
    statementDay: stmtDay,
    dueDay: rawDueDay,
    statementDate,
    dueDate,
    effectiveDueDay,
    nextStatementDate,
    nextDueDate,
    billedAmount,
    paidTowardStatement: Math.round(paidTowardStatement * 100) / 100,
    remainingStatementDue,
    unbilledAmount,
    linkedEmis,
    linkedEmiMonthlyTotal: Math.round(linkedEmiMonthlyTotal * 100) / 100,
    totalOutstanding,
    creditLimit,
    utilizationPct,
    dueBucket,
  };
}

export function normalizeMoneyTags(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().replace(/^#+/, '').trim().slice(0, 28);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 80) break;
  }
  return out;
}

export function getEffectiveEntryTags(entry) {
  if (Array.isArray(entry?.tags) && entry.tags.length > 0) {
    return entry.tags;
  }
  if (typeof entry?.subcategory === 'string' && entry.subcategory.trim()) {
    return [entry.subcategory.trim()];
  }
  return [];
}

export function getAllAvailableMoneyTags(moneyTags = [], moneySubcategories = {}, expenses = []) {
  const raw = [];
  if (Array.isArray(moneyTags)) raw.push(...moneyTags);
  if (moneySubcategories && typeof moneySubcategories === 'object') {
    for (const list of Object.values(moneySubcategories)) {
      if (Array.isArray(list)) raw.push(...list);
    }
  }
  if (Array.isArray(expenses)) {
    for (const e of expenses) {
      raw.push(...getEffectiveEntryTags(e));
    }
  }
  return normalizeMoneyTags(raw);
}

const EXPENSE_AMOUNT_RE =
  /(?:(₹|rs\.?|inr|\$|usd|€|eur)\s*([\d,]+(?:\.\d{1,2})?))|(?:([\d,]+(?:\.\d{1,2})?)\s*(?:\/-|rs\b|inr\b|₹|bucks\b))/i;

export function guessExpenseCategory(text = '') {
  const s = text.toLowerCase().replace(/\bphonepe\b/g, ' ');
  if (/\bemi\b|installment|instalment|loan\s+repay|bajaj\s*finserv/.test(s)) {
    return 'emi';
  }
  if (/food|lunch|dinner|breakfast|\btea\b|chai|coffee|pizza|burger|swiggy|zomato|snack|meal|grocer|milk|fruit|biryani|cafe|restaurant|blinkit|zepto|instamart|bakery|hotel|dhaba/.test(s)) {
    return 'food';
  }
  if (/uber|\bola\b|rapido|\bauto\b|\bbus\b|train|metro|flight|petrol|diesel|fuel|\bcab\b|ticket|parking|toll|irctc|redbus|indigo/.test(s)) {
    return 'travel';
  }
  if (/amazon|flipkart|myntra|meesho|ajio|nykaa|\bshop|shoe|shirt|cloth|\bphone\b|watch|gadget|\bbag\b|gift|\bbuy\b|bought|\bmall\b|decathlon|croma|reliance\s*digital/.test(s)) {
    return 'shopping';
  }
  if (/bill|\brent\b|wifi|broadband|electric|power|water|recharge|mobile|\bjio\b|airtel|subscription|netflix|spotify|\bgas\b|cylinder|bescom|mseb|tata\s*power/.test(s)) {
    return 'bills';
  }
  if (/\bmed\b|medicine|medical|doctor|clinic|pharmacy|hospital|apollo|\b1mg\b|pharmeasy|\bgym\b|protein|vitamin|health|diagnostic/.test(s)) {
    return 'health';
  }
  return 'other';
}

const MONTH_INDEX_MAP = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

function toTitleCaseIfUpper(str) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean === clean.toUpperCase() && /[A-Z]/.test(clean)) {
    return clean
      .toLowerCase()
      .replace(/\b([a-z])/g, (m) => m.toUpperCase());
  }
  return clean;
}

function cleanPayeeName(raw) {
  if (!raw) return '';
  let name = String(raw)
    .split(/\r?\n/)[0]
    .replace(/^[•:\-–—,\s]+/, '')
    .replace(/\b(?:upi|transaction|txn|ref|utr|completed|successful|success|on|at|via|from|debited|credited)\b.*$/i, '')
    .replace(/[•|]+.*$/, '')
    .replace(/\.+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length > 48) name = name.slice(0, 48).trim();
  if (/^\d{4,}$/.test(name) || /@/.test(name)) return '';
  return toTitleCaseIfUpper(name);
}

function parseReceiptDate(text) {
  const today = new Date();
  const s = String(text || '');
  if (/\byesterday\b/i.test(s)) {
    const y = new Date(today);
    y.setDate(y.getDate() - 1);
    return todayDateKey(y);
  }
  if (/\btoday\b/i.test(s)) {
    return todayDateKey(today);
  }
  // e.g. 01 Jan 2027 or 1 Jan, 2027 or 15 Dec
  const dmy = s.match(/\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s*,?\s*(\d{2,4}))?\b/i);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = MONTH_INDEX_MAP[dmy[2].toLowerCase()];
    const rawYr = dmy[3] ? Number(dmy[3]) : today.getFullYear();
    const year = rawYr < 100 ? 2000 + rawYr : rawYr;
    if (month && day >= 1 && day <= 31 && year >= 2000 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  // e.g. Jan 1, 2027
  const mdy = s.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:\s*,?\s*(\d{2,4}))?\b/i);
  if (mdy) {
    const month = MONTH_INDEX_MAP[mdy[1].toLowerCase()];
    const day = Number(mdy[2]);
    const rawYr = mdy[3] ? Number(mdy[3]) : today.getFullYear();
    const year = rawYr < 100 ? 2000 + rawYr : rawYr;
    if (month && day >= 1 && day <= 31 && year >= 2000 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  // e.g. 01-01-2027 or 01/01/27
  const numDate = s.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/);
  if (numDate) {
    const day = Number(numDate[1]);
    const month = Number(numDate[2]);
    const rawYr = Number(numDate[3]);
    const year = rawYr < 100 ? 2000 + rawYr : rawYr;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 2000 && year <= 2100) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return todayDateKey(today);
}

function parseReceiptTime(text) {
  const s = String(text || '');
  const t12 = s.match(/\b(\d{1,2}):(\d{2})\s*(am|pm)\b/i);
  if (t12) {
    let h = Number(t12[1]);
    const m = Number(t12[2]);
    const ap = t12[3].toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  const t24 = s.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (t24) {
    return `${String(Number(t24[1])).padStart(2, '0')}:${t24[2]}`;
  }
  return nowTimeKey();
}

function detectPaymentApp(text) {
  const s = String(text || '').toLowerCase();
  if (/\bslice\b/.test(s)) return 'Slice';
  if (/google\s*pay|\bgpay\b|okaxis|okicici|oksbi|okhdfcbank/.test(s)) return 'Google Pay';
  if (/phonepe|@ybl|@ibl|@axl/.test(s)) return 'PhonePe';
  if (/paytm|@paytm|@ptyes|@pthdfc/.test(s)) return 'Paytm';
  if (/\bcred\b/.test(s)) return 'CRED';
  if (/\bbhim\b/.test(s)) return 'BHIM';
  if (/amazon\s*pay/.test(s)) return 'Amazon Pay';
  if (/\bupi\b|\butr\b/.test(s)) return 'UPI';
  return '';
}

export function parsePaymentReceipt(
  rawText,
  { defaultCurrency = '₹', accounts = [], customCategories = [] } = {}
) {
  const text = String(rawText || '').trim();
  const safeDefaultCur = defaultCurrency === '$' || defaultCurrency === '€' ? defaultCurrency : '₹';
  const fallbackAcc = (Array.isArray(accounts) ? accounts : []).find((a) => a?.type !== 'emi')?.id || '';
  const empty = {
    isPaymentReceipt: false,
    type: 'expense',
    amount: 0,
    currency: safeDefaultCur,
    title: '',
    category: 'other',
    date: todayDateKey(),
    time: nowTimeKey(),
    matchedAccountId: fallbackAcc,
    paymentApp: '',
  };
  if (!text) return empty;

  const hasUrl = /https?:\/\//i.test(text);
  const strongPaymentMarkerRe =
    /\b(paid\s+to|you\s+paid|paid\s+(?:₹|rs\.?|inr|\$|€)?\s*[\d,]+|paid\s+successfully|transaction\s+successful|payment\s+successful|payment\s+complete(?:d)?|money\s+sent|sent\s+(?:₹|rs\.?|inr|\$|€)?\s*[\d,]+|sent\s+via\s+upi|debited\s+(?:from|for|by)|credited\s+(?:to|with|by)|received\s+(?:₹|rs\.?|inr|\$|€)?\s*[\d,]+\s+from|received\s+from|upi\s+(?:transaction\s+id|ref(?:\s*no)?|id)|utr\b|from\s+slice|to\s+[a-z][a-z\s.]{2,}|completed\s+on|a\/c\s*[x*]*\d{3,4}|bank\s+transfer)\b/i;
  const invoiceMarkerRe =
    /\b(tax\s*invoice|invoice\s*(?:no|#|date)?|bill\s*(?:no|#)?|cash\s*memo|sub\s*-?\s*total|grand\s*total|net\s*(?:payable|total|amount)|amount\s*(?:due|payable)|total\s*(?:payable|amount|due)|cgst|sgst|igst|gstin|service\s*charge|round\s*off|discount|mrp|qty|receipt\s*(?:no|#)?)\b/i;
  const hasStrongMarker = strongPaymentMarkerRe.test(text);
  const isInvoiceText = invoiceMarkerRe.test(text);
  const paymentApp = detectPaymentApp(text);

  // Never hijack normal YouTube/Instagram/Amazon/Flipkart links into Spend
  if (hasUrl && !hasStrongMarker && !isInvoiceText) {
    return empty;
  }

  let amount = 0;
  let currency = safeDefaultCur;
  // Detect currency symbol anywhere in bill/receipt first
  if (/\$|\busd\b/i.test(text)) currency = '$';
  else if (/€|\beur\b/i.test(text)) currency = '€';
  else if (/₹|\brs\.?|\binr\b/i.test(text)) currency = '₹';

  // For printed bills / invoices, prefer Grand Total / Net Payable / Total Payable over first random price
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (isInvoiceText) {
    const totalRes = [
      /\b(?:grand\s*total|net\s*(?:payable|amount|total)|total\s*(?:payable|amount|due)|amount\s*(?:payable|due)|balance\s*due|bill\s*amount)\s*[:\-]?\s*(?:₹|rs\.?|inr|\$|€)?\s*([\d,]+(?:\.\d{1,2})?)/i,
      /^(?:total|payable|amount)\s*[:\-]?\s*(?:₹|rs\.?|inr|\$|€)?\s*([\d,]+(?:\.\d{1,2})?)\s*$/i,
      /\btotal\b[^\d\n]{0,10}(?:₹|rs\.?|inr|\$|€)?\s*([\d,]+(?:\.\d{1,2})?)\s*$/i,
    ];
    for (const re of totalRes) {
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        const ln = lines[i];
        if (/\bsub\s*-?\s*total\b/i.test(ln)) continue;
        const m = ln.match(re);
        if (m && m[1]) {
          const val = Number(m[1].replace(/,/g, ''));
          if (Number.isFinite(val) && val > 0 && val < 100000000) {
            amount = Math.round(val * 100) / 100;
            break;
          }
        }
      }
      if (amount > 0) break;
    }
  }

  if (!amount) {
    const symMatch = text.match(
      /(?:(₹|rs\.?|inr|\$|usd|€|eur)\s*([\d,]+(?:\.\d{1,2})?))|(?:([\d,]+(?:\.\d{1,2})?)\s*(?:\/-|rs\b|inr\b|₹))/i
    );
    if (symMatch) {
      const num = Number((symMatch[2] || symMatch[3] || '').replace(/,/g, ''));
      if (Number.isFinite(num) && num > 0 && num < 100000000) {
        amount = Math.round(num * 100) / 100;
        const sym = (symMatch[1] || '').toLowerCase();
        if (sym === '$' || sym === 'usd') currency = '$';
        else if (sym === '€' || sym === 'eur') currency = '€';
        else if (sym === '₹' || sym.startsWith('rs') || sym === 'inr') currency = '₹';
      }
    }
  }

  // OCR fallback: standalone hero amount line (e.g. "14" or "₹" missed by OCR above "To Raghunathan")
  if (!amount && (hasStrongMarker || paymentApp)) {
    for (let i = 0; i < lines.length; i += 1) {
      const m = lines[i].match(/^[₹€$¥\?Z?\s]*(\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|\d{1,6}(?:\.\d{1,2})?)$/);
      if (!m) continue;
      const val = Number(m[1].replace(/,/g, ''));
      // Skip likely years, phone numbers, UTRs
      if (!Number.isFinite(val) || val <= 0 || val >= 10000000) continue;
      if (val >= 2020 && val <= 2035 && !/[.,]/.test(m[1])) continue;
      const nextLine = lines[i + 1] || '';
      if (
        /^(to|paid\s+to|received\s+from|from)\b/i.test(nextLine) ||
        /₹|rs|inr/i.test(lines[i])
      ) {
        amount = Math.round(val * 100) / 100;
        break;
      }
    }
  }

  const isPaymentReceipt = amount > 0 && (hasStrongMarker || isInvoiceText || Boolean(paymentApp));
  if (!isPaymentReceipt) {
    return { ...empty, amount, currency, paymentApp };
  }

  const isIncome =
    /\b(received\s+from|received\s+(?:₹|rs\.?|inr|\$|€)?\s*[\d,.]+\s+from|credited\s+(?:to|with|in)|money\s+received|refund\s+received|payment\s+received)\b/i.test(
      text
    ) && !/\b(paid\s+to|you\s+paid|debited\s+from|sent\s+via\s+upi)\b/i.test(text);
  const type = isIncome ? 'income' : 'expense';

  let title = '';
  const payeePatterns = isIncome
    ? [
        /\breceived\s+from\s*[:\-]?[ \t]*\n?[ \t]*([^\n\r]+)/i,
        /\breceived\s+(?:₹|rs\.?|inr|\$|€)?[ \t]*[\d,]+(?:\.\d{1,2})?[ \t]+from[ \t]+([^\n\r]+)/i,
        /\bfrom(?:\s*[:\-][ \t]*|[ \t]+)\n?[ \t]*([A-Za-z][A-Za-z0-9 .&'\t-]{2,40})/i,
      ]
    : [
        /\bpaid\s+to\s*[:\-]?[ \t]*\n?[ \t]*([^\n\r]+)/i,
        /\b(?:paid|sent)[ \t]+(?:₹|rs\.?|inr|\$|€)?[ \t]*[\d,]+(?:\.\d{1,2})?[ \t]+to[ \t]+([^\n\r]+)/i,
        /\bsent\s+(?:via\s+upi\s+)?to\s*[:\-]?[ \t]*\n?[ \t]*([^\n\r]+)/i,
        /\bto(?:\s*[:\-][ \t]*|[ \t]+)\n?[ \t]*([A-Za-z][A-Za-z0-9 .&'\t-]{2,40})/i,
      ];
  for (const re of payeePatterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const cleaned = cleanPayeeName(m[1]);
      if (cleaned) {
        title = cleaned;
        break;
      }
    }
  }
  // For printed bills / invoices without a "Paid to" line, take top clean merchant name
  if (!title && isInvoiceText) {
    for (let i = 0; i < Math.min(lines.length, 5); i += 1) {
      const ln = lines[i];
      if (
        /^(tax\s*invoice|invoice|bill|cash\s*memo|receipt|original|duplicate|welcome|gstin|cin|pan|ph(?:one)?|tel|mob|date|time|table|order)/i.test(
          ln
        )
      ) {
        continue;
      }
      if (ln.replace(/[^A-Za-z]/g, '').length >= 3 && ln.length <= 44 && !/\d{6,}/.test(ln)) {
        title = ln.replace(/\s{2,}/g, ' ').trim();
        break;
      }
    }
  }
  if (!title) {
    title = paymentApp ? `${paymentApp} ${type === 'income' ? 'Credit' : 'Payment'}` : type === 'income' ? 'Received Payment' : 'Payment';
  }

  // Extract clean itemized payment breakdown for bills / invoices -> auto-fills Description!
  let breakdown = '';
  if (isInvoiceText) {
    const skipLineRe =
      /^(?:gstin|cin|pan|ph(?:one)?|tel|mob|fssai|hsn|sac|invoice\s*no|bill\s*no|receipt\s*no|date|time|order\s*no|table\s*no|cashier|server|thank\s*you|visit\s*again|terms|qty|item\s+qty|description\s+amount|sr\.?\s*no|payment\s*mode|card\s*no|change|tendered)\b/i;
    const itemLineRe =
      /^([A-Za-z0-9][A-Za-z0-9 .,&()/'%xX×-]{1,42}?)\s+(?:₹|rs\.?|inr|\$|€)?\s*(-?\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?|-?\d{1,6}(?:\.\d{1,2})?)\s*$/i;
    const items = [];
    for (const ln of lines) {
      if (skipLineRe.test(ln)) continue;
      if (/^[-=*_]{3,}$/.test(ln)) continue;
      const m = ln.match(itemLineRe);
      if (!m) continue;
      const label = m[1].replace(/\s{2,}/g, ' ').trim();
      const rawNum = m[2].replace(/,/g, '');
      const val = Number(rawNum);
      if (!label || !Number.isFinite(val) || Math.abs(val) <= 0 || Math.abs(val) >= 10000000) continue;
      // Skip likely years, invoice numbers, or pure digit labels
      if (val >= 2020 && val <= 2035 && !rawNum.includes('.')) continue;
      if (!/[A-Za-z]{2,}/.test(label)) continue;
      const formattedVal = `${val < 0 ? '-' : ''}${currency}${Math.abs(val).toLocaleString('en-IN', {
        maximumFractionDigits: 2,
      })}`;
      items.push(`${label} — ${formattedVal}`);
      if (items.length >= 25) break;
    }
    if (items.length >= 2) {
      const header = title && !/payment$/i.test(title) ? `${title} — Bill Breakdown:` : 'Bill Breakdown:';
      breakdown = `${header}\n${items.join('\n')}`;
    }
  }

  const date = parseReceiptDate(text);
  const time = parseReceiptTime(text);

  let category = type === 'income' ? 'income_other' : guessExpenseCategory(`${title} ${text}`);
  let suggestedCategory = null;
  if (Array.isArray(customCategories) && customCategories.length > 0) {
    const hay = `${title} ${text}`.toLowerCase();
    const matchedCat = customCategories.find(
      (c) => c && c.kind === type && c.label && hay.includes(String(c.label).toLowerCase())
    );
    if (matchedCat) category = matchedCat.id;
  }

  // If no built-in or existing custom category matched, suggest a smart auto-created category
  if (category === 'other' || category === 'income_other') {
    const hay = `${title} ${text}`.toLowerCase();
    const autoRules =
      type === 'income'
        ? [
            { re: /freelance|client|invoice|project\s+pay|consult/i, label: 'Freelance', emoji: '💼', color: '#10b981' },
            { re: /cashback|reward|bonus|coin/i, label: 'Cashback', emoji: '🎁', color: '#22c55e' },
            { re: /refund|reversal|return/i, label: 'Refund', emoji: '↩️', color: '#38bdf8' },
            { re: /dividend|interest|mutual|stock/i, label: 'Investment Return', emoji: '📈', color: '#10b981' },
          ]
        : [
            { re: /salon|hair\s*cut|barber|groom|spa|parlour|parlor/i, label: 'Personal Care', emoji: '💇', color: '#ec4899' },
            { re: /movie|cinema|pvr|inox|bookmyshow|game|steam|playstation|concert|event/i, label: 'Entertainment', emoji: '🎬', color: '#a78bfa' },
            { re: /course|tuition|udemy|coursera|school|college|exam|stationery|books?\b/i, label: 'Education', emoji: '📚', color: '#38bdf8' },
            { re: /pet|vet|dog|cat|aquarium/i, label: 'Pets', emoji: '🐾', color: '#f59e0b' },
            { re: /gift|flower|cake|bouquet|party/i, label: 'Gifts', emoji: '🎁', color: '#f43f5e' },
            { re: /laundry|dry\s*clean|maid|plumber|electrician|repair|service|hardware/i, label: 'Home Services', emoji: '🏠', color: '#06b6d4' },
            { re: /chai|tea|coffee|bakery|sweet|juice|ice\s*cream|dhaba|canteen/i, label: 'Food', emoji: '🍔', color: '#f59e0b' },
          ];
    const hit = autoRules.find((r) => r.re.test(hay));
    if (hit) {
      if (hit.label === 'Food' && type === 'expense') {
        category = 'food';
      } else {
        const existingCustom = (Array.isArray(customCategories) ? customCategories : []).find(
          (c) => c && c.kind === type && String(c.label || '').trim().toLowerCase() === hit.label.toLowerCase()
        );
        if (existingCustom) {
          category = existingCustom.id;
        } else {
          suggestedCategory = { label: hit.label, emoji: hit.emoji, color: hit.color, kind: type };
        }
      }
    }
  }

  // Approximate account matching: exact name → token overlap → app name → type keyword → fallback
  let matchedAccountId = fallbackAcc;
  const nonEmiAccounts = (Array.isArray(accounts) ? accounts : []).filter((a) => a?.type !== 'emi');
  const lowerText = text.toLowerCase();
  const byName = nonEmiAccounts.find(
    (a) => a?.name && a.name.trim().length >= 3 && lowerText.includes(a.name.trim().toLowerCase())
  );
  if (byName) {
    matchedAccountId = byName.id;
  } else {
    // Score token overlap (e.g. "From slice" matches "Slice rupay cc", "SBI" matches "SBI Bank")
    const stopWords = new Set(['bank', 'account', 'card', 'wallet', 'upi', 'from', 'paid', 'pay', 'cash', 'rupay', 'visa', 'master']);
    let bestScore = 0;
    let bestAcc = null;
    for (const a of nonEmiAccounts) {
      const tokens = String(a?.name || '')
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 3 && !stopWords.has(t));
      const score = tokens.reduce((sum, tk) => (new RegExp(`\\b${tk}\\b`, 'i').test(lowerText) ? sum + tk.length : sum), 0);
      if (score > bestScore) {
        bestScore = score;
        bestAcc = a;
      }
    }
    if (bestAcc && bestScore >= 3) {
      matchedAccountId = bestAcc.id;
    } else if (paymentApp) {
      const appWord = paymentApp.toLowerCase().split(/\s+/)[0];
      const byApp = nonEmiAccounts.find((a) => {
        const nm = String(a?.name || '').toLowerCase();
        return nm.includes(paymentApp.toLowerCase()) || (appWord.length >= 4 && nm.includes(appWord));
      });
      if (byApp) matchedAccountId = byApp.id;
    }
    if (matchedAccountId === fallbackAcc) {
      if (/\b(credit\s*card|rupay\s*cc|\bcc\b)\b/i.test(lowerText)) {
        matchedAccountId = nonEmiAccounts.find((a) => a.type === 'card')?.id || fallbackAcc;
      } else if (/\bdebit\s*card\b/i.test(lowerText)) {
        matchedAccountId = nonEmiAccounts.find((a) => a.type === 'debit_card')?.id || fallbackAcc;
      } else if (/\ba\/c\b|\bbank\b/i.test(lowerText)) {
        matchedAccountId = nonEmiAccounts.find((a) => a.type === 'bank')?.id || fallbackAcc;
      }
    }
  }

  return {
    isPaymentReceipt: true,
    type,
    amount,
    currency,
    title,
    category,
    date,
    time,
    matchedAccountId,
    paymentApp,
    ...(breakdown ? { breakdown } : {}),
    ...(suggestedCategory ? { suggestedCategory } : {}),
  };
}

export function formatReceiptDateTimeChip(dateKey, timeKey, todayKey = todayDateKey()) {
  const dateLabel = formatDateGroupLabel(dateKey || todayKey, todayKey).replace(' · ', ' ');
  const timeLabel = formatDisplayTime12h(timeKey);
  if (dateLabel.startsWith('Today ')) {
    return timeLabel ? `Today ${timeLabel}` : 'Today';
  }
  if (dateLabel.startsWith('Yesterday ')) {
    return timeLabel ? `Yesterday ${timeLabel}` : 'Yesterday';
  }
  return timeLabel ? `${dateLabel} · ${timeLabel}` : dateLabel;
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
    .map((e) => {
      const tags = normalizeMoneyTags(e.tags).slice(0, 8);
      const note = typeof e.note === 'string' ? e.note.trim().slice(0, 2000) : '';
      return {
        id: String(e.id),
        type: e.type === 'income' || e.type === 'transfer' ? e.type : 'expense',
        title: String(e.title || (e.type === 'income' ? 'Income' : e.type === 'transfer' ? 'Transfer' : 'Expense')).trim().slice(0, 80),
        amount: Math.round(Number(e.amount) * 100) / 100,
        currency: e.currency === '$' || e.currency === '€' ? e.currency : '₹',
        category: typeof e.category === 'string' && e.category ? e.category : e.type === 'income' ? 'income_other' : 'other',
        ...(typeof e.subcategory === 'string' && e.subcategory.trim()
          ? { subcategory: e.subcategory.trim().slice(0, 28) }
          : {}),
        ...(tags.length > 0 ? { tags } : {}),
        ...(note ? { note } : {}),
        ...(e.emiAccountId ? { emiAccountId: String(e.emiAccountId) } : {}),
        ...(e.accountId ? { accountId: String(e.accountId) } : {}),
        ...(e.toAccountId ? { toAccountId: String(e.toAccountId) } : {}),
        date: typeof e.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : todayDateKey(),
        ...(typeof e.time === 'string' && /^\d{2}:\d{2}$/.test(e.time) ? { time: e.time } : {}),
        createdAt: typeof e.createdAt === 'string' ? e.createdAt : new Date().toISOString(),
      };
    });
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

export const HUB_TAB_IDS = ['chats', 'saves', 'spend'];

export const HUB_TABS_META = {
  chats: { id: 'chats', label: 'Notes', shortDesc: 'Tasks, voice notes & reminders' },
  saves: { id: 'saves', label: 'Saves', shortDesc: 'Folders, reels & links for later' },
  spend: { id: 'spend', label: 'Spend', shortDesc: 'Expenses, income, accounts & EMIs' },
};

export function normalizeHubTabOrder(raw) {
  const seen = new Set();
  const out = [];
  if (Array.isArray(raw)) {
    for (const id of raw) {
      if (HUB_TAB_IDS.includes(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  for (const id of HUB_TAB_IDS) {
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export function normalizeDefaultHubTab(raw) {
  return raw === 'auto' || HUB_TAB_IDS.includes(raw) ? raw : 'auto';
}

export function resolveStartupHubTab(hubTabOrder, defaultHubTab = 'auto') {
  const order = normalizeHubTabOrder(hubTabOrder);
  const pref = normalizeDefaultHubTab(defaultHubTab);
  return pref === 'auto' ? order[0] : pref;
}

export function moveHubTabInOrder(hubTabOrder, tabId, direction) {
  const next = [...normalizeHubTabOrder(hubTabOrder)];
  const idx = next.indexOf(tabId);
  const targetIdx = idx + (direction < 0 ? -1 : 1);
  if (idx === -1 || targetIdx < 0 || targetIdx >= next.length) return next;
  const tmp = next[idx];
  next[idx] = next[targetIdx];
  next[targetIdx] = tmp;
  return next;
}

export function reorderHubTabs(hubTabOrder, fromId, toId) {
  const next = [...normalizeHubTabOrder(hubTabOrder)];
  const fromIdx = next.indexOf(fromId);
  const toIdx = next.indexOf(toId);
  if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return next;
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

// ==================== SPEND DAILY NOTES & CALENDAR HELPERS ====================

export const SPEND_NOTE_COLOR_IDS = ['default', 'emerald', 'sky', 'amber', 'rose'];

export const SPEND_NOTE_COLOR_MAP = {
  default: { label: 'Default', dot: '#fb7185', tint: 'rgba(148,163,184,0.12)', border: 'rgba(148,163,184,0.28)' },
  emerald: { label: 'Green', dot: '#10b981', tint: 'rgba(16,185,129,0.14)', border: 'rgba(16,185,129,0.35)' },
  sky: { label: 'Blue', dot: '#38bdf8', tint: 'rgba(56,189,248,0.14)', border: 'rgba(56,189,248,0.35)' },
  amber: { label: 'Amber', dot: '#f59e0b', tint: 'rgba(245,158,11,0.14)', border: 'rgba(245,158,11,0.35)' },
  rose: { label: 'Rose', dot: '#f43f5e', tint: 'rgba(244,63,94,0.14)', border: 'rgba(244,63,94,0.35)' },
};

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_KEY_RE = /^\d{4}-\d{2}$/;
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function normalizeSpendDailyNotes(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id || '').trim();
    const date = String(item.date || '').trim();
    const title = String(item.title || '').trim().slice(0, 120);
    const body = String(item.body || '').trim().slice(0, 4000);
    if (!id || !DATE_KEY_RE.test(date) || (!title && !body)) continue;
    if (seen.has(id)) continue;
    seen.add(id);
    const color = SPEND_NOTE_COLOR_IDS.includes(item.color) ? item.color : 'default';
    out.push({
      id,
      date,
      title,
      body,
      color,
      pinned: Boolean(item.pinned),
      updatedAt:
        typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt : `${date}T00:00:00.000Z`,
    });
  }
  out.sort((a, b) => {
    const dateCmp = String(b.date).localeCompare(String(a.date));
    if (dateCmp !== 0) return dateCmp;
    if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
    return String(b.updatedAt).localeCompare(String(a.updatedAt));
  });
  return out.slice(0, 600);
}

export function buildMonthCalendarWeeks(monthKey, todayKey = '') {
  const safeMonth = MONTH_KEY_RE.test(String(monthKey || ''))
    ? String(monthKey)
    : todayDateKey().slice(0, 7);
  const [yr, mo] = safeMonth.split('-').map(Number);
  const firstDate = new Date(yr, mo - 1, 1);
  const startDow = firstDate.getDay(); // 0=Sun..6=Sat
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const totalCells = Math.ceil((startDow + daysInMonth) / 7) * 7;

  const fmt = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const weeks = [];
  for (let i = 0; i < totalCells; i += 7) {
    const week = [];
    for (let j = 0; j < 7; j++) {
      const idx = i + j;
      const cellDate = new Date(yr, mo - 1, idx - startDow + 1);
      const dateKey = fmt(cellDate);
      const inMonth = cellDate.getMonth() === mo - 1 && cellDate.getFullYear() === yr;
      week.push({
        dateKey,
        day: cellDate.getDate(),
        inMonth,
        isSunday: j === 0,
        isSaturday: j === 6,
        isToday: Boolean(todayKey) && dateKey === todayKey,
        isFirstOfMonth: cellDate.getDate() === 1,
        monthShort: cellDate.getMonth() + 1,
      });
    }
    weeks.push(week);
  }
  return weeks;
}

export function formatDayHeaderParts(dateKey) {
  const safe = DATE_KEY_RE.test(String(dateKey || '')) ? String(dateKey) : todayDateKey();
  const [y, m, d] = safe.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay();
  return {
    dayStr: String(d).padStart(2, '0'),
    weekday: WEEKDAY_SHORT[dow] || '',
    monthYear: `${String(m).padStart(2, '0')}.${y}`,
    shortLabel: `${d}.${m} (${WEEKDAY_SHORT[dow] || ''})`,
    isSunday: dow === 0,
    isSaturday: dow === 6,
  };
}

export function formatCompactCalendarAmount(amount) {
  const n = Math.abs(Number(amount) || 0);
  if (n <= 0) return '';
  if (n >= 10000000) return `${(n / 10000000).toFixed(1).replace(/\.0$/, '')}Cr`;
  if (n >= 100000) return `${(n / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  if (n >= 10000) return `${Math.round(n / 1000)}k`;
  const hasDec = Math.abs(n - Math.round(n)) >= 0.005;
  return hasDec
    ? n.toLocaleString('en-IN', { maximumFractionDigits: 1 })
    : Math.round(n).toLocaleString('en-IN');
}

// ==================== CUSTOMIZABLE HUB SECTION COLORS ====================

export const HUB_ACCENT_COLOR_IDS = ['emerald', 'purple', 'sky', 'amber', 'rose', 'teal'];

export const HUB_ACCENT_PALETTES = {
  emerald: {
    id: 'emerald',
    label: 'Green',
    hex: '#10b981',
    solidLight: '#059669',
    darkFg: '#34d399',
    lightFg: '#059669',
    soft: 'rgba(16,185,129,0.18)',
    border: 'rgba(16,185,129,0.58)',
    onSolid: '#052e16',
    onSolidLight: '#ffffff',
  },
  purple: {
    id: 'purple',
    label: 'Purple',
    hex: '#a855f7',
    solidLight: '#7e22ce',
    darkFg: '#c084fc',
    lightFg: '#7e22ce',
    soft: 'rgba(168,85,247,0.18)',
    border: 'rgba(168,85,247,0.58)',
    onSolid: '#ffffff',
    onSolidLight: '#ffffff',
  },
  sky: {
    id: 'sky',
    label: 'Blue',
    hex: '#0ea5e9',
    solidLight: '#0284c7',
    darkFg: '#38bdf8',
    lightFg: '#0284c7',
    soft: 'rgba(14,165,233,0.18)',
    border: 'rgba(14,165,233,0.58)',
    onSolid: '#082f49',
    onSolidLight: '#ffffff',
  },
  amber: {
    id: 'amber',
    label: 'Amber',
    hex: '#f59e0b',
    solidLight: '#d97706',
    darkFg: '#fbbf24',
    lightFg: '#b45309',
    soft: 'rgba(245,158,11,0.18)',
    border: 'rgba(245,158,11,0.58)',
    onSolid: '#1c1917',
    onSolidLight: '#ffffff',
  },
  rose: {
    id: 'rose',
    label: 'Rose',
    hex: '#f43f5e',
    solidLight: '#e11d48',
    darkFg: '#fb7185',
    lightFg: '#be123c',
    soft: 'rgba(244,63,94,0.18)',
    border: 'rgba(244,63,94,0.58)',
    onSolid: '#ffffff',
    onSolidLight: '#ffffff',
  },
  teal: {
    id: 'teal',
    label: 'Teal',
    hex: '#14b8a6',
    solidLight: '#0d9488',
    darkFg: '#2dd4bf',
    lightFg: '#0f766e',
    soft: 'rgba(20,184,166,0.18)',
    border: 'rgba(20,184,166,0.58)',
    onSolid: '#042f2e',
    onSolidLight: '#ffffff',
  },
};

export const DEFAULT_HUB_TAB_COLORS = {
  chats: 'emerald',
  saves: 'purple',
  spend: 'amber',
};

export function normalizeHubTabColors(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    chats: HUB_ACCENT_COLOR_IDS.includes(src.chats) ? src.chats : DEFAULT_HUB_TAB_COLORS.chats,
    saves: HUB_ACCENT_COLOR_IDS.includes(src.saves) ? src.saves : DEFAULT_HUB_TAB_COLORS.saves,
    spend: HUB_ACCENT_COLOR_IDS.includes(src.spend) ? src.spend : DEFAULT_HUB_TAB_COLORS.spend,
  };
}

export function getHubTabAccent(tabId, hubTabColors, isLight = false) {
  const norm = normalizeHubTabColors(hubTabColors);
  const colorId = norm[tabId] || DEFAULT_HUB_TAB_COLORS[tabId] || 'emerald';
  const p = HUB_ACCENT_PALETTES[colorId] || HUB_ACCENT_PALETTES.emerald;
  return {
    id: p.id,
    label: p.label,
    hex: isLight ? p.solidLight : p.hex,
    solidBg: isLight ? p.solidLight : p.hex,
    fg: isLight ? p.lightFg : p.darkFg,
    soft: p.soft,
    border: p.border,
    onSolid: isLight ? p.onSolidLight : p.onSolid,
    dot: p.hex,
  };
}
