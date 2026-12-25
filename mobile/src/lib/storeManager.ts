import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  localTodayDateStr,
  shouldShowDailyCloudPrompt,
} from './helpers';
import { createLocalStore, type LocalTaskChatStore } from './localStore';
import { computeSessionFingerprint } from './passwordCrypto';
import { createSupabaseStore, testSupabaseConnection } from './supabaseStore';
import type { AppAuthRecord, CloudConfig, TaskChatStore } from './types';

export const CLOUD_CONFIG_KEY = 'taskchat_cloud_config_v1';
export const CLOUD_AUTH_CACHE_KEY = 'taskchat_cloud_auth_cache_v1';
export const CLOUD_LOCK_STATE_KEY = 'taskchat_cloud_lock_state_v1';
export const SESSION_UNLOCK_KEY = 'taskchat_unlocked_fp_v1';
export const SEEN_WELCOME_KEY = 'taskchat_seen_welcome_v1';
export const LAST_PROMPT_DATE_KEY = 'taskchat_cloud_prompt_date_v1';

export async function getLastCloudLockState(): Promise<'locked' | 'open' | null> {
  try {
    const val = await AsyncStorage.getItem(CLOUD_LOCK_STATE_KEY);
    return val === 'locked' || val === 'open' ? val : null;
  } catch {
    return null;
  }
}

export async function saveLastCloudLockState(hasLock: boolean | null | undefined): Promise<void> {
  try {
    if (hasLock === null || hasLock === undefined) {
      await AsyncStorage.removeItem(CLOUD_LOCK_STATE_KEY);
    } else {
      await AsyncStorage.setItem(CLOUD_LOCK_STATE_KEY, hasLock ? 'locked' : 'open');
    }
  } catch {
    // ignore
  }
}

export async function getCachedCloudAuth(): Promise<AppAuthRecord | null> {
  try {
    const raw = await AsyncStorage.getItem(CLOUD_AUTH_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.password_hash ? (parsed as AppAuthRecord) : null;
  } catch {
    return null;
  }
}

export async function saveCachedCloudAuth(rec: AppAuthRecord | null | undefined): Promise<void> {
  try {
    if (!rec?.password_hash) {
      await AsyncStorage.removeItem(CLOUD_AUTH_CACHE_KEY);
    } else {
      await AsyncStorage.setItem(
        CLOUD_AUTH_CACHE_KEY,
        JSON.stringify({
          username: rec.username || 'owner',
          password_hash: rec.password_hash,
          hint: rec.hint || '',
        })
      );
    }
  } catch {
    // ignore
  }
}

export async function isSessionUnlocked(authRecord: AppAuthRecord | null): Promise<boolean> {
  if (!authRecord || !authRecord.password_hash) return true;
  try {
    const expectedFp = await computeSessionFingerprint(authRecord.password_hash);
    const saved = (await AsyncStorage.getItem(SESSION_UNLOCK_KEY)) || '';
    return saved === expectedFp;
  } catch {
    return false;
  }
}

export async function markSessionUnlocked(
  authRecord: AppAuthRecord | null,
  _rememberDevice = true
): Promise<void> {
  if (!authRecord || !authRecord.password_hash) return;
  try {
    const fp = await computeSessionFingerprint(authRecord.password_hash);
    await AsyncStorage.setItem(SESSION_UNLOCK_KEY, fp);
  } catch {
    // ignore
  }
}

export async function clearSessionUnlock(): Promise<void> {
  try {
    await AsyncStorage.removeItem(SESSION_UNLOCK_KEY);
  } catch {
    // ignore
  }
}

export async function getSavedCloudConfig(): Promise<CloudConfig | null> {
  try {
    const raw = await AsyncStorage.getItem(CLOUD_CONFIG_KEY);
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

export async function saveCloudConfig(config: CloudConfig | null): Promise<void> {
  if (!config) {
    await AsyncStorage.removeItem(CLOUD_CONFIG_KEY);
  } else {
    await AsyncStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(config));
  }
}

export async function markCloudPromptHandled(): Promise<void> {
  await AsyncStorage.setItem(SEEN_WELCOME_KEY, '1');
  await AsyncStorage.setItem(LAST_PROMPT_DATE_KEY, localTodayDateStr());
}

export async function getInitialCloudPromptMode(isConnected: boolean) {
  const seenWelcome = (await AsyncStorage.getItem(SEEN_WELCOME_KEY)) === '1';
  const lastPromptDate = (await AsyncStorage.getItem(LAST_PROMPT_DATE_KEY)) || '';
  return shouldShowDailyCloudPrompt({
    connected: Boolean(isConnected),
    seenWelcome,
    lastPromptDate,
    todayStr: localTodayDateStr(),
  });
}

export interface AppStoreManager {
  init: () => Promise<void>;
  getStore: () => TaskChatStore;
  getLocalStore: () => LocalTaskChatStore;
  getMode: () => 'local' | 'supabase';
  getCloudConfig: () => CloudConfig | null;
  isConnectedToCloud: () => boolean;
  connectToCloud: (opts: {
    url: string;
    anonKey: string;
    bucket?: string;
    migrateLocal?: boolean;
  }) => Promise<CloudConfig>;
  disconnectCloud: () => Promise<void>;
}

export function createAppStoreManager(): AppStoreManager {
  const localStore = createLocalStore();
  let cloudConfig: CloudConfig | null = null;
  let activeStore: TaskChatStore = localStore;

  return {
    async init() {
      cloudConfig = await getSavedCloudConfig();
      if (cloudConfig) {
        activeStore = createSupabaseStore(cloudConfig);
      } else {
        activeStore = localStore;
      }
    },
    getStore: () => activeStore,
    getLocalStore: () => localStore,
    getMode: () => activeStore.mode,
    getCloudConfig: () => cloudConfig,
    isConnectedToCloud: () => activeStore.mode === 'supabase',

    async connectToCloud({ url, anonKey, bucket = 'taskchat-media', migrateLocal = true }) {
      const cleanConfig: CloudConfig = {
        url: String(url || '').trim().replace(/\/+$/, ''),
        anonKey: String(anonKey || '').trim(),
        bucket: String(bucket || 'taskchat-media').trim() || 'taskchat-media',
      };
      await testSupabaseConnection(cleanConfig);
      const nextCloud = createSupabaseStore(cleanConfig);
      if (migrateLocal && nextCloud.migrateLocalToCloud) {
        await nextCloud.migrateLocalToCloud(localStore);
      }
      await saveCloudConfig(cleanConfig);
      cloudConfig = cleanConfig;
      activeStore = nextCloud;
      await markCloudPromptHandled();
      return cleanConfig;
    },

    async disconnectCloud() {
      await saveCloudConfig(null);
      await saveCachedCloudAuth(null);
      await saveLastCloudLockState(null);
      await clearSessionUnlock();
      cloudConfig = null;
      activeStore = localStore;
    },
  };
}
