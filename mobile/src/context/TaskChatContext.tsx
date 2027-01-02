import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { clearCloudSnapshotCache, loadCloudSnapshotCache, saveCloudSnapshotCache } from '../lib/cloudCache';
import { DARK_THEME, getThemePalette, type ThemePalette } from '../lib/constants';
import {
  computeProjectStats,
  findDueReminders,
  isOfflineOrNetworkError,
  uuid,
  withTimeout,
} from '../lib/helpers';
import {
  drainLastNotificationResponse,
  drainPendingNativeAlarmActions,
  drainPendingNativeShare,
  getDefaultRemindTypeSync,
  getMessageRemindTypeSync,
  initNativeNotifications,
  loadRemindTypePrefs,
  saveDefaultRemindType,
  saveMessageRemindType,
  subscribeNativeShareEvents,
  subscribeNotificationActions,
  syncNativeReminders,
  type NativeAlarmAction,
} from '../lib/nativeBridge';
import { clearOutbox, enqueueOutboxItem, listOutboxItems, removeOutboxItem } from '../lib/offlineOutbox';
import { hashPassword, verifyPassword } from '../lib/passwordCrypto';
import {
  clearSessionUnlock,
  createAppStoreManager,
  getCachedCloudAuth,
  getLastCloudLockState,
  isSessionUnlocked,
  markSessionUnlocked,
  saveCachedCloudAuth,
  saveLastCloudLockState,
} from '../lib/storeManager';
import type {
  AppAuthRecord,
  Category,
  CloudConfig,
  CreateMessagePayload,
  Message,
  OutboxItem,
  Project,
  RemindType,
  SharedPayload,
  Sticker,
  StorageReport,
  TaskChatStore,
  TaskStatus,
  ThemeMode,
  WallpaperPrefs,
} from '../lib/types';
import {
  normalizeDefaultHubTab,
  normalizeHubTabColors,
  normalizeHubTabOrder,
  type HubTabColors,
  type HubTabId,
  type StartupHubTabPref,
} from '../lib/superFeatures';
import {
  DEFAULT_WALLPAPER_PREFS,
  isPrefsPendingSync,
  loadCachedWallpaperPrefs,
  normalizeHiddenCategoryIds,
  normalizeWallpaperPrefs,
  saveCachedWallpaperPrefs,
  setPrefsPendingSync,
} from '../lib/wallpapers';

export interface TaskChatContextValue {
  bootReady: boolean;
  splashDone: boolean;
  setSplashDone: (v: boolean) => void;
  mode: 'local' | 'supabase';
  isCloud: boolean;
  cloudConfig: CloudConfig | null;
  online: boolean;
  syncing: boolean;
  syncError: string;
  lastSyncedAt: string;
  pendingOutboxCount: number;
  authRecord: AppAuthRecord | null;
  unlocked: boolean;
  prefs: WallpaperPrefs;
  palette: ThemePalette;
  isLight: boolean;
  hiddenCategoryIds: string[];
  hiddenProjectIds: string[];
  folderProjectIds: string[];
  linkMeta: Record<string, { tag?: 'to_buy' | 'to_watch' | 'bought' | 'watched'; price?: string }>;
  expenses: NonNullable<WallpaperPrefs['expenses']>;
  moneyAccounts: NonNullable<WallpaperPrefs['moneyAccounts']>;
  moneyAccountGroups: NonNullable<WallpaperPrefs['moneyAccountGroups']>;
  customMoneyCategories: NonNullable<WallpaperPrefs['customMoneyCategories']>;
  moneySubcategories: NonNullable<WallpaperPrefs['moneySubcategories']>;
  moneyTags: NonNullable<WallpaperPrefs['moneyTags']>;
  spendDailyNotes: NonNullable<WallpaperPrefs['spendDailyNotes']>;
  defaultCurrency: '₹' | '$' | '€';
  hubTabOrder: HubTabId[];
  hubTabColors: HubTabColors;
  defaultHubTab: StartupHubTabPref;
  categories: Category[];
  projects: Project[];
  stickers: Sticker[];
  allMessages: Message[];
  dueReminders: Message[];
  defaultRemindType: RemindType;
  pendingShare: SharedPayload | null;
  pendingRouteProjectId: string | null;
  toastMessage: string;
  toast: (msg: string) => void;
  clearPendingShare: () => void;
  clearPendingRouteProjectId: () => void;
  getStore: () => TaskChatStore;
  refreshWorkspace: (opts?: { silent?: boolean }) => Promise<void>;
  connectCloud: (opts: {
    url: string;
    anonKey: string;
    bucket?: string;
    migrateLocal?: boolean;
  }) => Promise<CloudConfig>;
  disconnectCloud: () => Promise<void>;
  biometricEnabled: boolean;
  setBiometricEnabled: (enabled: boolean) => Promise<boolean>;
  unlockWithBiometrics: () => Promise<boolean>;
  unlockWithPassword: (password: string) => Promise<void>;
  setPasswordLock: (opts: { username?: string; password: string; hint?: string }) => Promise<void>;
  changePasswordLock: (opts: {
    currentPassword: string;
    newPassword: string;
    hint?: string;
  }) => Promise<void>;
  removePasswordLock: (currentPassword: string) => Promise<void>;
  lockAppNow: () => Promise<void>;
  setThemeMode: (next: ThemeMode) => Promise<void>;
  saveWallpaperPrefs: (patch: Partial<WallpaperPrefs>) => Promise<WallpaperPrefs>;
  uploadWallpaper: (file: { uri: string; name?: string; mime?: string; size?: number }) => Promise<{
    storageKey: string;
    url: string;
  }>;
  setCategoryVisibleInAll: (categoryId: string, showInAll: boolean) => Promise<void>;
  setProjectVisibleInAll: (projectId: string, showInAll: boolean) => Promise<void>;
  setProjectIsFolder: (projectId: string, isFolder: boolean) => Promise<void>;
  setLinkMetaForMessage: (
    messageId: string,
    meta: { tag?: 'to_buy' | 'to_watch' | 'bought' | 'watched'; price?: string }
  ) => Promise<void>;
  saveExpenses: (next: NonNullable<WallpaperPrefs['expenses']>) => Promise<void>;
  saveMoneyAccounts: (next: NonNullable<WallpaperPrefs['moneyAccounts']>) => Promise<void>;
  saveMoneyAccountGroups: (next: NonNullable<WallpaperPrefs['moneyAccountGroups']>) => Promise<void>;
  saveCustomMoneyCategories: (next: NonNullable<WallpaperPrefs['customMoneyCategories']>) => Promise<void>;
  saveMoneySubcategories: (next: NonNullable<WallpaperPrefs['moneySubcategories']>) => Promise<void>;
  saveMoneyTags: (next: NonNullable<WallpaperPrefs['moneyTags']>) => Promise<void>;
  saveSpendDailyNotes: (next: NonNullable<WallpaperPrefs['spendDailyNotes']>) => Promise<void>;
  saveDefaultCurrency: (next: '₹' | '$' | '€') => Promise<void>;
  saveHubNavPrefs: (patch: {
    hubTabOrder?: HubTabId[];
    hubTabColors?: Partial<HubTabColors>;
    defaultHubTab?: StartupHubTabPref;
  }) => Promise<void>;
  createCategory: (payload: {
    name: string;
    icon?: string;
    color?: string;
    showInAll?: boolean;
  }) => Promise<Category>;
  updateCategory: (
    id: string,
    patch: { name?: string; icon?: string; color?: string; sort_order?: number; showInAll?: boolean }
  ) => Promise<Category>;
  deleteCategory: (id: string) => Promise<void>;
  createProject: (payload: {
    name: string;
    description?: string;
    category_id?: string | null;
    icon?: string;
    color?: string;
    is_pinned?: boolean;
    showInAll?: boolean;
    isFolder?: boolean;
  }) => Promise<Project>;
  updateProject: (
    id: string,
    patch: Partial<
      Pick<
        Project,
        'name' | 'description' | 'category_id' | 'icon' | 'color' | 'is_pinned' | 'is_archived' | 'sort_order'
      >
    > & { showInAll?: boolean; isFolder?: boolean }
  ) => Promise<Project>;
  deleteProject: (id: string) => Promise<void>;
  clearProjectMessages: (projectId: string, opts?: { onlyDone?: boolean }) => Promise<void>;
  sendMessage: (projectId: string, payload: CreateMessagePayload) => Promise<Message | null>;
  retryFailedMessage: (msg: Message) => Promise<void>;
  updateMessage: (id: string, patch: Record<string, any>) => Promise<Message | null>;
  toggleReaction: (id: string, stickerId: string) => Promise<void>;
  moveMessage: (id: string, targetProjectId: string) => Promise<void>;
  deleteMessage: (id: string) => Promise<void>;
  deleteMessagesBulk: (ids: string[]) => Promise<void>;
  updateMessagesStatusBulk: (ids: string[], status: TaskStatus) => Promise<void>;
  createSticker: (payload: { emoji: string; label: string; color?: string }) => Promise<Sticker>;
  deleteSticker: (id: string) => Promise<void>;
  setDefaultRemindType: (type: RemindType) => Promise<void>;
  getRemindTypeForMessage: (messageId?: string | null) => RemindType;
  setRemindTypeForMessage: (messageId: string, type: RemindType) => Promise<void>;
  dismissReminder: (messageId: string) => Promise<void>;
  snoozeReminder: (messageId: string, minutes?: number) => Promise<void>;
  markReminderDone: (messageId: string) => Promise<void>;
  flushOutbox: () => Promise<number>;
  getStorageReport: () => Promise<StorageReport>;
  getRawExportData: () => Promise<Record<string, any>>;
  importRawBackup: (data: Record<string, any>) => Promise<void>;
  clearAllLocalData: () => Promise<void>;
}

