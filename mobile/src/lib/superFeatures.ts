import AsyncStorage from '@react-native-async-storage/async-storage';

// Zero Supabase Storage usage: fetched thumbnails & titles are cached ONLY on-device.

export type BookmarkTagId = 'to_buy' | 'to_watch' | 'bought' | 'watched';
export type MoneyTxType = 'expense' | 'income' | 'transfer';
export type AccountType = 'bank' | 'cash' | 'wallet' | 'card';
export type CurrencySymbol = '₹' | '$' | '€';

export interface LinkMeta {
  tag?: BookmarkTagId;
  price?: string;
}

export interface LinkPreview {
  url: string;
  domain: string;
  site: 'youtube' | 'instagram' | 'amazon' | 'flipkart' | 'shopping' | 'web';
  label: string;
  badgeColor: string;
  title: string;
  thumbnailUrl: string | null;
  author?: string;
  ts?: number;
}

export interface MoneyAccountGroup {
  id: string;
  name: string;
  icon: string;
  color: string;
  isDefault?: boolean;
}

export interface MoneyAccount {
  id: string;
  name: string;
  icon: string;
  color: string;
  type: AccountType;
  groupId?: string;
  openingBalance: number;
}

export interface MoneyCategory {
  id: string;
  label: string;
  emoji: string;
  color: string;
  kind: 'expense' | 'income';
}

export interface ExpenseEntry {
  id: string;
  type?: MoneyTxType;
  title: string;
  amount: number;
  currency: CurrencySymbol;
  category: string;
  subcategory?: string;
  accountId?: string;
  toAccountId?: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  createdAt: string;
  fromMessageId?: string;
  projectName?: string;
}

export const BOOKMARK_TAGS: { id: BookmarkTagId; label: string; color: string; bg: string }[] = [
  { id: 'to_buy', label: 'To Buy', color: '#f59e0b', bg: 'rgba(245,158,11,0.16)' },
  { id: 'to_watch', label: 'To Watch', color: '#38bdf8', bg: 'rgba(56,189,248,0.16)' },
  { id: 'bought', label: 'Bought', color: '#10b981', bg: 'rgba(16,185,129,0.16)' },
  { id: 'watched', label: 'Watched', color: '#a78bfa', bg: 'rgba(167,139,250,0.16)' },
];

export const BOOKMARK_TAG_MAP = Object.fromEntries(BOOKMARK_TAGS.map((t) => [t.id, t])) as Record<
  BookmarkTagId,
  (typeof BOOKMARK_TAGS)[number]
>;

export const EXPENSE_CATEGORIES: MoneyCategory[] = [
  { id: 'food', label: 'Food', emoji: '🍔', color: '#f59e0b', kind: 'expense' },
  { id: 'travel', label: 'Travel', emoji: '🚗', color: '#38bdf8', kind: 'expense' },
  { id: 'shopping', label: 'Shopping', emoji: '🛍️', color: '#ec4899', kind: 'expense' },
  { id: 'bills', label: 'Bills', emoji: '🧾', color: '#a78bfa', kind: 'expense' },
  { id: 'health', label: 'Health', emoji: '💊', color: '#10b981', kind: 'expense' },
  { id: 'other', label: 'Other', emoji: '💸', color: '#94a3b8', kind: 'expense' },
];

export const INCOME_CATEGORIES: MoneyCategory[] = [
  { id: 'salary', label: 'Salary', emoji: '💼', color: '#10b981', kind: 'income' },
  { id: 'freelance', label: 'Freelance', emoji: '💻', color: '#38bdf8', kind: 'income' },
  { id: 'business', label: 'Business', emoji: '📈', color: '#f59e0b', kind: 'income' },
  { id: 'cashback', label: 'Refund / Cashback', emoji: '🎁', color: '#ec4899', kind: 'income' },
  { id: 'income_other', label: 'Other Income', emoji: '💰', color: '#22c55e', kind: 'income' },
];

