import { isValidSupabaseUrl } from './helpers.js';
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
} from './superFeatures.js';

export const APP_PREFS_ID = 'wallpaper_prefs';
export const WALLPAPER_LOCAL_CACHE_KEY = 'taskchat_wallpaper_v1';

const SAFE_WALLPAPER_KEY_RE = /^wallpapers\/[a-zA-Z0-9._-]+$/;
const UNSAFE_CSS_URL_CHARS_RE = /["'()\\\s\u0000-\u001f\u007f]/;

export function isSafeWallpaperStorageKey(key) {
  if (typeof key !== 'string' || !key) return false;
  if (key.includes('..')) return false;
  return SAFE_WALLPAPER_KEY_RE.test(key);
}

export function isSafeWallpaperUrl(url) {
  if (typeof url !== 'string' || !url) return false;
  if (UNSAFE_CSS_URL_CHARS_RE.test(url)) return false;
  try {
    const u = new URL(url);
    if (u.protocol === 'blob:') return true;
    if (u.protocol === 'https:') {
      if (u.username || u.password || u.port) return false;
      return isValidSupabaseUrl(u.origin);
    }
    return false;
  } catch {
    return false;
  }
}

// Subtle crisp WhatsApp-style SVG vector doodle tile encoded inline for offline & APK reliability
const DOODLE_SVG_DARK = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180" fill="none" stroke="rgba(255,255,255,0.065)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 28h24a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H31l-7 6v-6h-2a6 6 0 0 1-6-6V34a6 6 0 0 1 6-6z"/><path d="M118 22l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z"/><circle cx="78" cy="74" r="10"/><path d="M78 68v6l4 3"/><path d="M136 86v18m-6-12v6m12-8v10"/><rect x="26" y="106" width="24" height="20" rx="5"/><path d="M32 116l4 4 8-8"/><path d="M98 128a14 14 0 0 1 22-4"/><circle cx="152" cy="144" r="8"/><path d="M62 152h22"/></svg>`
);

const DOODLE_SVG_LIGHT = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180" fill="none" stroke="rgba(17,27,33,0.075)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 28h24a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H31l-7 6v-6h-2a6 6 0 0 1-6-6V34a6 6 0 0 1 6-6z"/><path d="M118 22l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z"/><circle cx="78" cy="74" r="10"/><path d="M78 68v6l4 3"/><path d="M136 86v18m-6-12v6m12-8v10"/><rect x="26" y="106" width="24" height="20" rx="5"/><path d="M32 116l4 4 8-8"/><path d="M98 128a14 14 0 0 1 22-4"/><circle cx="152" cy="144" r="8"/><path d="M62 152h22"/></svg>`
);

export const WALLPAPER_PRESETS = [
  {
    id: 'default',
    name: 'Default',
    mode: 'auto',
    previewBg: 'linear-gradient(135deg, #0b141a 0%, #112622 100%)',
    darkStyle: null,
    lightStyle: null,
  },
  {
    id: 'whatsapp-doodle',
    name: 'Doodle',
    mode: 'auto',
    previewBg: `url("data:image/svg+xml,${DOODLE_SVG_DARK}"), linear-gradient(160deg, #0b141a 0%, #0e1d1c 100%)`,
    darkStyle: {
      backgroundColor: '#0b141a',
      backgroundImage: `url("data:image/svg+xml,${DOODLE_SVG_DARK}")`,
      backgroundSize: '180px 180px',
      backgroundRepeat: 'repeat',
    },
    lightStyle: {
      backgroundColor: '#efeae2',
      backgroundImage: `url("data:image/svg+xml,${DOODLE_SVG_LIGHT}")`,
      backgroundSize: '180px 180px',
      backgroundRepeat: 'repeat',
    },
  },
  {
    id: 'deep-forest',
    name: 'Deep Forest',
    mode: 'dark',
    previewBg: 'radial-gradient(circle at 20% 20%, #064e3b 0%, #08201b 55%, #061013 100%)',
    darkStyle: {
      backgroundImage: `url("data:image/svg+xml,${DOODLE_SVG_DARK}"), radial-gradient(circle at 20% 20%, #064e3b 0%, #08201b 55%, #061013 100%)`,
      backgroundSize: '180px 180px, cover',
    },
  },
  {
    id: 'ocean-dusk',
    name: 'Ocean Dusk',
    mode: 'dark',
    previewBg: 'linear-gradient(150deg, #0f172a 0%, #132a42 52%, #0b141a 100%)',
    darkStyle: {
      backgroundImage: `url("data:image/svg+xml,${DOODLE_SVG_DARK}"), linear-gradient(150deg, #0f172a 0%, #132a42 52%, #0b141a 100%)`,
      backgroundSize: '180px 180px, cover',
    },
  },
  {
    id: 'obsidian',
    name: 'AMOLED Dark',
    mode: 'dark',
    previewBg: '#040608',
    darkStyle: {
      backgroundColor: '#040608',
      backgroundImage: 'none',
    },
  },
  {
    id: 'midnight-plum',
    name: 'Midnight Plum',
    mode: 'dark',
    previewBg: 'linear-gradient(145deg, #1e132b 0%, #151828 55%, #0b141a 100%)',
    darkStyle: {
      backgroundImage: `url("data:image/svg+xml,${DOODLE_SVG_DARK}"), linear-gradient(145deg, #1e132b 0%, #151828 55%, #0b141a 100%)`,
      backgroundSize: '180px 180px, cover',
    },
  },
  {
    id: 'classic-paper',
    name: 'Classic Paper',
    mode: 'light',
    previewBg: 'linear-gradient(145deg, #efeae2 0%, #e5ddd1 100%)',
    lightStyle: {
      backgroundColor: '#efeae2',
      backgroundImage: `url("data:image/svg+xml,${DOODLE_SVG_LIGHT}")`,
      backgroundSize: '180px 180px',
    },
    darkStyle: {
      backgroundColor: '#efeae2',
      backgroundImage: `url("data:image/svg+xml,${DOODLE_SVG_LIGHT}")`,
      backgroundSize: '180px 180px',
    },
  },
  {
    id: 'soft-mint',
    name: 'Soft Mint',
    mode: 'light',
    previewBg: 'linear-gradient(145deg, #dff3ea 0%, #cce8dc 100%)',
    lightStyle: {
      backgroundImage: `url("data:image/svg+xml,${DOODLE_SVG_LIGHT}"), linear-gradient(145deg, #dff3ea 0%, #cce8dc 100%)`,
      backgroundSize: '180px 180px, cover',
    },
    darkStyle: {
      backgroundImage: `url("data:image/svg+xml,${DOODLE_SVG_LIGHT}"), linear-gradient(145deg, #dff3ea 0%, #cce8dc 100%)`,
      backgroundSize: '180px 180px, cover',
    },
  },
  {
    id: 'morning-sky',
    name: 'Morning Sky',
    mode: 'light',
    previewBg: 'linear-gradient(145deg, #e2eef9 0%, #d2e4f4 100%)',
    lightStyle: {
      backgroundImage: `url("data:image/svg+xml,${DOODLE_SVG_LIGHT}"), linear-gradient(145deg, #e2eef9 0%, #d2e4f4 100%)`,
      backgroundSize: '180px 180px, cover',
    },
    darkStyle: {
      backgroundImage: `url("data:image/svg+xml,${DOODLE_SVG_LIGHT}"), linear-gradient(145deg, #e2eef9 0%, #d2e4f4 100%)`,
      backgroundSize: '180px 180px, cover',
    },
  },
];

