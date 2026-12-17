import {
  decodeConnectHash,
  encodeConnectHash,
  localTodayDateStr,
  shouldShowDailyCloudPrompt,
} from './helpers.js';
import { createLocalStore } from './localStore.js';
import { computeSessionFingerprint } from './passwordCrypto.js';
import { createSupabaseStore, testSupabaseConnection } from './supabaseStore.js';

const CLOUD_CONFIG_KEY = 'taskchat_cloud_config_v1';
const CLOUD_AUTH_CACHE_KEY = 'taskchat_cloud_auth_cache_v1';
const CLOUD_LOCK_STATE_KEY = 'taskchat_cloud_lock_state_v1';
const SEEN_WELCOME_KEY = 'taskchat_seen_welcome_v1';
const LAST_PROMPT_DATE_KEY = 'taskchat_cloud_prompt_date_v1';
const SESSION_UNLOCK_KEY = 'taskchat_unlocked_fp_v1';

export function getLastCloudLockState() {
  try {
    const val = localStorage.getItem(CLOUD_LOCK_STATE_KEY);
    return val === 'locked' || val === 'open' ? val : null;
  } catch {
    return null;
  }
}

export function saveLastCloudLockState(hasLock) {
  try {
    if (hasLock === null || hasLock === undefined) {
      localStorage.removeItem(CLOUD_LOCK_STATE_KEY);
    } else {
      localStorage.setItem(CLOUD_LOCK_STATE_KEY, hasLock ? 'locked' : 'open');
    }
  } catch {
    // ignore storage failures
  }
}

export function getCachedCloudAuth() {
  try {
    const raw = localStorage.getItem(CLOUD_AUTH_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.password_hash ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCachedCloudAuth(rec) {
  try {
    if (!rec?.password_hash) {
      localStorage.removeItem(CLOUD_AUTH_CACHE_KEY);
    } else {
      localStorage.setItem(
        CLOUD_AUTH_CACHE_KEY,
        JSON.stringify({
          username: rec.username || 'owner',
          password_hash: rec.password_hash,
          hint: rec.hint || '',
        })
      );
    }
  } catch {
    // ignore storage failures
  }
}

export async function isSessionUnlocked(authRecord, isCloudMode = false, localStore = null) {
  if (!authRecord || !authRecord.password_hash) return true;
  if (!isCloudMode && authRecord.enc_salt && localStore) {
    // Local AES-256 encrypted IndexedDB requires the RAM encryption key
    return localStore.hasEncryptionKey();
  }
  const expectedFp = await computeSessionFingerprint(authRecord.password_hash);
  const ses = sessionStorage.getItem(SESSION_UNLOCK_KEY) || '';
  const per = localStorage.getItem(SESSION_UNLOCK_KEY) || '';
  return ses === expectedFp || per === expectedFp;
}

export async function markSessionUnlocked(authRecord, rememberDevice = false) {
  if (!authRecord || !authRecord.password_hash) return;
  const fp = await computeSessionFingerprint(authRecord.password_hash);
  sessionStorage.setItem(SESSION_UNLOCK_KEY, fp);
  if (rememberDevice) {
    localStorage.setItem(SESSION_UNLOCK_KEY, fp);
  } else {
    localStorage.removeItem(SESSION_UNLOCK_KEY);
  }
}

export function clearSessionUnlock() {
  sessionStorage.removeItem(SESSION_UNLOCK_KEY);
  localStorage.removeItem(SESSION_UNLOCK_KEY);
}

export function getSavedCloudConfig() {
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.url && parsed?.anonKey) {
      return {
        url: String(parsed.url).replace(/\/+$/, ''),
        anonKey: String(parsed.anonKey),
        bucket: String(parsed.bucket || 'taskchat-media'),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCloudConfig(config) {
  if (!config) {
    localStorage.removeItem(CLOUD_CONFIG_KEY);
  } else {
    localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(config));
  }
}

export function markCloudPromptHandled() {
  localStorage.setItem(SEEN_WELCOME_KEY, '1');
  localStorage.setItem(LAST_PROMPT_DATE_KEY, localTodayDateStr());
}

export function getInitialCloudPromptMode(isConnected) {
  return shouldShowDailyCloudPrompt({
    connected: Boolean(isConnected),
    seenWelcome: localStorage.getItem(SEEN_WELCOME_KEY) === '1',
    lastPromptDate: localStorage.getItem(LAST_PROMPT_DATE_KEY) || '',
    todayStr: localTodayDateStr(),
  });
}

export function extractSupabaseDashboardLinks(config) {
  if (!config?.url) return null;
  const m = config.url.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co/i);
  const ref = m ? m[1] : '';
  const bucket = config.bucket || 'taskchat-media';
  return {
    tableEditorUrl: ref
      ? `https://supabase.com/dashboard/project/${ref}/editor`
      : 'https://supabase.com/dashboard',
    storageUrl: ref
      ? `https://supabase.com/dashboard/project/${ref}/storage/buckets/${bucket}`
      : 'https://supabase.com/dashboard',
    sqlEditorUrl: ref
      ? `https://supabase.com/dashboard/project/${ref}/sql/new`
      : 'https://supabase.com/dashboard',
  };
}

export function buildPhonePairingUrl(config) {
  if (!config?.url || !config?.anonKey) return '';
  return `${window.location.origin}/${encodeConnectHash(config)}`;
}

export function createAppStoreManager() {
  const localStore = createLocalStore();
  let cloudConfig = null;
  let activeStore = localStore;

  // Auto-pair if opened via QR code hash (#connect=...) — require explicit user confirmation
  const hashConfig =
    typeof window !== 'undefined' ? decodeConnectHash(window.location.hash) : null;
  if (hashConfig) {
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch {
      // ignore
    }
    const existing = getSavedCloudConfig();
    const msg = existing
      ? `Replace your current Supabase Cloud connection with:\n\nURL: ${hashConfig.url}\nBucket: ${hashConfig.bucket}`
      : `Connect this device to Supabase Cloud?\n\nURL: ${hashConfig.url}\nBucket: ${hashConfig.bucket}`;
    if (window.confirm(msg)) {
      saveCloudConfig(hashConfig);
    }
  }

  cloudConfig = getSavedCloudConfig();
  if (cloudConfig) {
    activeStore = createSupabaseStore(cloudConfig);
  }

  return {
    getStore: () => activeStore,
    getLocalStore: () => localStore,
    getMode: () => activeStore.mode,
    getCloudConfig: () => cloudConfig,
    isConnectedToCloud: () => activeStore.mode === 'supabase',

    async connectToCloud({ url, anonKey, bucket = 'taskchat-media', migrateLocal = true }) {
      const cleanConfig = {
        url: String(url || '').trim().replace(/\/+$/, ''),
        anonKey: String(anonKey || '').trim(),
        bucket: String(bucket || 'taskchat-media').trim() || 'taskchat-media',
      };
      await testSupabaseConnection(cleanConfig);
      const nextCloud = createSupabaseStore(cleanConfig);
      if (migrateLocal) {
        await nextCloud.migrateLocalToCloud(localStore);
      }
      saveCloudConfig(cleanConfig);
      cloudConfig = cleanConfig;
      activeStore = nextCloud;
      markCloudPromptHandled();
      return cleanConfig;
    },

    disconnectCloud() {
      saveCloudConfig(null);
      saveCachedCloudAuth(null);
      saveLastCloudLockState(null);
      clearSessionUnlock();
      localStore.setEncryptionKey(null);
      cloudConfig = null;
      activeStore = localStore;
    },
  };
}