export const ACCOUNT_TYPES: { id: AccountType; label: string; emoji: string; color: string }[] = [
  { id: 'bank', label: 'Bank', emoji: '🏦', color: '#38bdf8' },
  { id: 'cash', label: 'Cash', emoji: '💵', color: '#10b981' },
  { id: 'wallet', label: 'UPI / Wallet', emoji: '📱', color: '#a78bfa' },
  { id: 'card', label: 'Credit Card', emoji: '💳', color: '#f59e0b' },
];

export const DEFAULT_ACCOUNT_GROUPS: MoneyAccountGroup[] = [
  { id: 'bank', name: 'Bank Accounts', icon: '🏦', color: '#38bdf8', isDefault: true },
  { id: 'card', name: 'Credit Cards', icon: '💳', color: '#f59e0b', isDefault: true },
  { id: 'cash', name: 'Cash & Wallets', icon: '💵', color: '#10b981', isDefault: true },
  { id: 'other', name: 'Other', icon: '📦', color: '#94a3b8', isDefault: true },
];

export const ACCOUNT_GROUP_COLORS = ['#38bdf8', '#10b981', '#f59e0b', '#a78bfa', '#ec4899', '#94a3b8'];

export function defaultGroupIdForAccountType(type?: AccountType | string): string {
  if (type === 'bank') return 'bank';
  if (type === 'card') return 'card';
  if (type === 'cash' || type === 'wallet') return 'cash';
  return 'other';
}

