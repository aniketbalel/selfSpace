import AsyncStorage from '@react-native-async-storage/async-storage';
import { isValidSupabaseUrl } from './helpers';
import {
  normalizeAccountGroups,
  normalizeCustomMoneyCategories,
  normalizeDefaultHubTab,
  normalizeExpenses,
  normalizeHubTabColors,
  normalizeHubTabOrder,
  normalizeLinkMetaMap,
  normalizeMoneyAccounts,
  normalizeMoneySubcategories,
  normalizeMoneyTags,
  normalizeSpendDailyNotes,
} from './superFeatures';
import type { WallpaperPrefs } from './types';

export const APP_PREFS_ID = 'wallpaper_prefs';
export const WALLPAPER_LOCAL_CACHE_KEY = 'taskchat_wallpaper_v1';

export interface WallpaperPreset {
  id: string;
  name: string;
  mode: 'auto' | 'dark' | 'light';
  darkBg: string;
  lightBg: string;
  showDoodle: boolean;
}

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  { id: 'default', name: 'Default', mode: 'auto', darkBg: '#0e1511', lightBg: '#eef6ee', showDoodle: true },
  { id: 'whatsapp-doodle', name: 'Doodle', mode: 'auto', darkBg: '#0e1d1c', lightBg: '#efeae2', showDoodle: true },
  { id: 'deep-forest', name: 'Deep Forest', mode: 'dark', darkBg: '#063329', lightBg: '#063329', showDoodle: true },
  { id: 'ocean-dusk', name: 'Ocean Dusk', mode: 'dark', darkBg: '#132a42', lightBg: '#132a42', showDoodle: true },
  { id: 'obsidian', name: 'AMOLED Dark', mode: 'dark', darkBg: '#040608', lightBg: '#040608', showDoodle: false },
  { id: 'midnight-plum', name: 'Midnight Plum', mode: 'dark', darkBg: '#1e132b', lightBg: '#1e132b', showDoodle: true },
  { id: 'classic-paper', name: 'Classic Paper', mode: 'light', darkBg: '#e5ddd1', lightBg: '#efeae2', showDoodle: true },
  { id: 'soft-mint', name: 'Soft Mint', mode: 'light', darkBg: '#cce8dc', lightBg: '#dff3ea', showDoodle: true },
  { id: 'morning-sky', name: 'Morning Sky', mode: 'light', darkBg: '#d2e4f4', lightBg: '#e2eef9', showDoodle: true },
];

export const DEFAULT_WALLPAPER_PREFS: WallpaperPrefs = {
  theme: 'dark',
  kind: 'default',
  presetId: 'default',
  storageKey: null,
  customUrl: null,
  dim: 0,
  hiddenCategoryIds: [],
  hiddenProjectIds: [],
  folderProjectIds: [],
  linkMeta: {},
  expenses: [],
  moneyAccounts: [],
  moneyAccountGroups: [],
  customMoneyCategories: [],
  moneySubcategories: {},
  moneyTags: [],
  spendDailyNotes: [],
  defaultCurrency: '₹',
  hubTabOrder: ['chats', 'saves', 'spend'],
  hubTabColors: { chats: 'emerald', saves: 'purple', spend: 'amber' },
  defaultHubTab: 'auto',
  updatedAt: '',
};

const SAFE_WALLPAPER_KEY_RE = /^wallpapers\/[a-zA-Z0-9._-]+$/;

export function isSafeWallpaperStorageKey(raw: unknown): raw is string {
  return typeof raw === 'string' && SAFE_WALLPAPER_KEY_RE.test(raw) && !raw.includes('..');
}

export function isSafeWallpaperUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || /["'()\\\s]/.test(trimmed)) return false;
  if (trimmed.startsWith('file://') || trimmed.startsWith('blob:')) return true;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' && isValidSupabaseUrl(u.origin);
  } catch {
    return false;
  }
}

export function clampWallpaperDim(dim: unknown): number {
  const n = Number(dim);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-0.75, Math.min(0.75, Math.round(n * 100) / 100));
}

export function normalizeHiddenCategoryIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of raw) {
    if (typeof id === 'string') {
      const clean = id.trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    }
  }
  return out;
}