export const DEFAULT_WALLPAPER_PREFS = {
  theme: 'dark',
  kind: 'default', // 'default' | 'preset' | 'custom'
  presetId: 'default',
  storageKey: null,
  customUrl: null,
  dim: 0, // -0.75 (darken) .. 0 .. +0.75 (lighten)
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

export function normalizeHiddenCategoryIds(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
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

export function clampWallpaperDim(dim) {
  const n = Number(dim);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-0.75, Math.min(0.75, Math.round(n * 100) / 100));
}

export function normalizeWallpaperPrefs(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const theme = src.theme === 'light' ? 'light' : 'dark';
  let kind = src.kind === 'custom' || src.kind === 'preset' ? src.kind : 'default';
  const presetId = WALLPAPER_PRESETS.some((p) => p.id === src.presetId)
    ? src.presetId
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

export function serializeAppPrefsRow(prefs) {
  const norm = normalizeWallpaperPrefs(prefs);
  // Persist portable fields (object blob URLs are resolved per-device from storageKey)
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

export function parseAppPrefsRow(row) {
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

export function computeWallpaperLayers(prefs, resolvedTheme = 'dark') {
  const norm = normalizeWallpaperPrefs(prefs);
  const effectiveTheme = resolvedTheme === 'light' ? 'light' : 'dark';
  let useDefaultPattern = false;
  let backgroundStyle = {};

  if (norm.kind === 'custom' && isSafeWallpaperUrl(norm.customUrl)) {
    backgroundStyle = {
      backgroundImage: `url("${norm.customUrl}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
    };
  } else if (norm.kind === 'preset' && norm.presetId !== 'default') {
    const preset = WALLPAPER_PRESETS.find((p) => p.id === norm.presetId);
    const presetStyle =
      effectiveTheme === 'light'
        ? preset?.lightStyle || preset?.darkStyle
        : preset?.darkStyle || preset?.lightStyle;
    if (presetStyle) {
      backgroundStyle = { ...presetStyle };
    } else {
      useDefaultPattern = true;
    }
  } else {
    useDefaultPattern = true;
  }

  let scrimStyle = null;
  if (norm.dim < 0) {
    scrimStyle = {
      backgroundColor: `rgba(11, 20, 26, ${Math.abs(norm.dim)})`,
    };
  } else if (norm.dim > 0) {
    scrimStyle = {
      backgroundColor: `rgba(248, 250, 252, ${norm.dim})`,
    };
  }

  return {
    useDefaultPattern,
    backgroundStyle,
    scrimStyle,
  };
}

export function loadCachedWallpaperPrefs() {
  try {
    const raw = localStorage.getItem(WALLPAPER_LOCAL_CACHE_KEY);
    if (!raw) return null;
    return normalizeWallpaperPrefs(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveCachedWallpaperPrefs(prefs) {
  try {
    const norm = normalizeWallpaperPrefs(prefs);
    localStorage.setItem(
      WALLPAPER_LOCAL_CACHE_KEY,
      JSON.stringify({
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
        updatedAt: norm.updatedAt,
      })
    );
  } catch {
    // ignore storage errors
  }
}

const PREFS_PENDING_SYNC_KEY = 'taskchat_prefs_pending_sync_v1';

export function isPrefsPendingSync() {
  try {
    return localStorage.getItem(PREFS_PENDING_SYNC_KEY) === '1';
  } catch {
    return false;
  }
}

export function setPrefsPendingSync(pending) {
  try {
    if (pending) {
      localStorage.setItem(PREFS_PENDING_SYNC_KEY, '1');
    } else {
      localStorage.removeItem(PREFS_PENDING_SYNC_KEY);
    }
  } catch {
    // ignore storage errors
  }
}