export function normalizeAccountGroups(raw: unknown): MoneyAccountGroup[] {
  if (!Array.isArray(raw)) return [];
  const defaultIds = new Set(DEFAULT_ACCOUNT_GROUPS.map((g) => g.id));
  const seen = new Set<string>();
  const out: MoneyAccountGroup[] = [];
  for (const g of raw as any[]) {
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

export function getAllAccountGroups(customGroups: MoneyAccountGroup[] = []): MoneyAccountGroup[] {
  return [...DEFAULT_ACCOUNT_GROUPS, ...(Array.isArray(customGroups) ? customGroups : [])];
}

export function resolveAccountGroupId(
  account: Pick<MoneyAccount, 'type' | 'groupId'>,
  customGroups: MoneyAccountGroup[] = []
): string {
  const validIds = new Set(getAllAccountGroups(customGroups).map((g) => g.id));
  if (account?.groupId && validIds.has(account.groupId)) return account.groupId;
  return defaultGroupIdForAccountType(account?.type);
}

export function groupMoneyAccounts(
  accounts: MoneyAccount[] = [],
  customGroups: MoneyAccountGroup[] = [],
  balances: Record<string, number> = {}
): { group: MoneyAccountGroup; accounts: MoneyAccount[]; totalBalance: number }[] {
  const allGroups = getAllAccountGroups(customGroups);
  const buckets = new Map<string, { group: MoneyAccountGroup; accounts: MoneyAccount[]; totalBalance: number }>(
    allGroups.map((g) => [g.id, { group: g, accounts: [], totalBalance: 0 }])
  );
  for (const acc of Array.isArray(accounts) ? accounts : []) {
    const gid = resolveAccountGroupId(acc, customGroups);
    const bucket = buckets.get(gid) || buckets.get('other');
    if (bucket) {
      bucket.accounts.push(acc);
      bucket.totalBalance += Number(balances[acc.id] ?? acc.openingBalance ?? 0) || 0;
    }
  }
  return allGroups
    .map((g) => buckets.get(g.id))
    .filter((b): b is { group: MoneyAccountGroup; accounts: MoneyAccount[]; totalBalance: number } => Boolean(b));
}

export const CURRENCIES: CurrencySymbol[] = ['₹', '$', '€'];

const URL_RE = /https?:\/\/[^\s<>"')]+/gi;
const LINK_PREVIEW_CACHE_KEY = 'taskchat_link_preview_cache_v1';
const LINK_PREVIEW_TTL_MS = 1000 * 60 * 60 * 24 * 14;

export function extractFirstUrl(text?: string | null): string | null {
  if (!text || typeof text !== 'string') return null;
  const match = text.match(URL_RE);
  if (!match || !match[0]) return null;
  return match[0].replace(/[.,;:!?)]+$/, '');
}

export function extractYouTubeId(rawUrl?: string | null): string | null {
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

export function classifyUrl(rawUrl: string): LinkPreview & { defaultTag: BookmarkTagId | null } {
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
      title: '',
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
      title: '',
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
      title: '',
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
      title: '',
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
      title: '',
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
      title: '',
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
    title: '',
    thumbnailUrl: null,
    defaultTag: null,
  };
}

let memoryPreviewCache: Record<string, LinkPreview> | null = null;

async function ensurePreviewCacheLoaded(): Promise<Record<string, LinkPreview>> {
  if (memoryPreviewCache) return memoryPreviewCache;
  try {
    const raw = await AsyncStorage.getItem(LINK_PREVIEW_CACHE_KEY);
    memoryPreviewCache = raw ? (JSON.parse(raw) as Record<string, LinkPreview>) : {};
  } catch {
    memoryPreviewCache = {};
  }
  return memoryPreviewCache;
}

async function persistPreviewCache(map: Record<string, LinkPreview>) {
  const keys = Object.keys(map);
  if (keys.length > 250) {
    const trimmed: Record<string, LinkPreview> = {};
    for (const k of keys.slice(-200)) trimmed[k] = map[k];
    memoryPreviewCache = trimmed;
  } else {
    memoryPreviewCache = map;
  }
  try {
    await AsyncStorage.setItem(LINK_PREVIEW_CACHE_KEY, JSON.stringify(memoryPreviewCache));
  } catch {
    // ignore
  }
}

export function getCachedLinkPreviewSync(rawUrl?: string | null): LinkPreview | null {
  if (!rawUrl || !memoryPreviewCache) return null;
  const hit = memoryPreviewCache[rawUrl];
  if (!hit) return null;
  if (hit.ts && Date.now() - hit.ts > LINK_PREVIEW_TTL_MS) return null;
  return hit;
}

export async function warmLinkPreviewCache(): Promise<Record<string, LinkPreview>> {
  return ensurePreviewCacheLoaded();
}

export async function fetchLinkPreview(rawUrl: string): Promise<LinkPreview> {
  const info = classifyUrl(rawUrl);
  const cache = await ensurePreviewCacheLoaded();
  const hit = cache[rawUrl];
  if (hit && hit.ts && Date.now() - hit.ts < LINK_PREVIEW_TTL_MS) {
    return hit;
  }
  const base: LinkPreview = {
    url: info.url,
    domain: info.domain,
    site: info.site,
    label: info.label,
    badgeColor: info.badgeColor,
    title: '',
    thumbnailUrl: info.thumbnailUrl,
    author: '',
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(rawUrl)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as Record<string, any>;
      if (json && !json.error) {
        const merged: LinkPreview = {
          ...base,
          title: typeof json.title === 'string' ? json.title.trim() : '',
          thumbnailUrl:
            typeof json.thumbnail_url === 'string' && json.thumbnail_url.startsWith('https://')
              ? json.thumbnail_url
              : base.thumbnailUrl,
          author: typeof json.author_name === 'string' ? json.author_name.trim() : '',
          ts: Date.now(),
        };
        cache[rawUrl] = merged;
        await persistPreviewCache(cache);
        return merged;
      }
    }
  } catch {
    // offline or unreachable
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(rawUrl, {
      signal: controller.signal,
      headers: { Accept: 'text/html' },
    });
    clearTimeout(timer);
    if (res.ok) {
      const html = (await res.text()).slice(0, 60000);
      const ogTitleMatch =
        html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
        html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i) ||
        html.match(/<title[^>]*>([^<]+)<\/title>/i);
      const ogImageMatch =
        html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
        html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
      const title = ogTitleMatch?.[1]
        ? ogTitleMatch[1].replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').trim().slice(0, 140)
        : '';
      const rawImg = ogImageMatch?.[1]?.trim() || '';
      const thumbnailUrl = rawImg.startsWith('https://') ? rawImg : base.thumbnailUrl;
      if (title || thumbnailUrl) {
        const merged: LinkPreview = { ...base, title, thumbnailUrl, ts: Date.now() };
        cache[rawUrl] = merged;
        await persistPreviewCache(cache);
        return merged;
      }
    }
  } catch {
    // ignore offline/bot-gated pages
  }

  const saved: LinkPreview = { ...base, ts: Date.now() };
  cache[rawUrl] = saved;
  await persistPreviewCache(cache);
  return saved;
}