export function normalizeWallpaperPrefs(raw: unknown): WallpaperPrefs {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
  const theme = src.theme === 'light' ? 'light' : 'dark';
  let kind: WallpaperPrefs['kind'] =
    src.kind === 'custom' || src.kind === 'preset' ? src.kind : 'default';
  const presetId = WALLPAPER_PRESETS.some((p) => p.id === src.presetId)
    ? String(src.presetId)
    : 'default';
  const storageKey = isSafeWallpaperStorageKey(src.storageKey) ? src.storageKey : null;
  const customUrl = isSafeWallpaperUrl(src.customUrl) ? src.customUrl : null;
  if (kind === 'custom' && !storageKey && !customUrl) {
    kind = presetId !== 'default' ? 'preset' : 'default';
  }
  return {
    theme,
    kind,
    presetId,
    storageKey,
    customUrl,
    dim: clampWallpaperDim(src.dim),
    hiddenCategoryIds: normalizeHiddenCategoryIds(src.hiddenCategoryIds),
    hiddenProjectIds: normalizeHiddenCategoryIds(src.hiddenProjectIds),
    folderProjectIds: normalizeHiddenCategoryIds(src.folderProjectIds),
    linkMeta: normalizeLinkMetaMap(src.linkMeta),
    expenses: normalizeExpenses(src.expenses),
    moneyAccounts: normalizeMoneyAccounts(src.moneyAccounts),
    moneyAccountGroups: normalizeAccountGroups(src.moneyAccountGroups),
    customMoneyCategories: normalizeCustomMoneyCategories(src.customMoneyCategories),
    moneySubcategories: normalizeMoneySubcategories(src.moneySubcategories),
    moneyTags: normalizeMoneyTags(src.moneyTags),
    spendDailyNotes: normalizeSpendDailyNotes(src.spendDailyNotes),
    defaultCurrency: src.defaultCurrency === '$' || src.defaultCurrency === '€' ? src.defaultCurrency : '₹',
    hubTabOrder: normalizeHubTabOrder(src.hubTabOrder),
    hubTabColors: normalizeHubTabColors(src.hubTabColors),
    defaultHubTab: normalizeDefaultHubTab(src.defaultHubTab),
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : '',
  };
}

export function serializeAppPrefsRow(prefs: Partial<WallpaperPrefs>) {
  const norm = normalizeWallpaperPrefs(prefs);
  const payload = {
    theme: norm.theme,
    kind: norm.kind,
    presetId: norm.presetId,
    storageKey: norm.storageKey,
    dim: norm.dim,
    hiddenCategoryIds: norm.hiddenCategoryIds,
    hiddenProjectIds: norm.hiddenProjectIds,
    folderProjectIds: norm.folderProjectIds,
    linkMeta: norm.linkMeta || {},
    expenses: norm.expenses || [],
    moneyAccounts: norm.moneyAccounts || [],
    moneyAccountGroups: norm.moneyAccountGroups || [],
    customMoneyCategories: norm.customMoneyCategories || [],
    moneySubcategories: norm.moneySubcategories || {},
    moneyTags: norm.moneyTags || [],
    spendDailyNotes: norm.spendDailyNotes || [],
    defaultCurrency: norm.defaultCurrency || '₹',
    hubTabOrder: norm.hubTabOrder,
    hubTabColors: norm.hubTabColors,
    defaultHubTab: norm.defaultHubTab,
    updatedAt: norm.updatedAt || new Date().toISOString(),
  };
  return {
    id: APP_PREFS_ID,
    username: 'prefs',
    password_hash: JSON.stringify(payload),
    hint: 'theme-wallpaper',
    updated_at: payload.updatedAt,
  };
}

export function parseAppPrefsRow(row?: { password_hash?: string; updated_at?: string } | null): WallpaperPrefs | null {
  if (!row?.password_hash) return null;
  try {
    const parsed = JSON.parse(row.password_hash);
    return normalizeWallpaperPrefs({
      ...parsed,
      updatedAt: parsed?.updatedAt || row.updated_at || '',
    });
  } catch {
    return null;
  }
}

export async function loadCachedWallpaperPrefs(): Promise<WallpaperPrefs | null> {
  try {
    const raw = await AsyncStorage.getItem(WALLPAPER_LOCAL_CACHE_KEY);
    if (!raw) return null;
    return normalizeWallpaperPrefs(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function saveCachedWallpaperPrefs(prefs: Partial<WallpaperPrefs>): Promise<void> {
  try {
    const norm = normalizeWallpaperPrefs(prefs);
    await AsyncStorage.setItem(
      WALLPAPER_LOCAL_CACHE_KEY,
      JSON.stringify({
        theme: norm.theme,
        kind: norm.kind,
        presetId: norm.presetId,
        storageKey: norm.storageKey,
        customUrl: norm.customUrl && norm.customUrl.startsWith('https://') ? norm.customUrl : null,
        dim: norm.dim,
        hiddenCategoryIds: norm.hiddenCategoryIds,
        hiddenProjectIds: norm.hiddenProjectIds,
        folderProjectIds: norm.folderProjectIds,
        linkMeta: norm.linkMeta || {},
        expenses: norm.expenses || [],
        moneyAccounts: norm.moneyAccounts || [],
        moneyAccountGroups: norm.moneyAccountGroups || [],
        customMoneyCategories: norm.customMoneyCategories || [],
        moneySubcategories: norm.moneySubcategories || {},
        moneyTags: norm.moneyTags || [],
        spendDailyNotes: norm.spendDailyNotes || [],
        defaultCurrency: norm.defaultCurrency || '₹',
        hubTabOrder: norm.hubTabOrder,
        hubTabColors: norm.hubTabColors,
        defaultHubTab: norm.defaultHubTab,
        updatedAt: norm.updatedAt,
      })
    );
  } catch {
    // ignore
  }
}

const PREFS_PENDING_SYNC_KEY = 'taskchat_prefs_pending_sync_v1';

export async function isPrefsPendingSync(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(PREFS_PENDING_SYNC_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function setPrefsPendingSync(pending: boolean): Promise<void> {
  try {
    if (pending) {
      await AsyncStorage.setItem(PREFS_PENDING_SYNC_KEY, '1');
    } else {
      await AsyncStorage.removeItem(PREFS_PENDING_SYNC_KEY);
    }
  } catch {
    // ignore
  }
}