function outboxItemToMessage(item: OutboxItem, projs: Project[]): Message {
  const proj = projs.find((p) => p.id === item.project_id);
  return {
    id: item.clientMessageId || item.id,
    project_id: item.project_id,
    type: item.type,
    content: item.content || '',
    audio_url: item.audioUri || null,
    duration_ms: item.duration_ms || 0,
    waveform: Array.isArray(item.waveform) ? item.waveform : [],
    attachment_url: item.attachmentUri || null,
    attachment_name: item.attachmentName || null,
    attachment_mime: item.attachmentMime || null,
    status: item.status || 'pending',
    due_at: item.due_at || null,
    remind_at: item.remind_at || null,
    reminded_at: null,
    is_pinned: false,
    is_starred: false,
    reply_to_id: item.reply_to_id || null,
    reply_to: item.reply_to_preview || null,
    checklist: [],
    reactions: [],
    created_at: item.created_at,
    updated_at: item.created_at,
    project_name: proj?.name || '',
    project_icon: proj?.icon || '📁',
    project_color: proj?.color || '#10b981',
    __pending: false,
    __queuedOffline: true,
    __pendingLabel: 'Queued offline',
  };
}

const TaskChatContext = createContext<TaskChatContextValue | null>(null);

export function TaskChatProvider({ children }: { children: React.ReactNode }) {
  const managerRef = useRef(createAppStoreManager());
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshInFlightRef = useRef(false);
  const pendingRefreshRef = useRef(false);
  const flushingOutboxRef = useRef(false);
  const realtimeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alarmSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [bootReady, setBootReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [mode, setMode] = useState<'local' | 'supabase'>('local');
  const [cloudConfig, setCloudConfig] = useState<CloudConfig | null>(null);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [pendingOutboxCount, setPendingOutboxCount] = useState(0);

  const [authRecord, setAuthRecord] = useState<AppAuthRecord | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [prefs, setPrefs] = useState<WallpaperPrefs>(DEFAULT_WALLPAPER_PREFS);

  const [categories, setCategories] = useState<Category[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [stickers, setStickers] = useState<Sticker[]>([]);
  const [allMessages, setAllMessages] = useState<Message[]>([]);
  const [dueReminders, setDueReminders] = useState<Message[]>([]);
  const [defaultRemindType, setDefaultRemindTypeState] = useState<RemindType>('alarm');
  const [pendingShare, setPendingShare] = useState<SharedPayload | null>(null);
  const [pendingRouteProjectId, setPendingRouteProjectId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState('');

  const allMessagesRef = useRef<Message[]>([]);
  const projectsRef = useRef<Project[]>([]);
  const queuedOutboxRef = useRef<OutboxItem[]>([]);
  const prefsRef = useRef<WallpaperPrefs>(DEFAULT_WALLPAPER_PREFS);
  const authRecordRef = useRef<AppAuthRecord | null>(null);
  const unlockedRef = useRef(false);
  const bootReadyRef = useRef(false);

  allMessagesRef.current = allMessages;
  projectsRef.current = projects;
  prefsRef.current = prefs;
  authRecordRef.current = authRecord;
  unlockedRef.current = unlocked;
  bootReadyRef.current = bootReady;

  const palette = useMemo<ThemePalette>(() => getThemePalette(prefs.theme), [prefs.theme]);
  const isLight = prefs.theme === 'light';
  const hiddenCategoryIds = useMemo(
    () => (Array.isArray(prefs.hiddenCategoryIds) ? prefs.hiddenCategoryIds : []),
    [prefs.hiddenCategoryIds]
  );
  const hiddenProjectIds = useMemo(
    () => (Array.isArray(prefs.hiddenProjectIds) ? prefs.hiddenProjectIds : []),
    [prefs.hiddenProjectIds]
  );
  const folderProjectIds = useMemo(
    () => (Array.isArray(prefs.folderProjectIds) ? prefs.folderProjectIds : []),
    [prefs.folderProjectIds]
  );
  const linkMeta = useMemo(() => prefs.linkMeta || {}, [prefs.linkMeta]);
  const expenses = useMemo(() => prefs.expenses || [], [prefs.expenses]);
  const moneyAccounts = useMemo(() => prefs.moneyAccounts || [], [prefs.moneyAccounts]);
  const moneyAccountGroups = useMemo(
    () => prefs.moneyAccountGroups || [],
    [prefs.moneyAccountGroups]
  );
  const customMoneyCategories = useMemo(
    () => prefs.customMoneyCategories || [],
    [prefs.customMoneyCategories]
  );
  const moneySubcategories = useMemo(
    () => prefs.moneySubcategories || {},
    [prefs.moneySubcategories]
  );
  const moneyTags = useMemo(
    () => (Array.isArray(prefs.moneyTags) ? prefs.moneyTags : []),
    [prefs.moneyTags]
  );
  const spendDailyNotes = useMemo(
    () => (Array.isArray(prefs.spendDailyNotes) ? prefs.spendDailyNotes : []),
    [prefs.spendDailyNotes]
  );
  const defaultCurrency: '₹' | '$' | '€' =
    prefs.defaultCurrency === '$' || prefs.defaultCurrency === '€' ? prefs.defaultCurrency : '₹';
  const hubTabOrder = useMemo(
    () => normalizeHubTabOrder(prefs.hubTabOrder),
    [prefs.hubTabOrder]
  );
  const hubTabColors = useMemo(
    () => normalizeHubTabColors(prefs.hubTabColors),
    [prefs.hubTabColors]
  );
  const defaultHubTab: StartupHubTabPref = normalizeDefaultHubTab(prefs.defaultHubTab);

  const toast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(''), 2800);
  }, []);

  const clearLockedWorkspaceState = useCallback(() => {
    setCategories([]);
    setProjects([]);
    setStickers([]);
    setAllMessages([]);
    setDueReminders([]);
  }, []);

  const recomputeProjectsFromMessages = useCallback((nextMsgs: Message[]) => {
    setProjects((prev) => computeProjectStats(prev, nextMsgs));
  }, []);

  const applySnapshot = useCallback(
    (snap: {
      categories: Category[];
      projects: Project[];
      stickers: Sticker[];
      allMessages: Message[];
    }) => {
      setCategories(snap.categories || []);
      const snapProjs = snap.projects || [];
      const pendingLocal = allMessagesRef.current.filter((m) => m.__pending || m.__queuedOffline);
      const serverIds = new Set((snap.allMessages || []).map((m) => m.id));
      const seenPendingIds = new Set<string>();
      const extraQueued: Message[] = [];
      for (const m of pendingLocal) {
        if (!serverIds.has(m.id) && !seenPendingIds.has(m.id)) {
          seenPendingIds.add(m.id);
          extraQueued.push(m);
        }
      }
      for (const item of queuedOutboxRef.current) {
        const mid = item.clientMessageId || item.id;
        if (!serverIds.has(mid) && !seenPendingIds.has(mid)) {
          seenPendingIds.add(mid);
          extraQueued.push(outboxItemToMessage(item, snapProjs));
        }
      }
      const mergedMsgs = [...(snap.allMessages || []), ...extraQueued];
      setAllMessages(mergedMsgs);
      setProjects(computeProjectStats(snapProjs, mergedMsgs));
      setStickers(snap.stickers || []);
      setDueReminders(findDueReminders(mergedMsgs));
      if (managerRef.current.isConnectedToCloud()) {
        saveCloudSnapshotCache({
          categories: snap.categories || [],
          projects: snap.projects || [],
          stickers: snap.stickers || [],
          allMessages: snap.allMessages || [],
        }).catch(() => {});
      }
    },
    []
  );

  const scheduleNativeAlarmSync = useCallback((msgs: Message[]) => {
    if (alarmSyncTimerRef.current) clearTimeout(alarmSyncTimerRef.current);
    alarmSyncTimerRef.current = setTimeout(() => {
      syncNativeReminders(msgs).catch(() => {});
    }, 350);
  }, []);

  useEffect(() => {
    if (bootReady && unlocked) {
      scheduleNativeAlarmSync(allMessages);
    }
  }, [allMessages, bootReady, unlocked, scheduleNativeAlarmSync]);

  const syncPrefsWithStore = useCallback(async () => {
    const store = managerRef.current.getStore();
    const isCloudMode = managerRef.current.isConnectedToCloud();
    try {
      const localPending = await isPrefsPendingSync();
      const localPrefs = prefsRef.current;

      // If local settings changed offline while cloud was unreachable, push local up FIRST
      if (localPending && isCloudMode) {
        const saved = await withTimeout(store.saveAppPrefs(localPrefs), 7000, 'Prefs upload timed out');
        if (saved) {
          const norm = normalizeWallpaperPrefs(saved);
          prefsRef.current = norm;
          setPrefs(norm);
          await saveCachedWallpaperPrefs(norm);
        }
        await setPrefsPendingSync(false);
        return;
      }

      const remotePrefs = await withTimeout(store.getAppPrefs(), 7000, 'Prefs fetch timed out');
      if (remotePrefs) {
        const remoteNorm = normalizeWallpaperPrefs(remotePrefs);
        const localTs = localPrefs?.updatedAt || '';
        const remoteTs = remoteNorm.updatedAt || '';
        if (localTs && (!remoteTs || localTs > remoteTs)) {
          // Local cache is newer than cloud — push local up so nothing gets lost
          const saved = await withTimeout(store.saveAppPrefs(localPrefs), 7000, 'Prefs upload timed out');
          if (saved) {
            const norm = normalizeWallpaperPrefs(saved);
            prefsRef.current = norm;
            setPrefs(norm);
            await saveCachedWallpaperPrefs(norm);
          }
          await setPrefsPendingSync(false);
        } else if (!localTs || remoteTs >= localTs) {
          prefsRef.current = remoteNorm;
          setPrefs(remoteNorm);
          await saveCachedWallpaperPrefs(remoteNorm);
          await setPrefsPendingSync(false);
        }
      } else if (isCloudMode && localPrefs?.updatedAt) {
        // Cloud has no prefs row yet — seed cloud from local settings
        const saved = await withTimeout(store.saveAppPrefs(localPrefs), 7000, 'Prefs upload timed out');
        if (saved) {
          const norm = normalizeWallpaperPrefs(saved);
          prefsRef.current = norm;
          setPrefs(norm);
          await saveCachedWallpaperPrefs(norm);
        }
        await setPrefsPendingSync(false);
      }
    } catch {
      // keep local cached prefs and pending flag intact until internet returns
    }
  }, []);

  const refreshWorkspace = useCallback(
    async ({ silent = false } = {}) => {
      if (refreshInFlightRef.current) {
        pendingRefreshRef.current = true;
        return;
      }
      refreshInFlightRef.current = true;
      if (!silent) setSyncing(true);
      setSyncError('');
      try {
        const store = managerRef.current.getStore();
        const snap = await withTimeout(store.getWorkspaceSnapshot(), 9000, 'Sync timed out');
        applySnapshot(snap);
        setOnline(true);
        setLastSyncedAt(new Date().toISOString());
        await syncPrefsWithStore();
      } catch (err: any) {
        const msg = String(err?.message || 'Sync failed');
        setSyncError(msg);
        if (isOfflineOrNetworkError(err)) setOnline(false);
      } finally {
        refreshInFlightRef.current = false;
        if (!silent) setSyncing(false);
        if (pendingRefreshRef.current) {
          pendingRefreshRef.current = false;
          refreshWorkspace({ silent: true }).catch(() => {});
        }
      }
    },
    [applySnapshot, syncPrefsWithStore]
  );

  const flushOutbox = useCallback(async (): Promise<number> => {
    if (flushingOutboxRef.current) return 0;
    if (!managerRef.current.isConnectedToCloud() || !unlockedRef.current) return 0;
    flushingOutboxRef.current = true;
    let flushed = 0;
    try {
      const items = await listOutboxItems();
      queuedOutboxRef.current = items;
      setPendingOutboxCount(items.length);
      if (items.length === 0) {
        if (await isPrefsPendingSync()) {
          await syncPrefsWithStore();
        }
        return 0;
      }
      const store = managerRef.current.getStore();
      for (const item of items) {
        try {
          const created = await withTimeout(
            store.createMessage(item.project_id, {
              id: item.clientMessageId,
              content: item.content,
              status: item.status,
              due_at: item.due_at,
              remind_at: item.remind_at,
              remind_type: item.remind_type,
              reply_to_id: item.reply_to_id,
              reply_to_preview: item.reply_to_preview,
              duration_ms: item.duration_ms,
              waveform: item.waveform,
              audioUri: item.audioUri,
              audioMime: item.audioMime,
              audioSize: item.audioSize,
              attachmentUri: item.attachmentUri,
              attachmentName: item.attachmentName,
              attachmentMime: item.attachmentMime,
              attachmentSize: item.attachmentSize,
            }),
            15000,
            'Outbox upload timed out'
          );
          if (item.remind_type) {
            await saveMessageRemindType(created.id, item.remind_type);
          }
          await removeOutboxItem(item.id);
          flushed += 1;
          setAllMessages((prev) =>
            prev.map((m) =>
              m.id === item.clientMessageId
                ? { ...created, __pending: false, __queuedOffline: false }
                : m
            )
          );
        } catch (err) {
          if (isOfflineOrNetworkError(err)) {
            setOnline(false);
            break;
          }
          // Non-network error: drop corrupt item so it doesn't block queue forever
          await removeOutboxItem(item.id);
        }
      }
      const remaining = await listOutboxItems();
      queuedOutboxRef.current = remaining;
      setPendingOutboxCount(remaining.length);
      if (flushed > 0) {
        setOnline(true);
        toast(`Synced ${flushed} queued task${flushed > 1 ? 's' : ''}`);
        await refreshWorkspace({ silent: true });
      }
    } finally {
      flushingOutboxRef.current = false;
    }
    return flushed;
  }, [refreshWorkspace, syncPrefsWithStore, toast]);

  const handleNativeAlarmAction = useCallback(
    async (act: NativeAlarmAction) => {
      if (!act?.messageId) return;
      if (act.action === 'open' && act.projectId) {
        setPendingRouteProjectId(act.projectId);
        return;
      }
      const store = managerRef.current.getStore();
      try {
        if (act.action === 'done') {
          await store.updateMessage(act.messageId, {
            status: 'done',
            reminded_at: new Date().toISOString(),
          });
          setAllMessages((prev) => {
            const next = prev.map((m) =>
              m.id === act.messageId
                ? { ...m, status: 'done' as TaskStatus, reminded_at: new Date().toISOString() }
                : m
            );
            recomputeProjectsFromMessages(next);
            setDueReminders(findDueReminders(next));
            return next;
          });
          toast('Task marked Done from alarm');
        } else if (act.action === 'snooze' || act.action === 'snooze_15') {
          const untilIso = new Date(act.snoozeUntilMs || Date.now() + 15 * 60 * 1000).toISOString();
          await store.updateMessage(act.messageId, { remind_at: untilIso, reminded_at: null });
          setAllMessages((prev) => {
            const next = prev.map((m) =>
              m.id === act.messageId ? { ...m, remind_at: untilIso, reminded_at: null } : m
            );
            setDueReminders(findDueReminders(next));
            return next;
          });
          toast('Snoozed 15 minutes');
        } else if (act.action === 'dismiss') {
          const nowIso = new Date().toISOString();
          await store.updateMessage(act.messageId, { reminded_at: nowIso });
          setAllMessages((prev) => {
            const next = prev.map((m) =>
              m.id === act.messageId ? { ...m, reminded_at: nowIso } : m
            );
            setDueReminders(findDueReminders(next));
            return next;
          });
        }
      } catch {
        // ignore offline alarm action failure
      }
    },
    [recomputeProjectsFromMessages, toast]
  );

  // Boot sequence (instant local-first!)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await initNativeNotifications().catch(() => {});
      const { defaultType } = await loadRemindTypePrefs();
      if (!cancelled) setDefaultRemindTypeState(defaultType);

      const cachedPrefs = await loadCachedWallpaperPrefs();
      if (cachedPrefs && !cancelled) {
        prefsRef.current = cachedPrefs;
        setPrefs(cachedPrefs);
      }
      try {
        const bioRaw = await AsyncStorage.getItem('taskchat_biometric_enabled_v1');
        if (!cancelled) setBiometricEnabledState(bioRaw === '1');
      } catch {
        // ignore
      }

      await managerRef.current.init();
      const mgr = managerRef.current;
      const isCloudNow = mgr.isConnectedToCloud();
      if (!cancelled) {
        setMode(mgr.getMode());
        setCloudConfig(mgr.getCloudConfig());
      }

      const queued = await listOutboxItems();
      queuedOutboxRef.current = queued;
      if (!cancelled) setPendingOutboxCount(queued.length);

      let initialAuth: AppAuthRecord | null = null;
      let isOpen = true;

      if (isCloudNow) {
        const [cachedAuth, lastLock, cachedSnap] = await Promise.all([
          getCachedCloudAuth(),
          getLastCloudLockState(),
          loadCloudSnapshotCache(),
        ]);

        if (cachedAuth) {
          initialAuth = cachedAuth;
          isOpen = await isSessionUnlocked(cachedAuth);
        } else if (lastLock === 'locked') {
          initialAuth = {
            username: 'owner',
            password_hash: '',
            hint: '',
            __offlineAuthPlaceholder: true,
          };
          isOpen = false;
        }

        if (!cancelled) {
          setAuthRecord(initialAuth);
          setUnlocked(isOpen);
        }

        if (isOpen && cachedSnap) {
          if (!cancelled) {
            applySnapshot(cachedSnap);
            setBootReady(true);
          }
          // Background refresh from Supabase
          try {
            const store = mgr.getStore();
            const [remoteAuth, remoteSnap, remotePrefs] = await Promise.all([
              withTimeout(store.getAuthRecord(), 9000, 'Auth check timed out'),
              withTimeout(store.getWorkspaceSnapshot(), 9000, 'Sync timed out'),
              withTimeout(store.getAppPrefs(), 9000, 'Prefs check timed out').catch(() => null),
            ]);
            if (cancelled) return;
            setOnline(true);
            setAuthRecord(remoteAuth);
            await saveCachedCloudAuth(remoteAuth);
            await saveLastCloudLockState(Boolean(remoteAuth?.password_hash));
            const remoteOpen = await isSessionUnlocked(remoteAuth);
            setUnlocked(remoteOpen);
            if (!remoteOpen) {
              clearLockedWorkspaceState();
            } else {
              applySnapshot(remoteSnap);
              setLastSyncedAt(new Date().toISOString());
              if (remotePrefs) {
                const norm = normalizeWallpaperPrefs(remotePrefs);
                setPrefs(norm);
                await saveCachedWallpaperPrefs(norm);
              }
            }
          } catch (err) {
            if (!cancelled && isOfflineOrNetworkError(err)) setOnline(false);
          }
        } else {
          // No cache or currently locked — try remote check with 6s cap
          try {
            const store = mgr.getStore();
            const remoteAuth = await withTimeout(store.getAuthRecord(), 6000, 'Auth timeout');
            if (cancelled) return;
            setOnline(true);
            setAuthRecord(remoteAuth);
            await saveCachedCloudAuth(remoteAuth);
            await saveLastCloudLockState(Boolean(remoteAuth?.password_hash));
            const remoteOpen = await isSessionUnlocked(remoteAuth);
            setUnlocked(remoteOpen);
            if (remoteOpen) {
              const remoteSnap = await withTimeout(store.getWorkspaceSnapshot(), 9000, 'Sync timeout');
              if (!cancelled) {
                applySnapshot(remoteSnap);
                setLastSyncedAt(new Date().toISOString());
              }
              const remotePrefs = await store.getAppPrefs().catch(() => null);
              if (remotePrefs && !cancelled) {
                const norm = normalizeWallpaperPrefs(remotePrefs);
                setPrefs(norm);
                await saveCachedWallpaperPrefs(norm);
              }
            } else {
              clearLockedWorkspaceState();
            }
          } catch {
            if (!cancelled) {
              setOnline(false);
              if (queued.length > 0 && isOpen) {
                setAllMessages((prev) => {
                  const ids = new Set(prev.map((m) => m.id));
                  const restored = queued
                    .filter((it) => !ids.has(it.clientMessageId || it.id))
                    .map((it) => outboxItemToMessage(it, projectsRef.current));
                  return restored.length > 0 ? [...prev, ...restored] : prev;
                });
              }
            }
          } finally {
            if (!cancelled) setBootReady(true);
          }
        }
      } else {
        // Local SQLite mode — instant boot
        const localStore = mgr.getStore();
        const localAuth = await localStore.getAuthRecord();
        const localOpen = await isSessionUnlocked(localAuth);
        if (!cancelled) {
          setAuthRecord(localAuth);
          setUnlocked(localOpen);
        }
        if (localOpen) {
          const [snap, localPrefs] = await Promise.all([
            localStore.getWorkspaceSnapshot(),
            localStore.getAppPrefs().catch(() => null),
          ]);
          if (!cancelled) {
            applySnapshot(snap);
            if (localPrefs) {
              const norm = normalizeWallpaperPrefs(localPrefs);
              setPrefs(norm);
              await saveCachedWallpaperPrefs(norm);
            }
          }
        }
        if (!cancelled) setBootReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [applySnapshot, clearLockedWorkspaceState]);

  // Realtime subscription when in Cloud mode & unlocked
  useEffect(() => {
    if (!bootReady || !unlocked || mode !== 'supabase' || !cloudConfig) return;
    const store = managerRef.current.getStore();
    if (!store.subscribeRealtime) return;
    const unsub = store.subscribeRealtime(() => {
      if (realtimeTimerRef.current) clearTimeout(realtimeTimerRef.current);
      realtimeTimerRef.current = setTimeout(() => {
        refreshWorkspace({ silent: true }).catch(() => {});
      }, 300);
    });
    return () => {
      if (realtimeTimerRef.current) clearTimeout(realtimeTimerRef.current);
      unsub();
    };
  }, [bootReady, unlocked, mode, cloudConfig, refreshWorkspace]);

  // Periodic reminder checker & outbox auto-flush on foreground
  useEffect(() => {
    if (!bootReady || !unlocked) return;
    const checkDue = () => setDueReminders(findDueReminders(allMessagesRef.current));
    const timer = setInterval(checkDue, 15000);
    const outboxTimer = setInterval(() => {
      if (managerRef.current.isConnectedToCloud()) {
        flushOutbox().catch(() => {});
      }
    }, 30000);
    const appStateSub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') {
        drainPendingNativeAlarmActions().then((acts) => {
          acts.forEach((a) => handleNativeAlarmAction(a));
        });
        drainPendingNativeShare().then((payload) => {
          if (payload) setPendingShare(payload);
        });
        if (managerRef.current.isConnectedToCloud()) {
          flushOutbox().catch(() => {});
          refreshWorkspace({ silent: true }).catch(() => {});
        }
      }
    });
    return () => {
      clearInterval(timer);
      clearInterval(outboxTimer);
      appStateSub.remove();
    };
  }, [bootReady, unlocked, flushOutbox, refreshWorkspace, handleNativeAlarmAction]);

  // Initial drain & event listeners for native alarms and Share Target
  useEffect(() => {
    if (!bootReady || !unlocked) return;
    drainPendingNativeAlarmActions().then((acts) => {
      acts.forEach((a) => handleNativeAlarmAction(a));
    });
    drainLastNotificationResponse().then((act) => {
      if (act) handleNativeAlarmAction(act);
    });
    drainPendingNativeShare().then((payload) => {
      if (payload) setPendingShare(payload);
    });
    const unsubNotif = subscribeNotificationActions((act) => {
      handleNativeAlarmAction(act);
    });
    const unsubShare = subscribeNativeShareEvents((payload) => {
      setPendingShare(payload);
    });
    return () => {
      unsubNotif();
      unsubShare();
    };
  }, [bootReady, unlocked, handleNativeAlarmAction]);

  const connectCloud = useCallback(
    async (opts: { url: string; anonKey: string; bucket?: string; migrateLocal?: boolean }) => {
      const cfg = await managerRef.current.connectToCloud(opts);
      setMode('supabase');
      setCloudConfig(cfg);
      setOnline(true);
      await clearCloudSnapshotCache();
      await clearOutbox();
      queuedOutboxRef.current = [];
      setPendingOutboxCount(0);
      const store = managerRef.current.getStore();
      const [remoteAuth, remoteSnap, remotePrefs] = await Promise.all([
        store.getAuthRecord(),
        store.getWorkspaceSnapshot(),
        store.getAppPrefs().catch(() => null),
      ]);
      setAuthRecord(remoteAuth);
      await saveCachedCloudAuth(remoteAuth);
      await saveLastCloudLockState(Boolean(remoteAuth?.password_hash));
      const open = await isSessionUnlocked(remoteAuth);
      setUnlocked(open);
      if (open) {
        applySnapshot(remoteSnap);
        setLastSyncedAt(new Date().toISOString());
        if (remotePrefs) {
          const norm = normalizeWallpaperPrefs(remotePrefs);
          setPrefs(norm);
          await saveCachedWallpaperPrefs(norm);
        }
      } else {
        clearLockedWorkspaceState();
      }
      toast('Connected to Supabase Cloud');
      return cfg;
    },
    [applySnapshot, clearLockedWorkspaceState, toast]
  );

  const disconnectCloud = useCallback(async () => {
    await managerRef.current.disconnectCloud();
    await clearCloudSnapshotCache();
    await clearOutbox();
    queuedOutboxRef.current = [];
    setPendingOutboxCount(0);
    setMode('local');
    setCloudConfig(null);
    setSyncError('');
    setLastSyncedAt('');
    const localStore = managerRef.current.getStore();
    const localAuth = await localStore.getAuthRecord();
    const open = await isSessionUnlocked(localAuth);
    setAuthRecord(localAuth);
    setUnlocked(open);
    if (open) {
      const [snap, localPrefs] = await Promise.all([
        localStore.getWorkspaceSnapshot(),
        localStore.getAppPrefs().catch(() => null),
      ]);
      applySnapshot(snap);
      if (localPrefs) {
        const norm = normalizeWallpaperPrefs(localPrefs);
        setPrefs(norm);
        await saveCachedWallpaperPrefs(norm);
      }
    } else {
      clearLockedWorkspaceState();
    }
    toast('Switched to Local device mode');
  }, [applySnapshot, clearLockedWorkspaceState, toast]);

  const setBiometricEnabled = useCallback(async (enabled: boolean): Promise<boolean> => {
    if (enabled) {
      const hasHardware = await LocalAuthentication.hasHardwareAsync().catch(() => false);
      const enrolled = await LocalAuthentication.isEnrolledAsync().catch(() => false);
      if (!hasHardware || !enrolled) {
        toast('Set up fingerprint or face lock in phone settings first');
        return false;
      }
    }
    setBiometricEnabledState(enabled);
    try {
      if (enabled) {
        await AsyncStorage.setItem('taskchat_biometric_enabled_v1', '1');
      } else {
        await AsyncStorage.removeItem('taskchat_biometric_enabled_v1');
      }
    } catch {
      // ignore
    }
    return true;
  }, [toast]);

  const unlockWithBiometrics = useCallback(async (): Promise<boolean> => {
    const current = authRecordRef.current;
    if (!current || current.__offlineAuthPlaceholder) return false;
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !enrolled) return false;
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock SelfSpace',
        cancelLabel: 'Use password',
        disableDeviceFallback: false,
      });
      if (!res.success) return false;
      await markSessionUnlocked(current, true);
      setUnlocked(true);
      await refreshWorkspace();
      return true;
    } catch {
      return false;
    }
  }, [refreshWorkspace]);

  const unlockWithPassword = useCallback(
    async (password: string) => {
      const current = authRecordRef.current;
      if (!current) {
        setUnlocked(true);
        return;
      }
      let effective = current;
      if (current.__offlineAuthPlaceholder && managerRef.current.isConnectedToCloud()) {
        const fetched = await managerRef.current.getStore().getAuthRecord();
        if (!fetched) {
          setAuthRecord(null);
          setUnlocked(true);
          await saveLastCloudLockState(false);
          await refreshWorkspace();
          return;
        }
        effective = fetched;
        setAuthRecord(fetched);
        await saveCachedCloudAuth(fetched);
      }
      const ok = await verifyPassword(password, effective.password_hash);
      if (!ok) {
        throw new Error('Incorrect password. Please try again.');
      }
      await markSessionUnlocked(effective, true);
      setUnlocked(true);
      await refreshWorkspace();
    },
    [refreshWorkspace]
  );

  const setPasswordLock = useCallback(
    async ({ username = 'owner', password, hint = '' }: { username?: string; password: string; hint?: string }) => {
      const hash = await hashPassword(password);
      const rec = await managerRef.current.getStore().setAuthRecord({
        username,
        password_hash: hash,
        hint,
      });
      setAuthRecord(rec);
      if (managerRef.current.isConnectedToCloud()) {
        await saveCachedCloudAuth(rec);
        await saveLastCloudLockState(true);
      }
      await markSessionUnlocked(rec, true);
      setUnlocked(true);
      toast('Password lock enabled');
    },
    [toast]
  );

  const changePasswordLock = useCallback(
    async ({
      currentPassword,
      newPassword,
      hint = '',
    }: {
      currentPassword: string;
      newPassword: string;
      hint?: string;
    }) => {
      const cur = authRecordRef.current;
      if (cur?.password_hash) {
        const ok = await verifyPassword(currentPassword, cur.password_hash);
        if (!ok) throw new Error('Current password is incorrect.');
      }
      const hash = await hashPassword(newPassword);
      const rec = await managerRef.current.getStore().setAuthRecord({
        username: cur?.username || 'owner',
        password_hash: hash,
        hint,
      });
      setAuthRecord(rec);
      if (managerRef.current.isConnectedToCloud()) {
        await saveCachedCloudAuth(rec);
        await saveLastCloudLockState(true);
      }
      await markSessionUnlocked(rec, true);
      toast('Password updated');
    },
    [toast]
  );

  const removePasswordLock = useCallback(
    async (currentPassword: string) => {
      const cur = authRecordRef.current;
      if (cur?.password_hash) {
        const ok = await verifyPassword(currentPassword, cur.password_hash);
        if (!ok) throw new Error('Current password is incorrect.');
      }
      await managerRef.current.getStore().clearAuthRecord();
      setAuthRecord(null);
      if (managerRef.current.isConnectedToCloud()) {
        await saveCachedCloudAuth(null);
        await saveLastCloudLockState(false);
      }
      await clearSessionUnlock();
      toast('Password lock removed');
    },
    [toast]
  );

  const lockAppNow = useCallback(async () => {
    if (!authRecordRef.current?.password_hash) {
      toast('Set a password in Settings first');
      return;
    }
    await clearSessionUnlock();
    clearLockedWorkspaceState();
    setUnlocked(false);
  }, [clearLockedWorkspaceState, toast]);

  const saveWallpaperPrefs = useCallback(async (patch: Partial<WallpaperPrefs>) => {
    const merged = normalizeWallpaperPrefs({
      ...prefsRef.current,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    // Always persist locally immediately so settings work 100% offline
    prefsRef.current = merged;
    setPrefs(merged);
    await saveCachedWallpaperPrefs(merged);
    const isCloudMode = managerRef.current.isConnectedToCloud();
    if (isCloudMode) {
      await setPrefsPendingSync(true);
    }
    try {
      const saved = await withTimeout(
        managerRef.current.getStore().saveAppPrefs(merged),
        7000,
        'Prefs sync timed out'
      );
      if (saved) {
        const norm = normalizeWallpaperPrefs(saved);
        prefsRef.current = norm;
        setPrefs(norm);
        await saveCachedWallpaperPrefs(norm);
        await setPrefsPendingSync(false);
        if (isCloudMode) setOnline(true);
        return norm;
      }
      await setPrefsPendingSync(false);
    } catch (err) {
      if (isCloudMode && isOfflineOrNetworkError(err)) {
        setOnline(false);
      }
      // Keep local prefs + pending flag so they sync automatically when internet returns
    }
    return merged;
  }, []);

  const setThemeMode = useCallback(
    async (next: ThemeMode) => {
      await saveWallpaperPrefs({ theme: next });
    },
    [saveWallpaperPrefs]
  );

  const uploadWallpaper = useCallback(
    async (file: { uri: string; name?: string; mime?: string; size?: number }) => {
      return managerRef.current.getStore().uploadWallpaperFile(file);
    },
    []
  );

  const setCategoryVisibleInAll = useCallback(
    async (categoryId: string, showInAll: boolean) => {
      const current = normalizeHiddenCategoryIds(prefsRef.current.hiddenCategoryIds);
      const next = showInAll
        ? current.filter((id) => id !== categoryId)
        : current.includes(categoryId)
          ? current
          : [...current, categoryId];
      await saveWallpaperPrefs({ hiddenCategoryIds: next });
    },
    [saveWallpaperPrefs]
  );

  const setProjectVisibleInAll = useCallback(
    async (projectId: string, showInAll: boolean) => {
      const current = normalizeHiddenCategoryIds(prefsRef.current.hiddenProjectIds);
      const next = showInAll
        ? current.filter((id) => id !== projectId)
        : current.includes(projectId)
          ? current
          : [...current, projectId];
      await saveWallpaperPrefs({ hiddenProjectIds: next });
    },
    [saveWallpaperPrefs]
  );

  const setProjectIsFolder = useCallback(
    async (projectId: string, isFolder: boolean) => {
      const current = normalizeHiddenCategoryIds(prefsRef.current.folderProjectIds);
      const next = isFolder
        ? current.includes(projectId)
          ? current
          : [...current, projectId]
        : current.filter((id) => id !== projectId);
      await saveWallpaperPrefs({ folderProjectIds: next });
    },
    [saveWallpaperPrefs]
  );

  const setLinkMetaForMessage = useCallback(
    async (
      messageId: string,
      meta: { tag?: 'to_buy' | 'to_watch' | 'bought' | 'watched'; price?: string }
    ) => {
      const cur = { ...(prefsRef.current.linkMeta || {}) };
      if (!meta?.tag && !meta?.price) {
        delete cur[messageId];
      } else {
        cur[messageId] = {
          ...(meta.tag ? { tag: meta.tag } : {}),
          ...(meta.price ? { price: meta.price } : {}),
        };
      }
      await saveWallpaperPrefs({ linkMeta: cur });
    },
    [saveWallpaperPrefs]
  );

  const saveExpenses = useCallback(
    async (next: NonNullable<WallpaperPrefs['expenses']>) => {
      await saveWallpaperPrefs({ expenses: next });
    },
    [saveWallpaperPrefs]
  );

  const saveMoneyAccounts = useCallback(
    async (next: NonNullable<WallpaperPrefs['moneyAccounts']>) => {
      await saveWallpaperPrefs({ moneyAccounts: next });
    },
    [saveWallpaperPrefs]
  );

  const saveMoneyAccountGroups = useCallback(
    async (next: NonNullable<WallpaperPrefs['moneyAccountGroups']>) => {
      await saveWallpaperPrefs({ moneyAccountGroups: next });
    },
    [saveWallpaperPrefs]
  );

  const saveCustomMoneyCategories = useCallback(
    async (next: NonNullable<WallpaperPrefs['customMoneyCategories']>) => {
      await saveWallpaperPrefs({ customMoneyCategories: next });
    },
    [saveWallpaperPrefs]
  );

  const saveMoneySubcategories = useCallback(
    async (next: NonNullable<WallpaperPrefs['moneySubcategories']>) => {
      await saveWallpaperPrefs({ moneySubcategories: next });
    },
    [saveWallpaperPrefs]
  );

  const saveMoneyTags = useCallback(
    async (next: NonNullable<WallpaperPrefs['moneyTags']>) => {
      await saveWallpaperPrefs({ moneyTags: next });
    },
    [saveWallpaperPrefs]
  );

  const saveSpendDailyNotes = useCallback(
    async (next: NonNullable<WallpaperPrefs['spendDailyNotes']>) => {
      await saveWallpaperPrefs({ spendDailyNotes: next });
    },
    [saveWallpaperPrefs]
  );

  const saveDefaultCurrency = useCallback(
    async (next: '₹' | '$' | '€') => {
      await saveWallpaperPrefs({ defaultCurrency: next });
    },
    [saveWallpaperPrefs]
  );

  const saveHubNavPrefs = useCallback(
    async (patch: {
      hubTabOrder?: HubTabId[];
      hubTabColors?: Partial<HubTabColors>;
      defaultHubTab?: StartupHubTabPref;
    }) => {
      await saveWallpaperPrefs({
        ...(patch.hubTabOrder ? { hubTabOrder: normalizeHubTabOrder(patch.hubTabOrder) } : {}),
        ...(patch.hubTabColors
          ? {
              hubTabColors: normalizeHubTabColors({
                ...normalizeHubTabColors(prefs.hubTabColors),
                ...patch.hubTabColors,
              }),
            }
          : {}),
        ...(patch.defaultHubTab
          ? { defaultHubTab: normalizeDefaultHubTab(patch.defaultHubTab) }
          : {}),
      });
    },
    [saveWallpaperPrefs, prefs.hubTabColors]
  );

  const createCategory = useCallback(
    async (payload: { name: string; icon?: string; color?: string; showInAll?: boolean }) => {
      const { showInAll = true, ...catPayload } = payload;
      const cat = await managerRef.current.getStore().createCategory(catPayload);
      setCategories((prev) => [...prev, cat]);
      if (showInAll === false) {
        await setCategoryVisibleInAll(cat.id, false);
      }
      return cat;
    },
    [setCategoryVisibleInAll]
  );

  const updateCategory = useCallback(
    async (
      id: string,
      patch: { name?: string; icon?: string; color?: string; sort_order?: number; showInAll?: boolean }
    ) => {
      const { showInAll, ...catPatch } = patch;
      const updated = await managerRef.current.getStore().updateCategory(id, catPatch);
      setCategories((prev) => prev.map((c) => (c.id === id ? updated : c)));
      if (typeof showInAll === 'boolean') {
        await setCategoryVisibleInAll(id, showInAll);
      }
      return updated;
    },
    [setCategoryVisibleInAll]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      await managerRef.current.getStore().deleteCategory(id);
      setCategories((prev) => prev.filter((c) => c.id !== id));
      setProjects((prev) => prev.map((p) => (p.category_id === id ? { ...p, category_id: null } : p)));
      if ((prefsRef.current.hiddenCategoryIds || []).includes(id)) {
        await setCategoryVisibleInAll(id, true);
      }
    },
    [setCategoryVisibleInAll]
  );

  const createProject = useCallback(
    async (payload: {
      name: string;
      description?: string;
      category_id?: string | null;
      icon?: string;
      color?: string;
      is_pinned?: boolean;
      showInAll?: boolean;
      isFolder?: boolean;
    }) => {
      const { showInAll = true, isFolder = false, ...projPayload } = payload;
      const created = await managerRef.current.getStore().createProject(projPayload);
      setProjects((prev) => computeProjectStats([...prev, created], allMessagesRef.current));
      if (showInAll === false) {
        await setProjectVisibleInAll(created.id, false);
      }
      if (isFolder === true) {
        await setProjectIsFolder(created.id, true);
      }
      return created;
    },
    [setProjectVisibleInAll, setProjectIsFolder]
  );

  const updateProject = useCallback(
    async (
      id: string,
      patch: Partial<
        Pick<
          Project,
          'name' | 'description' | 'category_id' | 'icon' | 'color' | 'is_pinned' | 'is_archived' | 'sort_order'
        >
      > & { showInAll?: boolean; isFolder?: boolean }
    ) => {
      const { showInAll, isFolder, ...projPatch } = patch;
      const updated = await managerRef.current.getStore().updateProject(id, projPatch);
      setProjects((prev) =>
        computeProjectStats(
          prev.map((p) => (p.id === id ? { ...p, ...updated } : p)),
          allMessagesRef.current
        )
      );
      if (typeof showInAll === 'boolean') {
        await setProjectVisibleInAll(id, showInAll);
      }
      if (typeof isFolder === 'boolean') {
        await setProjectIsFolder(id, isFolder);
      }
      return updated;
    },
    [setProjectVisibleInAll, setProjectIsFolder]
  );

  const deleteProject = useCallback(async (id: string) => {
    await managerRef.current.getStore().deleteProject(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setAllMessages((prev) => {
      const next = prev.filter((m) => m.project_id !== id);
      setDueReminders(findDueReminders(next));
      return next;
    });
    if ((prefsRef.current.hiddenProjectIds || []).includes(id)) {
      await setProjectVisibleInAll(id, true);
    }
    if ((prefsRef.current.folderProjectIds || []).includes(id)) {
      await setProjectIsFolder(id, false);
    }
  }, [setProjectVisibleInAll, setProjectIsFolder]);

  const clearProjectMessages = useCallback(
    async (projectId: string, opts?: { onlyDone?: boolean }) => {
      await managerRef.current.getStore().clearProjectMessages(projectId, opts);
      setAllMessages((prev) => {
        const next = prev.filter(
          (m) => m.project_id !== projectId || (opts?.onlyDone && m.status !== 'done')
        );
        recomputeProjectsFromMessages(next);
        setDueReminders(findDueReminders(next));
        return next;
      });
    },
    [recomputeProjectsFromMessages]
  );

  const sendMessage = useCallback(
    async (projectId: string, payload: CreateMessagePayload): Promise<Message | null> => {
      const clientId = payload.id || uuid();
      const nowIso = new Date().toISOString();
      const proj = projectsRef.current.find((p) => p.id === projectId);
      const isCloudNow = managerRef.current.isConnectedToCloud();

      const msgType: Message['type'] = payload.audioUri
        ? 'voice'
        : payload.attachmentUri
          ? 'file'
          : 'text';

      const optimistic: Message = {
        id: clientId,
        project_id: projectId,
        type: msgType,
        content: String(payload.content || '').trim(),
        audio_url: payload.audioUri || null,
        duration_ms: payload.duration_ms || 0,
        waveform: payload.waveform || [],
        attachment_url: payload.attachmentUri || null,
        attachment_name: payload.attachmentName || null,
        attachment_mime: payload.attachmentMime || null,
        status: payload.status || 'pending',
        due_at: payload.due_at || null,
        remind_at: payload.remind_at || null,
        reminded_at: null,
        is_pinned: false,
        is_starred: false,
        reply_to_id: payload.reply_to_id || null,
        reply_to: payload.reply_to_preview || null,
        checklist: payload.checklist || [],
        reactions: [],
        created_at: nowIso,
        updated_at: nowIso,
        project_name: proj?.name || '',
        project_icon: proj?.icon || '📁',
        project_color: proj?.color || '#10b981',
        __pending: true,
        __pendingLabel: isCloudNow ? 'Sending…' : 'Saving…',
        __payload: { ...payload, id: clientId },
      };

      setAllMessages((prev) => {
        const next = [...prev.filter((m) => m.id !== clientId), optimistic];
        recomputeProjectsFromMessages(next);
        return next;
      });

      if (payload.remind_type) {
        await saveMessageRemindType(clientId, payload.remind_type);
      }

      try {
        const created = await managerRef.current.getStore().createMessage(projectId, {
          ...payload,
          id: clientId,
        });
        setOnline(true);
        setAllMessages((prev) => {
          const next = prev.map((m) =>
            m.id === clientId
              ? {
                  ...created,
                  project_name: proj?.name || created.project_name || '',
                  project_icon: proj?.icon || created.project_icon || '📁',
                  project_color: proj?.color || created.project_color || '#10b981',
                  __pending: false,
                  __failed: false,
                  __queuedOffline: false,
                }
              : m
          );
          recomputeProjectsFromMessages(next);
          setDueReminders(findDueReminders(next));
          return next;
        });
        return created;
      } catch (err: any) {
        if (isCloudNow && isOfflineOrNetworkError(err)) {
          setOnline(false);
          await enqueueOutboxItem({
            clientMessageId: clientId,
            project_id: projectId,
            type: msgType,
            content: optimistic.content,
            status: optimistic.status,
            due_at: payload.due_at,
            remind_at: payload.remind_at,
            remind_type: payload.remind_type,
            reply_to_id: payload.reply_to_id,
            reply_to_preview: payload.reply_to_preview,
            duration_ms: payload.duration_ms || 0,
            waveform: payload.waveform || [],
            audioUri: payload.audioUri,
            audioMime: payload.audioMime,
            audioSize: payload.audioSize,
            attachmentUri: payload.attachmentUri,
            attachmentName: payload.attachmentName,
            attachmentMime: payload.attachmentMime,
            attachmentSize: payload.attachmentSize,
          });
          const items = await listOutboxItems();
          queuedOutboxRef.current = items;
          setPendingOutboxCount(items.length);
          setAllMessages((prev) =>
            prev.map((m) =>
              m.id === clientId
                ? {
                    ...m,
                    __pending: false,
                    __queuedOffline: true,
                    __pendingLabel: 'Queued offline',
                  }
                : m
            )
          );
          toast('Offline — queued to sync when online');
          return optimistic;
        }
        setAllMessages((prev) =>
          prev.map((m) =>
            m.id === clientId
              ? {
                  ...m,
                  __pending: false,
                  __failed: true,
                  __error: String(err?.message || 'Failed to save'),
                }
              : m
          )
        );
        toast(String(err?.message || 'Failed to send task'));
        return null;
      }
    },
    [recomputeProjectsFromMessages, toast]
  );

  const retryFailedMessage = useCallback(
    async (msg: Message) => {
      if (!msg?.__payload) return;
      await sendMessage(msg.project_id, msg.__payload);
    },
    [sendMessage]
  );

  const updateMessage = useCallback(
    async (id: string, patch: Record<string, any>) => {
      const { remind_type, ...storePatch } = patch;
      if (remind_type) {
        await saveMessageRemindType(id, remind_type as RemindType);
      }
      // Optimistic update
      setAllMessages((prev) => {
        const next = prev.map((m) => (m.id === id ? { ...m, ...storePatch } : m));
        recomputeProjectsFromMessages(next);
        setDueReminders(findDueReminders(next));
        return next;
      });
      try {
        const updated = await managerRef.current.getStore().updateMessage(id, storePatch);
        setAllMessages((prev) => {
          const next = prev.map((m) => (m.id === id ? { ...m, ...updated } : m));
          recomputeProjectsFromMessages(next);
          setDueReminders(findDueReminders(next));
          return next;
        });
        return updated;
      } catch (err: any) {
        toast(String(err?.message || 'Failed to update task'));
        await refreshWorkspace({ silent: true });
        return null;
      }
    },
    [recomputeProjectsFromMessages, refreshWorkspace, toast]
  );

  const toggleReaction = useCallback(
    async (id: string, stickerId: string) => {
      const st = stickers.find((s) => s.id === stickerId);
      setAllMessages((prev) =>
        prev.map((m) => {
          if (m.id !== id) return m;
          const cur = m.reactions || [];
          const has = cur.some((r) => r.id === stickerId);
          return {
            ...m,
            reactions: has
              ? cur.filter((r) => r.id !== stickerId)
              : st
                ? [...cur, st]
                : cur,
          };
        })
      );
      try {
        await managerRef.current.getStore().toggleReaction(id, stickerId);
      } catch {
        await refreshWorkspace({ silent: true });
      }
    },
    [stickers, refreshWorkspace]
  );

  const moveMessage = useCallback(
    async (id: string, targetProjectId: string) => {
      await managerRef.current.getStore().moveMessage(id, targetProjectId);
      const targetProj = projectsRef.current.find((p) => p.id === targetProjectId);
      setAllMessages((prev) => {
        const next = prev.map((m) =>
          m.id === id
            ? {
                ...m,
                project_id: targetProjectId,
                project_name: targetProj?.name || m.project_name,
                project_icon: targetProj?.icon || m.project_icon,
                project_color: targetProj?.color || m.project_color,
              }
            : m
        );
        recomputeProjectsFromMessages(next);
        return next;
      });
      toast('Moved task');
    },
    [recomputeProjectsFromMessages, toast]
  );

  const deleteMessage = useCallback(
    async (id: string) => {
      setAllMessages((prev) => {
        const next = prev.filter((m) => m.id !== id);
        recomputeProjectsFromMessages(next);
        setDueReminders(findDueReminders(next));
        return next;
      });
      try {
        await managerRef.current.getStore().deleteMessage(id);
      } catch {
        await refreshWorkspace({ silent: true });
      }
    },
    [recomputeProjectsFromMessages, refreshWorkspace]
  );

  const deleteMessagesBulk = useCallback(
    async (ids: string[]) => {
      const idSet = new Set(ids);
      setAllMessages((prev) => {
        const next = prev.filter((m) => !idSet.has(m.id));
        recomputeProjectsFromMessages(next);
        setDueReminders(findDueReminders(next));
        return next;
      });
      try {
        await managerRef.current.getStore().deleteMessagesBulk(ids);
      } catch {
        await refreshWorkspace({ silent: true });
      }
    },
    [recomputeProjectsFromMessages, refreshWorkspace]
  );

  const updateMessagesStatusBulk = useCallback(
    async (ids: string[], status: TaskStatus) => {
      const idSet = new Set(ids);
      setAllMessages((prev) => {
        const next = prev.map((m) => (idSet.has(m.id) ? { ...m, status } : m));
        recomputeProjectsFromMessages(next);
        setDueReminders(findDueReminders(next));
        return next;
      });
      try {
        await managerRef.current.getStore().updateMessagesStatusBulk(ids, status);
      } catch {
        await refreshWorkspace({ silent: true });
      }
    },
    [recomputeProjectsFromMessages, refreshWorkspace]
  );

  const createSticker = useCallback(
    async (payload: { emoji: string; label: string; color?: string }) => {
      const st = await managerRef.current.getStore().createSticker(payload);
      setStickers((prev) => [...prev, st]);
      return st;
    },
    []
  );

  const deleteSticker = useCallback(async (id: string) => {
    await managerRef.current.getStore().deleteSticker(id);
    setStickers((prev) => prev.filter((s) => s.id !== id));
    setAllMessages((prev) =>
      prev.map((m) => ({
        ...m,
        reactions: (m.reactions || []).filter((r) => r.id !== id),
      }))
    );
  }, []);

  const setDefaultRemindType = useCallback(async (type: RemindType) => {
    const clean = await saveDefaultRemindType(type);
    setDefaultRemindTypeState(clean);
  }, []);

  const getRemindTypeForMessage = useCallback(
    (messageId?: string | null) => getMessageRemindTypeSync(messageId),
    []
  );

  const setRemindTypeForMessage = useCallback(async (messageId: string, type: RemindType) => {
    await saveMessageRemindType(messageId, type);
    scheduleNativeAlarmSync(allMessagesRef.current);
  }, [scheduleNativeAlarmSync]);

  const dismissReminder = useCallback(
    async (messageId: string) => {
      await updateMessage(messageId, { reminded_at: new Date().toISOString() });
    },
    [updateMessage]
  );

  const snoozeReminder = useCallback(
    async (messageId: string, minutes = 15) => {
      const untilIso = new Date(Date.now() + minutes * 60 * 1000).toISOString();
      await updateMessage(messageId, { remind_at: untilIso, reminded_at: null });
      toast(`Snoozed ${minutes}m`);
    },
    [updateMessage, toast]
  );

  const markReminderDone = useCallback(
    async (messageId: string) => {
      await updateMessage(messageId, { status: 'done', reminded_at: new Date().toISOString() });
      toast('Marked Done');
    },
    [updateMessage, toast]
  );

  const value = useMemo<TaskChatContextValue>(
    () => ({
      bootReady,
      splashDone,
      setSplashDone,
      mode,
      isCloud: mode === 'supabase',
      cloudConfig,
      online,
      syncing,
      syncError,
      lastSyncedAt,
      pendingOutboxCount,
      authRecord,
      unlocked,
      prefs,
      palette,
      isLight,
      hiddenCategoryIds,
      hiddenProjectIds,
      folderProjectIds,
      linkMeta,
      expenses,
      moneyAccounts,
      moneyAccountGroups,
      customMoneyCategories,
      moneySubcategories,
      moneyTags,
      spendDailyNotes,
      defaultCurrency,
      hubTabOrder,
      hubTabColors,
      defaultHubTab,
      categories,
      projects,
      stickers,
      allMessages,
      dueReminders,
      defaultRemindType,
      pendingShare,
      pendingRouteProjectId,
      toastMessage,
      toast,
      clearPendingShare: () => setPendingShare(null),
      clearPendingRouteProjectId: () => setPendingRouteProjectId(null),
      getStore: () => managerRef.current.getStore(),
      refreshWorkspace,
      connectCloud,
      disconnectCloud,
      biometricEnabled,
      setBiometricEnabled,
      unlockWithBiometrics,
      unlockWithPassword,
      setPasswordLock,
      changePasswordLock,
      removePasswordLock,
      lockAppNow,
      setThemeMode,
      saveWallpaperPrefs,
      uploadWallpaper,
      setCategoryVisibleInAll,
      setProjectVisibleInAll,
      setProjectIsFolder,
      setLinkMetaForMessage,
      saveExpenses,
      saveMoneyAccounts,
      saveMoneyAccountGroups,
      saveCustomMoneyCategories,
      saveMoneySubcategories,
      saveMoneyTags,
      saveSpendDailyNotes,
      saveDefaultCurrency,
      saveHubNavPrefs,
      createCategory,
      updateCategory,
      deleteCategory,
      createProject,
      updateProject,
      deleteProject,
      clearProjectMessages,
      sendMessage,
      retryFailedMessage,
      updateMessage,
      toggleReaction,
      moveMessage,
      deleteMessage,
      deleteMessagesBulk,
      updateMessagesStatusBulk,
      createSticker,
      deleteSticker,
      setDefaultRemindType,
      getRemindTypeForMessage,
      setRemindTypeForMessage,
      dismissReminder,
      snoozeReminder,
      markReminderDone,
      flushOutbox,
      getStorageReport: () => managerRef.current.getStore().getStorageReport(),
      getRawExportData: () => managerRef.current.getStore().getRawExportData(),
      importRawBackup: async (data) => {
        const local = managerRef.current.getLocalStore();
        if (local.importRawBackup) await local.importRawBackup(data);
        await refreshWorkspace();
      },
      clearAllLocalData: async () => {
        const local = managerRef.current.getLocalStore();
        if (local.clearAllLocalData) await local.clearAllLocalData();
        if (!managerRef.current.isConnectedToCloud()) {
          setAuthRecord(null);
          setUnlocked(true);
          await refreshWorkspace();
        }
      },
    }),
    [
      bootReady,
      splashDone,
      mode,
      cloudConfig,
      online,
      syncing,
      syncError,
      lastSyncedAt,
      pendingOutboxCount,
      authRecord,
      unlocked,
      prefs,
      palette,
      isLight,
      hiddenCategoryIds,
      hiddenProjectIds,
      folderProjectIds,
      linkMeta,
      expenses,
      moneyAccounts,
      moneyAccountGroups,
      customMoneyCategories,
      moneySubcategories,
      moneyTags,
      spendDailyNotes,
      defaultCurrency,
      hubTabOrder,
      hubTabColors,
      defaultHubTab,
      categories,
      projects,
      stickers,
      allMessages,
      dueReminders,
      defaultRemindType,
      pendingShare,
      pendingRouteProjectId,
      toastMessage,
      toast,
      refreshWorkspace,
      connectCloud,
      disconnectCloud,
      biometricEnabled,
      setBiometricEnabled,
      unlockWithBiometrics,
      unlockWithPassword,
      setPasswordLock,
      changePasswordLock,
      removePasswordLock,
      lockAppNow,
      setThemeMode,
      saveWallpaperPrefs,
      uploadWallpaper,
      setCategoryVisibleInAll,
      setProjectVisibleInAll,
      setProjectIsFolder,
      setLinkMetaForMessage,
      saveExpenses,
      saveMoneyAccounts,
      saveMoneyAccountGroups,
      saveCustomMoneyCategories,
      saveMoneySubcategories,
      saveMoneyTags,
      saveSpendDailyNotes,
      saveDefaultCurrency,
      saveHubNavPrefs,
      createCategory,
      updateCategory,
      deleteCategory,
      createProject,
      updateProject,
      deleteProject,
      clearProjectMessages,
      sendMessage,
      retryFailedMessage,
      updateMessage,
      toggleReaction,
      moveMessage,
      deleteMessage,
      deleteMessagesBulk,
      updateMessagesStatusBulk,
      createSticker,
      deleteSticker,
      setDefaultRemindType,
      getRemindTypeForMessage,
      setRemindTypeForMessage,
      dismissReminder,
      snoozeReminder,
      markReminderDone,
      flushOutbox,
    ]
  );

  return <TaskChatContext.Provider value={value}>{children}</TaskChatContext.Provider>;
}

export function useTaskChat(): TaskChatContextValue {
  const ctx = useContext(TaskChatContext);
  if (!ctx) throw new Error('useTaskChat must be used inside TaskChatProvider');
  return ctx;
}