export function normalizeLinkMetaMap(raw: unknown): Record<string, LinkMeta> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const validTags = new Set<string>(BOOKMARK_TAGS.map((t) => t.id));
  const out: Record<string, LinkMeta> = {};
  for (const [msgId, val] of Object.entries(raw as Record<string, any>).slice(-300)) {
    if (!msgId || !val || typeof val !== 'object') continue;
    const tag = typeof val.tag === 'string' && validTags.has(val.tag) ? (val.tag as BookmarkTagId) : undefined;
    const price = typeof val.price === 'string' ? val.price.trim().slice(0, 24) : undefined;
    if (tag || price) {
      out[String(msgId)] = { ...(tag ? { tag } : {}), ...(price ? { price } : {}) };
    }
  }
  return out;
}

export function todayDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function normalizeMoneyAccounts(raw: unknown): MoneyAccount[] {
  if (!Array.isArray(raw)) return [];
  const validTypes = new Set<string>(['bank', 'cash', 'wallet', 'card']);
  return raw
    .filter((a: any) => a && typeof a === 'object' && a.id && a.name)
    .slice(-50)
    .map((a: any) => ({
      id: String(a.id),
      name: String(a.name).trim().slice(0, 40),
      icon: typeof a.icon === 'string' && a.icon ? a.icon.slice(0, 8) : '🏦',
      color: typeof a.color === 'string' && a.color ? a.color : '#38bdf8',
      type: (validTypes.has(a.type) ? a.type : 'bank') as AccountType,
      ...(typeof a.groupId === 'string' && a.groupId.trim() ? { groupId: a.groupId.trim() } : {}),
      openingBalance: Number.isFinite(Number(a.openingBalance))
        ? Math.round(Number(a.openingBalance) * 100) / 100
        : 0,
    }));
}

export function normalizeCustomMoneyCategories(raw: unknown): MoneyCategory[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c: any) => c && typeof c === 'object' && c.id && c.label)
    .slice(-60)
    .map((c: any) => ({
      id: String(c.id),
      label: String(c.label).trim().slice(0, 28),
      emoji: typeof c.emoji === 'string' && c.emoji ? c.emoji.slice(0, 8) : '🏷️',
      color: typeof c.color === 'string' && c.color ? c.color : '#10b981',
      kind: c.kind === 'income' ? 'income' : 'expense',
    }));
}

export function getAllMoneyCategories(
  customCats: MoneyCategory[] = [],
  kind: 'expense' | 'income' = 'expense'
): MoneyCategory[] {
  const defaults = kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const custom = (Array.isArray(customCats) ? customCats : []).filter((c) => c.kind === kind);
  return [...defaults, ...custom];
}

export function getMoneyCategoryMeta(catId: string, customCats: MoneyCategory[] = []): MoneyCategory {
  const all = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES, ...(Array.isArray(customCats) ? customCats : [])];
  return all.find((c) => c.id === catId) || EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
}

export function computeAccountBalances(
  accounts: MoneyAccount[] = [],
  entries: ExpenseEntry[] = []
): Record<string, number> {
  const map: Record<string, number> = {};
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

export function guessExpenseCategory(text = ''): string {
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

export function parseExpenseFromText(
  text?: string | null,
  fallbackDate?: string | null,
  defaultCurrency: CurrencySymbol = '₹'
): Omit<ExpenseEntry, 'id' | 'createdAt'> | null {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  const match = trimmed.match(EXPENSE_AMOUNT_RE);
  if (!match) return null;
  const rawNum = (match[2] || match[3] || '').replace(/,/g, '');
  const amount = Number(rawNum);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) return null;
  const rawSym = (match[1] || '').toLowerCase();
  let currency: CurrencySymbol = defaultCurrency;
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

export function normalizeMoneySubcategories(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, string[]> = {};
  for (const [catId, list] of Object.entries(raw as Record<string, unknown>)) {
    const cleanCat = String(catId || '').trim();
    if (!cleanCat || !Array.isArray(list)) continue;
    const seen = new Set<string>();
    const cleaned: string[] = [];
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

export function nowTimeKey(d = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDisplayTime12h(hhmm?: string | null, fallbackIso?: string | null): string {
  let h: number | null = null;
  let m: number | null = null;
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

export function normalizeExpenses(raw: unknown): ExpenseEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((e: any) => e && typeof e === 'object' && e.id && Number(e.amount) > 0)
    .slice(-500)
    .map((e: any) => ({
      id: String(e.id),
      type: (e.type === 'income' || e.type === 'transfer' ? e.type : 'expense') as MoneyTxType,
      title: String(
        e.title || (e.type === 'income' ? 'Income' : e.type === 'transfer' ? 'Transfer' : 'Expense')
      )
        .trim()
        .slice(0, 80),
      amount: Math.round(Number(e.amount) * 100) / 100,
      currency: (e.currency === '$' || e.currency === '€' ? e.currency : '₹') as CurrencySymbol,
      category:
        typeof e.category === 'string' && e.category
          ? e.category
          : e.type === 'income'
            ? 'income_other'
            : 'other',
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

export function formatMoney(amount: number, currency: CurrencySymbol = '₹'): string {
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

export function shiftMonthKey(monthKey: string, delta = 0): string {
  const m = String(monthKey || todayDateKey().slice(0, 7)).match(/^(\d{4})-(\d{2})$/);
  const baseYear = m ? Number(m[1]) : new Date().getFullYear();
  const baseMonth = m ? Number(m[2]) - 1 : new Date().getMonth();
  const d = new Date(baseYear, baseMonth + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const m = String(monthKey || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return monthKey;
  const idx = Number(m[2]) - 1;
  return `${FULL_MONTH_NAMES[idx] || m[2]} ${m[1]}`;
}

export function formatDateGroupLabel(dateKey: string, todayKey = todayDateKey()): string {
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

export function evaluateCalcExpression(raw: string): number | null {
  if (!raw || typeof raw !== 'string') return null;
  let expr = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\s+/g, '')
    .replace(/,/g, '');
  if (!expr) return null;
  expr = expr.replace(/[+\-*/]+$/, '');
  if (!expr || !/^[0-9.+\-*/%]+$/.test(expr)) return null;

  type Token = string | { val: number; pct: boolean };
  const tokens: Token[] = [];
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

  const resolved: (string | number)[] = [];
  for (const tok of tokens) {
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

  const pass1: (string | number)[] = [resolved[0]];
  for (let t = 1; t < resolved.length; t += 2) {
    const op = resolved[t];
    const rhs = resolved[t + 1];
    if (typeof rhs !== 'number' || typeof pass1[pass1.length - 1] !== 'number') return null;
    if (op === '*') {
      pass1[pass1.length - 1] = (pass1[pass1.length - 1] as number) * rhs;
    } else if (op === '/') {
      if (rhs === 0) return null;
      pass1[pass1.length - 1] = (pass1[pass1.length - 1] as number) / rhs;
    } else {
      pass1.push(op, rhs);
    }
  }

  let acc = Number(pass1[0]);
  for (let t = 1; t < pass1.length; t += 2) {
    const op = pass1[t];
    const rhs = Number(pass1[t + 1]);
    if (op === '+') acc += rhs;
    else if (op === '-') acc -= rhs;
  }

  if (!Number.isFinite(acc)) return null;
  return Math.round(acc * 100) / 100;
}
