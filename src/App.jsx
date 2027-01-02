import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ChatPane from './components/ChatPane.jsx';
import LaunchSplash from './components/LaunchSplash.jsx';
import LoginLockScreen from './components/LoginLockScreen.jsx';
import { ThemedConfirmModal } from './components/MobileSheet.jsx';
import {
  CategoryModal,
  GlobalSearchModal,
  ProjectModal,
  SettingsModal,
} from './components/Modals.jsx';
import ReminderBanner from './components/ReminderBanner.jsx';
import Sidebar from './components/Sidebar.jsx';
import SmartViewPane from './components/SmartViewPane.jsx';
import {
  DEFAULT_WALLPAPER_PREFS,
  isPrefsPendingSync,
  loadCachedWallpaperPrefs,
  normalizeWallpaperPrefs,
  saveCachedWallpaperPrefs,
  setPrefsPendingSync,
} from './lib/wallpapers.js';
import {
  computeProjectStats,
  computeSmartViewMessages,
  filterProjectMessages,
  findDueReminders,
  isOfflineOrNetworkError,
} from './lib/helpers.js';
import {
  clearOutbox,
  enqueueOutboxItem,
  listOutboxItems,
  removeOutboxItem,
} from './lib/offlineOutbox.js';
import {
  clearCloudSnapshotCache,
  loadCloudSnapshotCache,
  saveCloudSnapshotCache,
} from './lib/cloudCache.js';
import {
  buildScopedBackup,
  getBackupFilename,
  isWeeklyBackupDue,
  parseBackupPayload,
  readBackupPrefs,
  saveBackupPrefs,
  triggerJsonDownload,
} from './lib/backup.js';
import {
  deriveEncryptionKey,
  generateHexSalt,
  hashPassword,
  isWebCryptoEncryptionAvailable,
  verifyPassword,
} from './lib/passwordCrypto.js';
import {
  drainPendingNativeAlarmActions,
  ensureNativeNotificationPermission,
  getDefaultRemindType,
  getMessageRemindType,
  initNativeReminders,
  isNativeApp,
  playReminderChime,
  pruneRemindTypesMap,
  sendBrowserNotification,
  setMessageRemindType,
  subscribeNativeReminderActions,
  syncNativeReminders,
} from './lib/reminders.js';
import { DICTATION_LANGS } from './lib/transliterate.js';
import {
  clearSessionUnlock,
  createAppStoreManager,
  getCachedCloudAuth,
  getInitialCloudPromptMode,
  isSessionUnlocked,
  markCloudPromptHandled,
  markSessionUnlocked,
  saveCachedCloudAuth,
} from './lib/store.js';
import {
  drainPendingNativeShare,
  subscribeNativeShare,
} from './lib/shareTarget.js';
import {
  getHubTabAccent,
  normalizeDefaultHubTab,
  normalizeHubTabColors,
  normalizeHubTabOrder,
  resolveStartupHubTab,
} from './lib/superFeatures.js';
import { applyWebFavicon, getStoredAppIcon } from './lib/appIcon.js';

const CloudSyncModal = lazy(() => import('./components/CloudSyncModal.jsx'));
const ShareTargetModal = lazy(() => import('./components/ShareTargetModal.jsx'));
const StorageAnalyzerModal = lazy(() => import('./components/StorageAnalyzerModal.jsx'));
const WallpaperModal = lazy(() => import('./components/WallpaperModal.jsx'));

const CLOUD_LOCK_STATE_KEY = 'taskchat_cloud_lock_state_v1';

function getLastCloudLockState() {
  try {
    return localStorage.getItem(CLOUD_LOCK_STATE_KEY) || '';
  } catch {
    return '';
  }
}

function saveLastCloudLockState(state) {
  try {
    if (!state) {
      localStorage.removeItem(CLOUD_LOCK_STATE_KEY);
    } else {
      localStorage.setItem(CLOUD_LOCK_STATE_KEY, state);
    }
  } catch {
    // ignore storage errors
  }
}

function generateClientMessageId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // fallback below
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function revokeBlobUrl(url) {
  if (typeof url === 'string' && url.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
}

function withTimeout(promise, ms = 9000, message = 'Request timed out') {
  if (!Number.isFinite(ms) || ms <= 0) return promise;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    Promise.resolve(promise).then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export default function App() {
  const managerRef = useRef(null);
  if (!managerRef.current) {
    managerRef.current = createAppStoreManager();
  }
  const manager = managerRef.current;

  const [theme, setTheme] = useState(() => localStorage.getItem('taskchat_theme') || 'dark');
  const [wallpaperPrefs, setWallpaperPrefs] = useState(
    () => loadCachedWallpaperPrefs() || DEFAULT_WALLPAPER_PREFS
  );
  const [dictationLangId, setDictationLangId] = useState(() => {
    const saved = localStorage.getItem('taskchat_dictation_lang_v1');
    return DICTATION_LANGS.some((l) => l.id === saved) ? saved : 'en-IN';
  });
  const [isCloudConnected, setIsCloudConnected] = useState(() => manager.isConnectedToCloud());
  const [cloudConfig, setCloudConfig] = useState(() => manager.getCloudConfig());
  const [cloudModal, setCloudModal] = useState({ open: false, promptMode: 'setup' });

  const [categories, setCategories] = useState([]);
  const [projects, setProjects] = useState([]);
  const [stickers, setStickers] = useState([]);
  const [allMessagesForMeta, setAllMessagesForMeta] = useState([]);
  const [activeView, setActiveView] = useState({ kind: 'project', projectId: null });
  const [hubMode, setHubMode] = useState(() =>
    resolveStartupHubTab(wallpaperPrefs.hubTabOrder, wallpaperPrefs.defaultHubTab)
  );
  const userSwitchedHubRef = useRef(false);
  const initialStartupAppliedRef = useRef(false);
  const [mobileShowChat, setMobileShowChat] = useState(false);

  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [filter, setFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightMessageId, setHighlightMessageId] = useState(null);

  const [dueReminders, setDueReminders] = useState([]);
  const notifiedIdsRef = useRef(new Set());
  const allMessagesMetaRef = useRef(null);
  const projectsMetaRef = useRef(projects);
  projectsMetaRef.current = projects;
  const wallpaperPrefsRef = useRef(wallpaperPrefs);
  wallpaperPrefsRef.current = wallpaperPrefs;
  const activeViewRef = useRef(activeView);
  activeViewRef.current = activeView;
  const filterRef = useRef(filter);
  filterRef.current = filter;
  const searchQueryRef = useRef(searchQuery);
  searchQueryRef.current = searchQuery;
  const syncingOutboxRef = useRef(false);
  const refreshSeqRef = useRef(0);
  const outboxObjectUrlsRef = useRef([]);
  const lastLocalWriteTsRef = useRef(0);
  const lastPrefsWriteTsRef = useRef(0);
  const historyDepthRef = useRef(0);
  const ignoringPopCountRef = useRef(0);
  const navStateRef = useRef({});
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );

  const revokeAllOutboxObjectUrls = useCallback(() => {
    for (const u of outboxObjectUrlsRef.current) {
      revokeBlobUrl(u);
    }
    outboxObjectUrlsRef.current = [];
  }, []);

  useEffect(() => {
    applyWebFavicon(getStoredAppIcon());
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e) => setIsMobileViewport(e.matches);
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    return () => {
      revokeAllOutboxObjectUrls();
    };
  }, [revokeAllOutboxObjectUrls]);

  const [categoryModal, setCategoryModal] = useState({ open: false, category: null });
  const [projectModal, setProjectModal] = useState({
    open: false,
    project: null,
    defaultCategoryId: null,
    defaultIsFolder: false,
    lockThreadType: false,
  });
  const [confirmDialog, setConfirmDialog] = useState(null);
  const requestConfirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        setConfirmDialog({
          ...opts,
          resolve,
        });
      }),
    []
  );
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showStorageModal, setShowStorageModal] = useState(false);
  const [showWallpaperModal, setShowWallpaperModal] = useState(false);
  const [pendingShare, setPendingShare] = useState(null);
  const [authRecord, setAuthRecord] = useState(null);
  const [unlocked, setUnlocked] = useState(false);
  const unlockedRef = useRef(unlocked);
  unlockedRef.current = unlocked;
  const [bootReady, setBootReady] = useState(false);
  const [splashMinDone, setSplashMinDone] = useState(false);
  const [splashExiting, setSplashExiting] = useState(false);
  const [splashVisible, setSplashVisible] = useState(true);

  const closeAllModals = useCallback(() => {
    setShowSettingsModal(false);
    setShowSearchModal(false);
    setShowStorageModal(false);
    setShowWallpaperModal(false);
    setPendingShare(null);
    setCloudModal({ open: false, promptMode: 'setup' });
    setProjectModal({ open: false, project: null, defaultCategoryId: null, defaultIsFolder: false });
    setCategoryModal({ open: false, category: null });
  }, []);

  const clearLockedWorkspaceState = useCallback(() => {
    allMessagesMetaRef.current = null;
    revokeAllOutboxObjectUrls();
    setMessages([]);
    setCategories([]);
    setProjects([]);
    setAllMessagesForMeta([]);
    setDueReminders([]);
    setStickers([]);
    setUnlocked(false);
    closeAllModals();
  }, [revokeAllOutboxObjectUrls, closeAllModals]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('taskchat_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('taskchat_dictation_lang_v1', dictationLangId);
  }, [dictationLangId]);

  // Keep --vvh synced with visualViewport so soft keyboards shrink modals & layout cleanly on all mobile browsers
  useEffect(() => {
    const syncViewportHeight = () => {
      const vv = window.visualViewport;
      const h = vv ? vv.height : window.innerHeight;
      if (h > 0) {
        document.documentElement.style.setProperty('--vvh', `${Math.round(h)}px`);
      }
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
    };
    syncViewportHeight();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncViewportHeight);
    window.addEventListener('resize', syncViewportHeight);
    return () => {
      vv?.removeEventListener('resize', syncViewportHeight);
      window.removeEventListener('resize', syncViewportHeight);
    };
  }, []);

  navStateRef.current = {
    isMobileViewport,
    mobileShowChat,
    showStorageModal,
    projectModalOpen: projectModal.open,
    categoryModalOpen: categoryModal.open,
    showSearchModal,
    cloudModalOpen: cloudModal.open,
    showSettingsModal,
    showWallpaperModal,
    shareModalOpen: Boolean(pendingShare),
  };

  // WhatsApp-style mobile hardware-back / swipe-back navigation (prevents closing PWA/tab/APK from chat or modals)
  useEffect(() => {
    const handleBackAction = () => {
      const st = navStateRef.current;
      if (st.showStorageModal) {
        setShowStorageModal(false);
        return true;
      }
      if (st.projectModalOpen) {
        setProjectModal({ open: false, project: null, defaultCategoryId: null, defaultIsFolder: false });
        return true;
      }
      if (st.categoryModalOpen) {
        setCategoryModal({ open: false, category: null });
        return true;
      }
      if (st.showSearchModal) {
        setShowSearchModal(false);
        return true;
      }
      if (st.cloudModalOpen) {
        markCloudPromptHandled();
        setCloudModal({ open: false, promptMode: 'setup' });
        return true;
      }
      if (st.shareModalOpen) {
        setPendingShare(null);
        return true;
      }
      if (st.showWallpaperModal) {
        setShowWallpaperModal(false);
        return true;
      }
      if (st.showSettingsModal) {
        setShowSettingsModal(false);
        return true;
      }
      if (st.isMobileViewport && st.mobileShowChat) {
        setMobileShowChat(false);
        return true;
      }
      return false;
    };

    const handlePopState = () => {
      if (ignoringPopCountRef.current > 0) {
        ignoringPopCountRef.current -= 1;
        return;
      }
      historyDepthRef.current = Math.max(0, historyDepthRef.current - 1);
      handleBackAction();
    };

    window.__taskchatHandleBack = handleBackAction;
    window.addEventListener('popstate', handlePopState);
    return () => {
      delete window.__taskchatHandleBack;
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const modalNavDepth =
    (showStorageModal ? 1 : 0) +
    (projectModal.open ? 1 : 0) +
    (categoryModal.open ? 1 : 0) +
    (showSearchModal ? 1 : 0) +
    (cloudModal.open ? 1 : 0) +
    (showSettingsModal ? 1 : 0) +
    (showWallpaperModal ? 1 : 0) +
    (pendingShare ? 1 : 0);

  const desiredNavDepth =
    bootReady && unlocked
      ? (isMobileViewport && mobileShowChat ? 1 : 0) + modalNavDepth
      : 0;

  useEffect(() => {
    const cur = historyDepthRef.current;
    if (desiredNavDepth > cur) {
      for (let i = cur + 1; i <= desiredNavDepth; i++) {
        window.history.pushState({ taskchatNavDepth: i }, '');
      }
      historyDepthRef.current = desiredNavDepth;
    } else if (desiredNavDepth < cur) {
      const delta = cur - desiredNavDepth;
      historyDepthRef.current = desiredNavDepth;
      ignoringPopCountRef.current += delta;
      window.history.go(-delta);
    }
  }, [desiredNavDepth]);

  const applyLocalMetaUpdate = useCallback((updaterFn) => {
    setAllMessagesForMeta((prevAll) => {
      const nextAll = updaterFn(prevAll);
      allMessagesMetaRef.current = nextAll;
      setProjects((prevProjs) => computeProjectStats(prevProjs, nextAll));
      return nextAll;
    });
  }, []);

  const applyWorkspaceSnapshot = useCallback((snap) => {
    if (!snap) return null;
    const cats = Array.isArray(snap.categories) ? snap.categories : [];
    const projs = Array.isArray(snap.projects) ? snap.projects : [];
    const stickList = Array.isArray(snap.stickers) ? snap.stickers : [];
    const allMsgs = Array.isArray(snap.allMessages) ? snap.allMessages : [];
    allMessagesMetaRef.current = allMsgs;
    setCategories(cats);
    setProjects(projs);
    setStickers(stickList);
    setAllMessagesForMeta(allMsgs);
    setActiveView((prev) => {
      if (prev.kind === 'project' && prev.projectId && projs.some((p) => p.id === prev.projectId)) {
        return prev;
      }
      const firstActive = projs.find((p) => !p.is_archived) || projs[0];
      return firstActive
        ? { kind: 'project', projectId: firstActive.id }
        : { kind: 'smart', view: 'pending' };
    });
    return { categories: cats, projects: projs, stickers: stickList, allMessages: allMsgs };
  }, []);

  const refreshSidebar = useCallback(async () => {
    const store = manager.getStore();
    let snap;
    if (typeof store.getWorkspaceSnapshot === 'function') {
      snap = await store.getWorkspaceSnapshot();
      allMessagesMetaRef.current = snap.allMessages;
      setCategories(snap.categories);
      setProjects(snap.projects);
      setStickers(snap.stickers);
      setAllMessagesForMeta(snap.allMessages);
    } else {
      const [cats, projs, stickList, allMsgs] = await Promise.all([
        store.getCategories(),
        store.getProjects(true),
        store.getStickers(),
        store.getAllMessages(),
      ]);
      allMessagesMetaRef.current = allMsgs;
      setCategories(cats);
      setProjects(projs);
      setStickers(stickList);
      setAllMessagesForMeta(allMsgs);
      snap = { categories: cats, projects: projs, stickers: stickList, allMessages: allMsgs };
    }
    if (manager.isConnectedToCloud()) {
      saveCloudSnapshotCache(snap);
    }
    return snap;
  }, [manager]);

  const refreshMessages = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    const store = manager.getStore();
    const cachedAll = allMessagesMetaRef.current;

    if (activeView.kind === 'project' && activeView.projectId) {
      const targetProjId = activeView.projectId;
      const params = {};
      if (filter === 'voice') {
        params.type = 'voice';
      } else if (filter === 'pinned') {
        params.pinned = true;
      } else if (filter !== 'all') {
        params.status = filter;
      }
      if (searchQuery.trim()) params.q = searchQuery.trim();

      if (!Array.isArray(cachedAll)) {
        setLoadingMessages(true);
      }
      try {
        let list = [];
        if (Array.isArray(cachedAll)) {
          list = filterProjectMessages(
            cachedAll.filter((m) => m.project_id === targetProjId),
            params
          );
        } else {
          try {
            list = await store.getProjectMessages(targetProjId, params);
          } catch (err) {
            if (!isOfflineOrNetworkError(err)) throw err;
          }
        }
        const queuedRaw = manager.isConnectedToCloud()
          ? await listOutboxItems(targetProjId)
          : [];
        if (seq !== refreshSeqRef.current) return;
        for (const u of outboxObjectUrlsRef.current) {
          URL.revokeObjectURL(u);
        }
        const createdUrls = [];
        const queuedMsgs = queuedRaw.map((q) => {
          const audioUrl = q.audioBlob ? URL.createObjectURL(q.audioBlob) : null;
          const attachUrl = q.attachmentBlob ? URL.createObjectURL(q.attachmentBlob) : null;
          if (audioUrl) createdUrls.push(audioUrl);
          if (attachUrl) createdUrls.push(attachUrl);
          return {
            id: q.id,
            project_id: q.project_id,
            type: q.type,
            content: q.content,
            audio_url: audioUrl,
            duration_ms: q.duration_ms || 0,
            waveform: q.waveform || [],
            attachment_url: attachUrl,
            attachment_name: q.attachmentName || null,
            attachment_mime: q.attachmentMime || null,
            status: q.status || 'pending',
            remind_at: q.remind_at || null,
            checklist: [],
            reactions: [],
            reply_to: q.reply_to_preview || null,
            created_at: q.created_at,
            __queuedOffline: true,
          };
        });
        outboxObjectUrlsRef.current = createdUrls;
        setMessages((prev) => {
          const pending = prev.filter(
            (m) =>
              (m.__pending || m.__failed || m.__queuedOffline) &&
              m.project_id === targetProjId &&
              !list.some((x) => x.id === m.id) &&
              !queuedMsgs.some((q) => q.id === m.id)
          );
          return [...list, ...queuedMsgs, ...pending];
        });
      } finally {
        if (seq === refreshSeqRef.current) {
          setLoadingMessages(false);
        }
      }
    } else if (activeView.kind === 'smart') {
      if (Array.isArray(cachedAll)) {
        setMessages(
          computeSmartViewMessages(activeView.view, projectsMetaRef.current, cachedAll)
        );
        return;
      }
      setLoadingMessages(true);
      try {
        const list = await store.getSmartMessages(activeView.view);
        if (seq !== refreshSeqRef.current) return;
        setMessages(list);
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err;
      } finally {
        if (seq === refreshSeqRef.current) {
          setLoadingMessages(false);
        }
      }
    }
  }, [manager, activeView, filter, searchQuery]);

  const loadWorkspace = useCallback(async () => {
    const snap = await refreshSidebar();
    const projs = snap?.projects || [];
    setActiveView((prev) => {
      if (prev.kind === 'project' && prev.projectId && projs.some((p) => p.id === prev.projectId)) {
        return prev;
      }
      const firstActive = projs.find((p) => !p.is_archived) || projs[0];
      return firstActive
        ? { kind: 'project', projectId: firstActive.id }
        : { kind: 'smart', view: 'pending' };
    });
  }, [refreshSidebar]);

  const loadAppPrefsFromStore = useCallback(async () => {
    const store = manager.getStore();
    if (typeof store.getAppPrefs !== 'function') return;
    const isCloud = manager.isConnectedToCloud();
    const cur = wallpaperPrefsRef.current;

    // If local settings changed offline while cloud was unreachable, push local UP first
    if (isCloud && isPrefsPendingSync() && typeof store.saveAppPrefs === 'function') {
      try {
        const persisted = await store.saveAppPrefs(normalizeWallpaperPrefs(cur));
        if (persisted) {
          const synced = normalizeWallpaperPrefs(persisted);
          wallpaperPrefsRef.current = synced;
          setWallpaperPrefs(synced);
          saveCachedWallpaperPrefs(synced);
          if (synced.theme === 'dark' || synced.theme === 'light') {
            setTheme(synced.theme);
          }
        }
        setPrefsPendingSync(false);
        return;
      } catch {
        // Still offline — keep dirty local settings intact until next sync
        return;
      }
    }

    const saved = await store.getAppPrefs().catch(() => null);
    if (!saved) {
      if (isCloud && cur?.updatedAt && typeof store.saveAppPrefs === 'function') {
        try {
          const persisted = await store.saveAppPrefs(normalizeWallpaperPrefs(cur));
          if (persisted) {
            const synced = normalizeWallpaperPrefs(persisted);
            wallpaperPrefsRef.current = synced;
            setWallpaperPrefs(synced);
            saveCachedWallpaperPrefs(synced);
          }
          setPrefsPendingSync(false);
        } catch {
          // keep local
        }
      }
      return;
    }

    const norm = normalizeWallpaperPrefs(saved);
    if (cur?.updatedAt && (!norm.updatedAt || cur.updatedAt > norm.updatedAt)) {
      // Local settings are newer than cloud — push local UP
      if (isCloud && typeof store.saveAppPrefs === 'function') {
        try {
          const persisted = await store.saveAppPrefs(normalizeWallpaperPrefs(cur));
          if (persisted) {
            const synced = normalizeWallpaperPrefs(persisted);
            wallpaperPrefsRef.current = synced;
            setWallpaperPrefs(synced);
            saveCachedWallpaperPrefs(synced);
          }
          setPrefsPendingSync(false);
        } catch {
          setPrefsPendingSync(true);
        }
      }
      return;
    }

    wallpaperPrefsRef.current = norm;
    setWallpaperPrefs(norm);
    saveCachedWallpaperPrefs(norm);
    setPrefsPendingSync(false);
    if (!initialStartupAppliedRef.current) {
      initialStartupAppliedRef.current = true;
      if (!userSwitchedHubRef.current) {
        setHubMode(resolveStartupHubTab(norm.hubTabOrder, norm.defaultHubTab));
      }
    }
    if (norm.theme === 'dark' || norm.theme === 'light') {
      setTheme(norm.theme);
    }
  }, [manager]);

  const loadAppPrefsRef = useRef(loadAppPrefsFromStore);
  loadAppPrefsRef.current = loadAppPrefsFromStore;
  const refreshSidebarRef = useRef(refreshSidebar);
  refreshSidebarRef.current = refreshSidebar;
  const clearLockedWorkspaceStateRef = useRef(clearLockedWorkspaceState);
  clearLockedWorkspaceStateRef.current = clearLockedWorkspaceState;

  const handleUploadWallpaper = useCallback(
    async (file) => {
      const store = manager.getStore();
      if (typeof store.uploadWallpaperBlob !== 'function') {
        throw new Error('Wallpaper upload is unavailable in this store');
      }
      return store.uploadWallpaperBlob(file);
    },
    [manager]
  );

  const handleSaveWallpaperPrefs = useCallback(
    async (nextPrefs) => {
      const norm = normalizeWallpaperPrefs({
        ...nextPrefs,
        updatedAt: nextPrefs?.updatedAt || new Date().toISOString(),
      });
      lastPrefsWriteTsRef.current = Date.now();
      // Always save locally immediately so settings work 100% offline
      wallpaperPrefsRef.current = norm;
      setWallpaperPrefs(norm);
      saveCachedWallpaperPrefs(norm);
      if (norm.theme === 'dark' || norm.theme === 'light') {
        setTheme(norm.theme);
      }
      const isCloud = manager.isConnectedToCloud();
      if (isCloud) {
        setPrefsPendingSync(true);
      }
      const store = manager.getStore();
      if (typeof store.saveAppPrefs === 'function') {
        try {
          const persisted = await store.saveAppPrefs(norm);
          if (persisted) {
            const synced = normalizeWallpaperPrefs(persisted);
            wallpaperPrefsRef.current = synced;
            setWallpaperPrefs(synced);
            saveCachedWallpaperPrefs(synced);
          }
          setPrefsPendingSync(false);
        } catch {
          // Offline or transient cloud failure — keep local prefs & dirty flag to sync when online
        }
      }
    },
    [manager]
  );

  const handleToggleTheme = useCallback(() => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    handleSaveWallpaperPrefs({
      ...wallpaperPrefs,
      theme: nextTheme,
      updatedAt: new Date().toISOString(),
    }).catch(() => {
      setTheme(nextTheme);
    });
  }, [theme, wallpaperPrefs, handleSaveWallpaperPrefs]);

  const handleUpdateLinkMeta = useCallback(
    (messageId, meta) => {
      const cur = { ...(wallpaperPrefsRef.current?.linkMeta || {}) };
      if (!meta?.tag && !meta?.price) {
        delete cur[messageId];
      } else {
        cur[messageId] = {
          ...(meta.tag ? { tag: meta.tag } : {}),
          ...(meta.price ? { price: meta.price } : {}),
        };
      }
      handleSaveWallpaperPrefs({
        ...wallpaperPrefsRef.current,
        linkMeta: cur,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    },
    [handleSaveWallpaperPrefs]
  );

  const handleSaveExpenses = useCallback(
    (nextExpenses) => {
      handleSaveWallpaperPrefs({
        ...wallpaperPrefsRef.current,
        expenses: nextExpenses,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    },
    [handleSaveWallpaperPrefs]
  );

  const handleSaveMoneyAccounts = useCallback(
    (nextAccounts) => {
      handleSaveWallpaperPrefs({
        ...wallpaperPrefsRef.current,
        moneyAccounts: nextAccounts,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    },
    [handleSaveWallpaperPrefs]
  );

  const handleSaveMoneyAccountGroups = useCallback(
    (nextGroups) => {
      handleSaveWallpaperPrefs({
        ...wallpaperPrefsRef.current,
        moneyAccountGroups: nextGroups,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    },
    [handleSaveWallpaperPrefs]
  );

  const handleSaveCustomMoneyCategories = useCallback(
    (nextCats) => {
      handleSaveWallpaperPrefs({
        ...wallpaperPrefsRef.current,
        customMoneyCategories: nextCats,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    },
    [handleSaveWallpaperPrefs]
  );

  const handleSaveMoneySubcategories = useCallback(
    (nextSubs) => {
      handleSaveWallpaperPrefs({
        ...wallpaperPrefsRef.current,
        moneySubcategories: nextSubs,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    },
    [handleSaveWallpaperPrefs]
  );

  const handleSaveMoneyTags = useCallback(
    (nextTags) => {
      handleSaveWallpaperPrefs({
        ...wallpaperPrefsRef.current,
        moneyTags: nextTags,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    },
    [handleSaveWallpaperPrefs]
  );

  const handleSaveSpendDailyNotes = useCallback(
    (nextNotes) => {
      handleSaveWallpaperPrefs({
        ...wallpaperPrefsRef.current,
        spendDailyNotes: nextNotes,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    },
    [handleSaveWallpaperPrefs]
  );

  const handleSaveDefaultCurrency = useCallback(
    (nextCur) => {
      handleSaveWallpaperPrefs({
        ...wallpaperPrefsRef.current,
        defaultCurrency: nextCur,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    },
    [handleSaveWallpaperPrefs]
  );

  const handleChangeHubMode = useCallback((nextMode) => {
    userSwitchedHubRef.current = true;
    setHubMode(nextMode);
  }, []);

  const handleSaveHubNavPrefs = useCallback(
    (patch) => {
      const cur = wallpaperPrefsRef.current || DEFAULT_WALLPAPER_PREFS;
      handleSaveWallpaperPrefs({
        ...cur,
        ...(patch?.hubTabOrder ? { hubTabOrder: normalizeHubTabOrder(patch.hubTabOrder) } : {}),
        ...(patch?.hubTabColors ? { hubTabColors: normalizeHubTabColors(patch.hubTabColors) } : {}),
        ...(patch?.defaultHubTab ? { defaultHubTab: normalizeDefaultHubTab(patch.defaultHubTab) } : {}),
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    },
    [handleSaveWallpaperPrefs]
  );

  const syncAuthAndWorkspace = useCallback(
    async (showCloudPromptIfNeeded = false, { timeoutMs = 0 } = {}) => {
      const store = manager.getStore();
      const cloudMode = manager.isConnectedToCloud();
      const authReq =
        typeof store.getAuthRecord === 'function' ? store.getAuthRecord() : Promise.resolve(null);
      const rec = await (timeoutMs > 0 ? withTimeout(authReq, timeoutMs) : authReq);
      if (cloudMode) {
        saveCachedCloudAuth(rec);
        saveLastCloudLockState(rec?.password_hash ? 'locked' : 'open');
      }
      setAuthRecord(rec);
      const ok = await isSessionUnlocked(rec, cloudMode, manager.getLocalStore());
      setUnlocked(ok);
      if (ok) {
        const wsReq = Promise.all([loadWorkspace(), loadAppPrefsFromStore()]);
        await (timeoutMs > 0 ? withTimeout(wsReq, timeoutMs) : wsReq);
        if (showCloudPromptIfNeeded) {
          const promptMode = getInitialCloudPromptMode(cloudMode);
          if (promptMode) {
            setCloudModal({ open: true, promptMode });
          }
        }
      }
    },
    [loadWorkspace, loadAppPrefsFromStore, manager]
  );

  // Hold YouTube/Hotstar-style launch animation for at least ~1.15s, or longer if background boot is still running
  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const minMs = reducedMotion ? 260 : 1150;
    const timer = setTimeout(() => setSplashMinDone(true), minMs);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!bootReady || !splashMinDone || !splashVisible) return;
    setSplashExiting(true);
    const doneTimer = setTimeout(() => setSplashVisible(false), 320);
    return () => clearTimeout(doneTimer);
  }, [bootReady, splashMinDone, splashVisible]);

  // Instant local-first startup + background Cloud sync (slow/offline net never blocks app opening)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const cloudMode = manager.isConnectedToCloud();
      let openedFromLocalCache = false;

      if (cloudMode) {
        const cachedAuth = getCachedCloudAuth();
        const lockState = getLastCloudLockState();
        const hasKnownAuthState = Boolean(cachedAuth) || lockState === 'open';
        if (hasKnownAuthState) {
          const localUnlocked = await isSessionUnlocked(
            cachedAuth,
            true,
            manager.getLocalStore()
          );
          if (!cancelled) {
            setAuthRecord(cachedAuth);
            setUnlocked(localUnlocked);
          }
          if (localUnlocked) {
            const cachedSnap = await loadCloudSnapshotCache();
            if (!cancelled && cachedSnap) {
              applyWorkspaceSnapshot(cachedSnap);
              openedFromLocalCache = true;
              setBootReady(true);
            } else if (!cancelled && typeof navigator !== 'undefined' && !navigator.onLine) {
              openedFromLocalCache = true;
              setBootReady(true);
            }
          } else if (!cancelled) {
            openedFromLocalCache = true;
            setBootReady(true);
          }
        }
      }

      const syncPromise = (async () => {
        try {
          await syncAuthAndWorkspace(true, cloudMode ? { timeoutMs: 9000 } : undefined);
        } catch (err) {
          if (cancelled) return;
          // Only fall back to local IndexedDB on auth/config errors, not when temporarily offline/slow
          if (manager.isConnectedToCloud() && !isOfflineOrNetworkError(err)) {
            manager.disconnectCloud();
            saveLastCloudLockState('');
            await clearCloudSnapshotCache();
            setIsCloudConnected(false);
            setCloudConfig(null);
            await syncAuthAndWorkspace(true);
          } else if (manager.isConnectedToCloud() && !openedFromLocalCache) {
            const cachedAuth = getCachedCloudAuth();
            if (cachedAuth) {
              setAuthRecord(cachedAuth);
              const ok = await isSessionUnlocked(cachedAuth, true, manager.getLocalStore());
              setUnlocked(ok);
              if (ok) {
                const cachedSnap = await loadCloudSnapshotCache();
                if (!cancelled && cachedSnap) applyWorkspaceSnapshot(cachedSnap);
              }
            } else if (getLastCloudLockState() !== 'open') {
              setAuthRecord({
                username: 'owner',
                password_hash: '__offline_auth_required__',
                hint: 'Reconnect to the internet to verify your Cloud password.',
                __offlineAuthPlaceholder: true,
              });
              setUnlocked(false);
            } else {
              setAuthRecord(null);
              setUnlocked(true);
            }
          }
        }
      })();

      if (openedFromLocalCache) {
        return;
      }

      try {
        if (cloudMode) {
          // Never hang on the splash screen longer than ~3s on slow mobile networks
          await Promise.race([
            syncPromise,
            new Promise((resolve) => setTimeout(resolve, 3000)),
          ]);
        } else {
          await syncPromise;
        }
      } finally {
        if (!cancelled) {
          setBootReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [manager, syncAuthAndWorkspace, applyWorkspaceSnapshot]);

  // Re-check Cloud auth automatically on reconnect when locked in Cloud mode
  useEffect(() => {
    if (!bootReady || unlocked || !isCloudConnected) return undefined;
    const onOnlineRecheck = () => {
      syncAuthAndWorkspace(false).catch(() => {});
    };
    window.addEventListener('online', onOnlineRecheck);
    return () => window.removeEventListener('online', onOnlineRecheck);
  }, [bootReady, unlocked, isCloudConnected, syncAuthAndWorkspace]);

  useEffect(() => {
    if (!bootReady || !unlocked) return;
    refreshMessages();
  }, [bootReady, unlocked, refreshMessages]);

  // Auto-sync temporary offline outbox to Supabase Cloud as soon as internet is back
  const flushOfflineOutbox = useCallback(async () => {
    if (!isCloudConnected || !unlocked || syncingOutboxRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const queued = await listOutboxItems();
    if (!queued.length) return;

    syncingOutboxRef.current = true;
    let flushedAny = false;
    try {
      const store = manager.getStore();
      for (const item of queued) {
        const payload = {
          id: item.clientMessageId || undefined,
          content: item.content,
          status: item.status,
          remind_at: item.remind_at,
          reply_to_id: item.reply_to_id,
          reply_to_preview: item.reply_to_preview,
          duration_ms: item.duration_ms,
          waveform: item.waveform,
          audioBlob: item.audioBlob || null,
          attachmentFile: item.attachmentBlob
            ? new File([item.attachmentBlob], item.attachmentName || 'attachment', {
                type: item.attachmentMime || 'application/octet-stream',
              })
            : null,
        };
        try {
          const saved = await store.createMessage(item.project_id, payload);
          await removeOutboxItem(item.id);
          lastLocalWriteTsRef.current = Date.now();
          flushedAny = true;
          if (saved) {
            if (saved.remind_at && item.remind_type) {
              setMessageRemindType(saved.id, item.remind_type);
            }
            const projMeta = projectsMetaRef.current.find((p) => p.id === item.project_id);
            const enrichedSaved = {
              ...saved,
              project_name: saved.project_name || projMeta?.name,
              project_icon: saved.project_icon || projMeta?.icon || '📁',
              project_color: saved.project_color || projMeta?.color || '#10b981',
            };
            const isViewingTargetProject =
              activeViewRef.current.kind === 'project' &&
              activeViewRef.current.projectId === item.project_id;
            setMessages((prev) => {
              const removed = prev.find((m) => m.id === item.id);
              if (removed) {
                revokeBlobUrl(removed.audio_url);
                revokeBlobUrl(removed.attachment_url);
                outboxObjectUrlsRef.current = outboxObjectUrlsRef.current.filter(
                  (u) => u !== removed.audio_url && u !== removed.attachment_url
                );
              }
              const withoutQueued = prev.filter((m) => m.id !== item.id);
              if (!isViewingTargetProject) return withoutQueued;
              return withoutQueued.some((m) => m.id === enrichedSaved.id)
                ? withoutQueued.map((m) => (m.id === enrichedSaved.id ? enrichedSaved : m))
                : [...withoutQueued, enrichedSaved];
            });
            applyLocalMetaUpdate((prevAll) =>
              prevAll.some((m) => m.id === enrichedSaved.id)
                ? prevAll.map((m) => (m.id === enrichedSaved.id ? enrichedSaved : m))
                : [...prevAll, enrichedSaved]
            );
          }
        } catch (err) {
          if (isOfflineOrNetworkError(err)) {
            break; // Stop and wait for next online signal
          }
          // Non-network / validation error: remove poisoned item from outbox and surface failure in UI
          await removeOutboxItem(item.id).catch(() => {});
          setMessages((prev) =>
            prev.map((m) =>
              m.id === item.id
                ? {
                    ...m,
                    __pending: false,
                    __queuedOffline: false,
                    __failed: true,
                    __error: err?.message || 'Sync failed',
                    __payload: m.__payload || payload,
                  }
                : m
            )
          );
        }
      }
      if (flushedAny) {
        await refreshSidebar().catch(() => {});
      }
    } finally {
      syncingOutboxRef.current = false;
    }
  }, [isCloudConnected, unlocked, manager, refreshSidebar, applyLocalMetaUpdate]);

  const lastCloudAutoSyncRef = useRef(0);

  useEffect(() => {
    if (!bootReady || !unlocked || !isCloudConnected) return;
    flushOfflineOutbox();

    const syncFromCloud = async (force = false) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const now = Date.now();
      if (!force && now - lastCloudAutoSyncRef.current < 4000) return;
      if (!force && now - lastLocalWriteTsRef.current < 1500) return;
      lastCloudAutoSyncRef.current = now;
      try {
        const store = manager.getStore();
        if (typeof store.getAuthRecord === 'function') {
          const rec = await store.getAuthRecord();
          saveCachedCloudAuth(rec);
          saveLastCloudLockState(rec?.password_hash ? 'locked' : 'open');
          setAuthRecord(rec);
          const ok = await isSessionUnlocked(rec, true, manager.getLocalStore());
          if (!ok) {
            clearLockedWorkspaceStateRef.current();
            return;
          }
        }
        await flushOfflineOutbox();
        const tasks = [loadWorkspace()];
        if (Date.now() - lastPrefsWriteTsRef.current >= 2000) {
          tasks.push(loadAppPrefsFromStore());
        }
        await Promise.all(tasks);
        await refreshMessages();
      } catch {
        // ignore transient errors during background sync
      }
    };

    const onOnline = () => syncFromCloud(true);
    const onFocus = () => syncFromCloud(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncFromCloud(false);
      }
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    const id = setInterval(() => {
      flushOfflineOutbox();
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncFromCloud(false);
      }
    }, 20000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(id);
    };
  }, [
    bootReady,
    unlocked,
    isCloudConnected,
    manager,
    flushOfflineOutbox,
    loadWorkspace,
    loadAppPrefsFromStore,
    refreshMessages,
  ]);

  // Supabase Realtime sync when connected (debounced, skips self-write echoes & duplicate fetches)
  useEffect(() => {
    const store = manager.getStore();
    if (!isCloudConnected || typeof store.subscribeRealtime !== 'function') return;
    let debounceTimer = null;
    const pendingTables = new Set();

    const unsub = store.subscribeRealtime((evt) => {
      if (evt?.table) pendingTables.add(evt.table);
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(async () => {
        const tables = new Set(pendingTables);
        pendingTables.clear();
        const isSelfEcho =
          Date.now() - lastLocalWriteTsRef.current < 2000 && !tables.has('app_auth');
        if (isSelfEcho) return;

        try {
          let ok = unlockedRef.current;
          if (tables.has('app_auth') || tables.size === 0) {
            const rec =
              typeof store.getAuthRecord === 'function' ? await store.getAuthRecord() : null;
            saveCachedCloudAuth(rec);
            saveLastCloudLockState(rec?.password_hash ? 'locked' : 'open');
            setAuthRecord(rec);
            ok = await isSessionUnlocked(rec, true, manager.getLocalStore());
            if (!ok) {
              clearLockedWorkspaceStateRef.current();
              return;
            }
            setUnlocked(true);
            if (Date.now() - lastPrefsWriteTsRef.current >= 2000) {
              await loadAppPrefsRef.current();
            }
          }
          if (ok) {
            const snap = await refreshSidebarRef.current();
            const allMsgs = snap?.allMessages || [];
            const curView = activeViewRef.current;
            const curFilter = filterRef.current;
            const curSearch = searchQueryRef.current;
            if (curView.kind === 'project' && curView.projectId) {
              const params = {};
              if (curFilter === 'voice') params.type = 'voice';
              else if (curFilter === 'pinned') params.pinned = true;
              else if (curFilter !== 'all') params.status = curFilter;
              if (curSearch.trim()) params.q = curSearch.trim();
              const projMsgs = allMsgs.filter((m) => m.project_id === curView.projectId);
              const filtered = filterProjectMessages(projMsgs, params);
              setMessages((prev) => {
                const pending = prev.filter(
                  (m) =>
                    (m.__pending || m.__failed || m.__queuedOffline) &&
                    m.project_id === curView.projectId &&
                    !filtered.some((x) => x.id === m.id)
                );
                return [...filtered, ...pending];
              });
            } else if (curView.kind === 'smart') {
              setMessages(computeSmartViewMessages(curView.view, snap?.projects || [], allMsgs));
            }
          }
        } catch {
          // ignore transient realtime refresh errors
        }
      }, 450);
    });
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsub();
    };
  }, [isCloudConnected, manager]);

  // Background Reminder checker (every 15s + on data change) + Native Android Alarm sync
  useEffect(() => {
    if (!unlocked) {
      setDueReminders((prev) => (prev.length === 0 ? prev : []));
      return undefined;
    }
    const checkReminders = () => {
      if (!unlockedRef.current) return;
      const due = findDueReminders(allMessagesForMeta, Date.now());
      setDueReminders((prev) => {
        if (
          prev.length === due.length &&
          prev.every((p, idx) => p.id === due[idx].id && p.remind_at === due[idx].remind_at)
        ) {
          return prev;
        }
        return due;
      });
      let shouldChime = false;
      let chimeIsAlarm = false;
      for (const item of due) {
        if (!notifiedIdsRef.current.has(item.id)) {
          notifiedIdsRef.current.add(item.id);
          const rType = getMessageRemindType(item.id);
          shouldChime = true;
          if (rType === 'alarm') chimeIsAlarm = true;
          if (!isNativeApp() && rType !== 'in_app') {
            sendBrowserNotification(
              `SelfSpace ${rType === 'alarm' ? 'Alarm' : 'Reminder'}${item.project_name ? ` — ${item.project_name}` : ''}`,
              item.content || (item.type === 'voice' ? 'Voice task due now' : 'Scheduled task')
            );
          }
        }
      }
      if (shouldChime) {
        playReminderChime(chimeIsAlarm);
      }
    };
    checkReminders();
    if (allMessagesForMeta.length > 0) {
      pruneRemindTypesMap(allMessagesForMeta);
    }
    if (isNativeApp()) {
      syncNativeReminders(allMessagesForMeta).catch(() => {});
    }
    const timer = setInterval(checkReminders, 15000);
    return () => clearInterval(timer);
  }, [allMessagesForMeta, unlocked]);

  const nativeActionHandlersRef = useRef({});
  useEffect(() => {
    if (!isNativeApp()) return undefined;
    initNativeReminders().catch(() => {});
    const unsub = subscribeNativeReminderActions({
      onOpen: (projectId, messageId) => {
        if (unlockedRef.current && projectId) {
          nativeActionHandlersRef.current.onOpen?.(projectId, messageId);
        }
      },
      onMarkDone: (messageId) => {
        if (unlockedRef.current) {
          nativeActionHandlersRef.current.onMarkDone?.(messageId);
        }
      },
      onSnooze: (messageId, mins) => {
        if (unlockedRef.current) {
          nativeActionHandlersRef.current.onSnooze?.(messageId, mins);
        }
      },
    });
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!isNativeApp() || !bootReady || !unlocked) return undefined;
    const processPendingAlarmActions = async () => {
      const actions = await drainPendingNativeAlarmActions();
      for (const act of actions) {
        if (act?.action === 'done' && act.messageId) {
          nativeActionHandlersRef.current.onMarkDone?.(act.messageId);
        } else if (act?.action === 'snooze_15' && act.messageId) {
          nativeActionHandlersRef.current.onSnooze?.(act.messageId, 15);
        }
      }
    };
    const processPendingShare = async () => {
      const incoming = await drainPendingNativeShare();
      if (incoming) {
        setPendingShare(incoming);
      }
    };
    processPendingAlarmActions();
    processPendingShare();
    const unsubShare = subscribeNativeShare((incoming) => {
      if (unlockedRef.current && incoming) {
        setPendingShare(incoming);
      }
    });
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        processPendingAlarmActions();
        processPendingShare();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      unsubShare();
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [bootReady, unlocked]);

  // Keyboard shortcut Ctrl+K / Cmd+K
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearchModal((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activeProjects = useMemo(() => projects.filter((p) => !p.is_archived), [projects]);
  const archivedProjects = useMemo(() => projects.filter((p) => p.is_archived), [projects]);
  const currentProject = useMemo(
    () =>
      activeView.kind === 'project'
        ? projects.find((p) => p.id === activeView.projectId) || null
        : null,
    [projects, activeView]
  );

  const smartCounts = useMemo(() => {
    const activeIds = new Set(activeProjects.map((p) => p.id));
    const remCount = allMessagesForMeta.filter(
      (m) =>
        activeIds.has(m.project_id) &&
        Boolean(m.remind_at) &&
        m.status !== 'done' &&
        m.status !== 'not_happened'
    ).length;
    return {
      pending: activeProjects.reduce((acc, p) => acc + (p.pending_count || 0), 0),
      voice: activeProjects.reduce((acc, p) => acc + (p.voice_count || 0), 0),
      reminders: remCount,
    };
  }, [activeProjects, allMessagesForMeta]);

  const handleSelectProject = (projectId, targetMessageId = null) => {
    setMessages((prev) => {
      for (const m of prev) {
        if (m.__failed || m.__queuedOffline) {
          revokeBlobUrl(m.audio_url);
          revokeBlobUrl(m.attachment_url);
        }
      }
      return [];
    });
    setActiveView({ kind: 'project', projectId });
    userSwitchedHubRef.current = true;
    setHubMode('chats');
    setFilter('all');
    setSearchQuery('');
    setHighlightMessageId(targetMessageId);
    setMobileShowChat(true);
  };

  const handleSelectSmartView = (view) => {
    setMessages((prev) => {
      for (const m of prev) {
        if (m.__failed || m.__queuedOffline) {
          revokeBlobUrl(m.audio_url);
          revokeBlobUrl(m.attachment_url);
        }
      }
      return [];
    });
    setActiveView({ kind: 'smart', view });
    userSwitchedHubRef.current = true;
    setHubMode('chats');
    setHighlightMessageId(null);
    setMobileShowChat(true);
  };

  const handleSaveCategory = async (payload) => {
    lastLocalWriteTsRef.current = Date.now();
    const { showInAll = true, ...categoryPayload } = payload || {};
    const store = manager.getStore();
    let savedCat = null;
    if (categoryModal.category) {
      savedCat = await store.updateCategory(categoryModal.category.id, categoryPayload);
    } else {
      savedCat = await store.createCategory(categoryPayload);
    }
    const targetId = savedCat?.id || categoryModal.category?.id;
    if (targetId) {
      const currentHidden = Array.isArray(wallpaperPrefsRef.current?.hiddenCategoryIds)
        ? wallpaperPrefsRef.current.hiddenCategoryIds
        : [];
      const wasHidden = currentHidden.includes(targetId);
      const shouldHide = !showInAll;
      if (wasHidden !== shouldHide) {
        const nextHidden = shouldHide
          ? [...currentHidden, targetId]
          : currentHidden.filter((id) => id !== targetId);
        handleSaveWallpaperPrefs({
          ...wallpaperPrefsRef.current,
          hiddenCategoryIds: nextHidden,
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }
    }
    await refreshSidebar();
  };

  const handleDeleteCategory = async (cat, opts = {}) => {
    if (!opts?.skipConfirm) {
      const ok = await requestConfirm({
        title: 'Delete category?',
        message: `Delete category "${cat.name}"? Projects inside will move to General.`,
        confirmLabel: 'Delete',
        danger: true,
      });
      if (!ok) return false;
    }
    lastLocalWriteTsRef.current = Date.now();
    await manager.getStore().deleteCategory(cat.id);
    const currentHidden = Array.isArray(wallpaperPrefsRef.current?.hiddenCategoryIds)
      ? wallpaperPrefsRef.current.hiddenCategoryIds
      : [];
    if (currentHidden.includes(cat.id)) {
      handleSaveWallpaperPrefs({
        ...wallpaperPrefsRef.current,
        hiddenCategoryIds: currentHidden.filter((id) => id !== cat.id),
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    }
    await refreshSidebar();
    return true;
  };

  const handleSaveProject = async (payload) => {
    lastLocalWriteTsRef.current = Date.now();
    const { showInAll = true, isFolder = false, ...projectPayload } = payload || {};
    const store = manager.getStore();
    let savedProj = null;
    if (projectModal.project) {
      savedProj = await store.updateProject(projectModal.project.id, projectPayload);
      await refreshSidebar();
    } else {
      savedProj = await store.createProject(projectPayload);
      await refreshSidebar();
    }
    const targetId = savedProj?.id || projectModal.project?.id;
    if (targetId) {
      const currentHidden = Array.isArray(wallpaperPrefsRef.current?.hiddenProjectIds)
        ? wallpaperPrefsRef.current.hiddenProjectIds
        : [];
      const currentFolders = Array.isArray(wallpaperPrefsRef.current?.folderProjectIds)
        ? wallpaperPrefsRef.current.folderProjectIds
        : [];
      const wasHidden = currentHidden.includes(targetId);
      const shouldHide = !showInAll;
      const wasFolder = currentFolders.includes(targetId);
      const shouldFolder = Boolean(isFolder);
      if (wasHidden !== shouldHide || wasFolder !== shouldFolder) {
        const nextHidden = shouldHide
          ? (wasHidden ? currentHidden : [...currentHidden, targetId])
          : currentHidden.filter((id) => id !== targetId);
        const nextFolders = shouldFolder
          ? (wasFolder ? currentFolders : [...currentFolders, targetId])
          : currentFolders.filter((id) => id !== targetId);
        handleSaveWallpaperPrefs({
          ...wallpaperPrefsRef.current,
          hiddenProjectIds: nextHidden,
          folderProjectIds: nextFolders,
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }
    }
  };

  const handleUpdateProject = async (id, payload) => {
    lastLocalWriteTsRef.current = Date.now();
    await manager.getStore().updateProject(id, payload);
    await refreshSidebar();
  };

  const handleDeleteProject = async (project, opts = {}) => {
    if (!opts?.skipConfirm) {
      const isFld = (wallpaperPrefsRef.current?.folderProjectIds || []).includes(project.id);
      const ok = await requestConfirm({
        title: isFld ? 'Delete folder?' : 'Delete project?',
        message: `Permanently delete "${project.name}" and all its items?`,
        confirmLabel: 'Delete',
        danger: true,
      });
      if (!ok) return false;
    }
    lastLocalWriteTsRef.current = Date.now();
    if (activeView.kind === 'project' && activeView.projectId === project.id) {
      const remaining = projects.filter((p) => p.id !== project.id);
      const next = remaining.find((p) => !p.is_archived) || remaining[0];
      revokeAllOutboxObjectUrls();
      setMessages([]);
      setActiveView(next ? { kind: 'project', projectId: next.id } : { kind: 'smart', view: 'pending' });
      setMobileShowChat(false);
    }
    const queued = await listOutboxItems(project.id);
    for (const q of queued) {
      await removeOutboxItem(q.id);
    }
    await manager.getStore().deleteProject(project.id);
    const currentHiddenProjects = Array.isArray(wallpaperPrefsRef.current?.hiddenProjectIds)
      ? wallpaperPrefsRef.current.hiddenProjectIds
      : [];
    const currentFolderProjects = Array.isArray(wallpaperPrefsRef.current?.folderProjectIds)
      ? wallpaperPrefsRef.current.folderProjectIds
      : [];
    if (currentHiddenProjects.includes(project.id) || currentFolderProjects.includes(project.id)) {
      handleSaveWallpaperPrefs({
        ...wallpaperPrefsRef.current,
        hiddenProjectIds: currentHiddenProjects.filter((id) => id !== project.id),
        folderProjectIds: currentFolderProjects.filter((id) => id !== project.id),
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
    }
    await refreshSidebar();
    return true;
  };

  const handleClearProjectChat = async (project, { onlyDone = false, skipConfirm = false } = {}) => {
    if (!project) return false;
    if (!skipConfirm) {
      const isFld = (wallpaperPrefsRef.current?.folderProjectIds || []).includes(project.id);
      const ok = await requestConfirm({
        title: onlyDone ? 'Clear done tasks?' : isFld ? 'Clear folder?' : 'Clear chat?',
        message: onlyDone
          ? `Clear all completed (Done) tasks & their media in "${project.name}"?`
          : `Clear ALL items, voice notes, and attachments in "${project.name}"? The ${isFld ? 'folder' : 'project'} itself will remain.`,
        confirmLabel: 'Clear',
        danger: true,
      });
      if (!ok) return false;
    }

    lastLocalWriteTsRef.current = Date.now();
    const store = manager.getStore();
    const projMsgs = await store.getProjectMessages(project.id);
    const targetMsgs = onlyDone ? projMsgs.filter((m) => m.status === 'done') : projMsgs;
    const ids = targetMsgs.map((m) => m.id);
    if (ids.length > 0) {
      await store.deleteMessagesBulk(ids);
    }
    if (!onlyDone) {
      const queued = await listOutboxItems(project.id);
      for (const q of queued) {
        await removeOutboxItem(q.id);
      }
      revokeAllOutboxObjectUrls();
    }
    if (activeView.kind === 'project' && activeView.projectId === project.id) {
      if (onlyDone) {
        const idSet = new Set(ids);
        setMessages((prev) => prev.filter((m) => !idSet.has(m.id)));
      } else {
        setMessages([]);
      }
    }
    await refreshSidebar();
    return true;
  };

  const handleExportProjectChat = async (project) => {
    if (!project) return;
    const store = manager.getStore();
    const list = await store.getProjectMessages(project.id);
    const lines = [
      `SelfSpace Export — ${project.name}`,
      `Exported: ${new Date().toLocaleString()}`,
      `Total items: ${list.length}`,
      '----------------------------------------',
      '',
    ];
    for (const m of list) {
      const ts = m.created_at ? new Date(m.created_at).toLocaleString() : '';
      const statusTag = String(m.status || 'pending').toUpperCase();
      const mediaTag =
        m.type === 'voice'
          ? `[Voice Note ${Math.round((m.duration_ms || 0) / 1000)}s]`
          : m.type === 'file'
            ? `[File: ${m.attachment_name || 'Attachment'}]`
            : '';
      const body = [mediaTag, m.content].filter(Boolean).join(' ');
      lines.push(`[${ts}] [${statusTag}] ${body}`);
      if (Array.isArray(m.checklist) && m.checklist.length > 0) {
        for (const c of m.checklist) {
          lines.push(`   - [${c.done ? 'x' : ' '}] ${c.text}`);
        }
      }
      if (Array.isArray(m.reactions) && m.reactions.length > 0) {
        lines.push(`   Reactions: ${m.reactions.map((r) => `${r.emoji} ${r.label}`).join(', ')}`);
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug =
      String(project.name || 'project')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'project';
    a.href = url;
    a.download = `selfspace-${slug}-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkMarkDone = async (ids) => {
    if (!ids || ids.length === 0) return;
    const store = manager.getStore();
    const persistedIds = ids.filter(
      (id) => !String(id).startsWith('temp-') && !String(id).startsWith('outbox-')
    );
    if (persistedIds.length === 0) return;

    const updatedMap = new Map();
    if (typeof store.updateMessagesStatusBulk === 'function') {
      const updatedRows = await store.updateMessagesStatusBulk(persistedIds, 'done');
      for (const u of updatedRows || []) {
        if (u?.id) updatedMap.set(u.id, u);
      }
    } else {
      for (const id of persistedIds) {
        const updated = await store.updateMessage(id, { status: 'done' });
        if (updated) updatedMap.set(id, updated);
      }
    }
    if (updatedMap.size > 0) {
      lastLocalWriteTsRef.current = Date.now();
      setMessages((prev) => prev.map((m) => updatedMap.get(m.id) || m));
      applyLocalMetaUpdate((prevAll) => prevAll.map((m) => updatedMap.get(m.id) || m));
    }
  };

  const handleSendMessage = async (payload, targetProjectOverride = null) => {
    const targetProject = targetProjectOverride || currentProject;
    if (!targetProject) return;
    const targetProjectId = targetProject.id;
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const tempAudioUrl = payload.audioBlob ? URL.createObjectURL(payload.audioBlob) : null;
    const tempAttachUrl = payload.attachmentFile
      ? URL.createObjectURL(payload.attachmentFile)
      : null;

    const pendingLabel = isCloudConnected
      ? payload.audioBlob
        ? 'Uploading voice...'
        : 'Saving to Cloud...'
      : 'Saving...';

    const optimisticMsg = {
      id: tempId,
      project_id: targetProjectId,
      type: payload.audioBlob ? 'voice' : payload.attachmentFile ? 'file' : 'text',
      content: String(payload.content || '').trim(),
      audio_url: tempAudioUrl,
      duration_ms: payload.duration_ms || 0,
      waveform: Array.isArray(payload.waveform) ? payload.waveform : [],
      attachment_url: tempAttachUrl,
      attachment_name: payload.attachmentFile?.name || null,
      attachment_mime: payload.attachmentFile?.type || null,
      status: payload.status || 'pending',
      remind_at: payload.remind_at || null,
      checklist: [],
      reactions: [],
      reply_to: payload.reply_to_preview || null,
      created_at: new Date().toISOString(),
      __pending: true,
      __pendingLabel: pendingLabel,
      __payload: payload,
    };

    setHighlightMessageId(null);
    setMessages((prev) => [...prev, optimisticMsg]);

    const queueOfflineFallback = async () => {
      const outboxId = `outbox-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const clientMessageId = generateClientMessageId();
      await enqueueOutboxItem({
        id: outboxId,
        clientMessageId,
        project_id: targetProjectId,
        type: optimisticMsg.type,
        content: optimisticMsg.content,
        status: optimisticMsg.status,
        remind_at: optimisticMsg.remind_at,
        remind_type: payload.remind_type || null,
        reply_to_id: payload.reply_to_id || null,
        reply_to_preview: payload.reply_to_preview || null,
        duration_ms: optimisticMsg.duration_ms,
        waveform: optimisticMsg.waveform,
        audioBlob: payload.audioBlob || null,
        audioMime: payload.audioBlob?.type || null,
        attachmentBlob: payload.attachmentFile || null,
        attachmentName: payload.attachmentFile?.name || null,
        attachmentMime: payload.attachmentFile?.type || null,
        created_at: optimisticMsg.created_at,
      });
      if (tempAudioUrl) outboxObjectUrlsRef.current.push(tempAudioUrl);
      if (tempAttachUrl) outboxObjectUrlsRef.current.push(tempAttachUrl);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempId
            ? { ...m, id: outboxId, __pending: false, __failed: false, __queuedOffline: true }
            : m
        )
      );
    };

    if (isCloudConnected && typeof navigator !== 'undefined' && !navigator.onLine) {
      await queueOfflineFallback();
      return;
    }

    try {
      const saved = await manager.getStore().createMessage(targetProjectId, payload);
      revokeBlobUrl(tempAudioUrl);
      revokeBlobUrl(tempAttachUrl);

      if (saved) {
        lastLocalWriteTsRef.current = Date.now();
        if (saved.remind_at) {
          const rType = payload.remind_type || getDefaultRemindType();
          setMessageRemindType(saved.id, rType);
          if (rType !== 'in_app') {
            ensureNativeNotificationPermission().catch(() => {});
          }
        }
        const enrichedSaved = {
          ...saved,
          project_name: saved.project_name || targetProject.name,
          project_icon: saved.project_icon || targetProject.icon || '📁',
          project_color: saved.project_color || targetProject.color || '#10b981',
        };
        const stillInTargetProject =
          activeViewRef.current.kind === 'project' &&
          activeViewRef.current.projectId === targetProjectId;
        setMessages((prev) => {
          const withoutTemp = prev.filter((m) => m.id !== tempId);
          if (!stillInTargetProject) return withoutTemp;
          return withoutTemp.some((m) => m.id === enrichedSaved.id)
            ? withoutTemp.map((m) => (m.id === enrichedSaved.id ? enrichedSaved : m))
            : [...withoutTemp, enrichedSaved];
        });
        applyLocalMetaUpdate((prevAll) =>
          prevAll.some((m) => m.id === enrichedSaved.id)
            ? prevAll.map((m) => (m.id === enrichedSaved.id ? enrichedSaved : m))
            : [...prevAll, enrichedSaved]
        );
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
      }
    } catch (err) {
      if (isCloudConnected && isOfflineOrNetworkError(err)) {
        await queueOfflineFallback();
        return;
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempId
            ? { ...m, __pending: false, __failed: true, __error: err?.message || 'Send failed' }
            : m
        )
      );
    }
  };

  const handleSaveSharedToProject = async ({ projectId, content, status, files = [] }) => {
    const target = activeProjects.find((p) => p.id === projectId);
    if (!target) throw new Error('Selected project not found');
    setActiveView({ kind: 'project', projectId: target.id });
    setFilter('all');
    setSearchQuery('');
    setMobileShowChat(true);
    if (Array.isArray(files) && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        await handleSendMessage(
          {
            content: i === 0 ? content : '',
            status: status || 'pending',
            attachmentFile: files[i],
          },
          target
        );
      }
    } else {
      await handleSendMessage({ content, status: status || 'pending' }, target);
    }
  };

  const handleRetrySend = async (failedMsg) => {
    const payload = failedMsg?.__payload;
    if (!payload) return;
    revokeBlobUrl(failedMsg.audio_url);
    revokeBlobUrl(failedMsg.attachment_url);
    outboxObjectUrlsRef.current = outboxObjectUrlsRef.current.filter(
      (u) => u !== failedMsg.audio_url && u !== failedMsg.attachment_url
    );
    setMessages((prev) => prev.filter((m) => m.id !== failedMsg.id));
    await handleSendMessage(payload);
  };

  const handleUpdateMessage = async (id, payload) => {
    lastLocalWriteTsRef.current = Date.now();
    if (payload.remind_at !== undefined) {
      notifiedIdsRef.current.delete(id);
    }
    const prevSnapshot = messages.find((m) => m.id === id) || null;
    const optimisticPatch = { ...payload };
    if (payload.content !== undefined) {
      optimisticPatch.content = String(payload.content).trim();
      optimisticPatch.edited_at = new Date().toISOString();
    }

    if (prevSnapshot) {
      const optimisticMsg = { ...prevSnapshot, ...optimisticPatch };
      setMessages((prev) => prev.map((m) => (m.id === id ? optimisticMsg : m)));
      applyLocalMetaUpdate((prevAll) => prevAll.map((m) => (m.id === id ? optimisticMsg : m)));
    }

    try {
      const msg = await manager.getStore().updateMessage(id, payload);
      if (msg) {
        setMessages((prev) =>
          prev.map((m) => (m.id === id ? { ...m, ...msg, reactions: msg.reactions || m.reactions, reply_to: msg.reply_to !== undefined ? msg.reply_to : m.reply_to } : m))
        );
        applyLocalMetaUpdate((prevAll) =>
          prevAll.map((m) => (m.id === id ? { ...m, ...msg, reactions: msg.reactions || m.reactions, reply_to: msg.reply_to !== undefined ? msg.reply_to : m.reply_to } : m))
        );
      }
    } catch (err) {
      if (prevSnapshot) {
        setMessages((prev) => prev.map((m) => (m.id === id ? prevSnapshot : m)));
        applyLocalMetaUpdate((prevAll) => prevAll.map((m) => (m.id === id ? prevSnapshot : m)));
      }
      throw err;
    }
  };

  const handleToggleReaction = async (id, stickerId) => {
    lastLocalWriteTsRef.current = Date.now();
    const prevSnapshot = messages.find((m) => m.id === id) || null;
    const stickerObj = stickers.find((s) => s.id === stickerId);

    const applyToggle = (list) =>
      list.map((m) => {
        if (m.id !== id) return m;
        const cur = Array.isArray(m.reactions) ? m.reactions : [];
        const exists = cur.some((r) => r.id === stickerId);
        const nextReactions = exists
          ? cur.filter((r) => r.id !== stickerId)
          : stickerObj
            ? [...cur, stickerObj]
            : cur;
        return { ...m, reactions: nextReactions };
      });

    // Instant 0ms optimistic reaction update
    setMessages((prev) => applyToggle(prev));
    applyLocalMetaUpdate((prevAll) => applyToggle(prevAll));

    try {
      const res = await manager.getStore().toggleReaction(id, stickerId);
      if (res && Array.isArray(res.reactions)) {
        setMessages((prev) => prev.map((m) => (m.id === id ? res : m)));
        applyLocalMetaUpdate((prevAll) => prevAll.map((m) => (m.id === id ? res : m)));
      }
    } catch {
      if (prevSnapshot) {
        setMessages((prev) => prev.map((m) => (m.id === id ? prevSnapshot : m)));
        applyLocalMetaUpdate((prevAll) => prevAll.map((m) => (m.id === id ? prevSnapshot : m)));
      }
    }
  };

  const handleCreateSticker = async (payload) => {
    lastLocalWriteTsRef.current = Date.now();
    const st = await manager.getStore().createSticker(payload);
    if (st) {
      setStickers((prev) => [...prev, st]);
      return st;
    }
    return null;
  };

  const handleDeleteSticker = async (id) => {
    lastLocalWriteTsRef.current = Date.now();
    await manager.getStore().deleteSticker(id);
    setStickers((prev) => prev.filter((s) => s.id !== id));
    applyLocalMetaUpdate((prevAll) =>
      prevAll.map((m) => ({
        ...m,
        reactions: (m.reactions || []).filter((r) => r.id !== id),
      }))
    );
    setMessages((prev) =>
      prev.map((m) => ({
        ...m,
        reactions: (m.reactions || []).filter((r) => r.id !== id),
      }))
    );
  };

  const handleMoveMessage = async (id, targetProjectId) => {
    lastLocalWriteTsRef.current = Date.now();
    const targetProj = projectsMetaRef.current.find((p) => p.id === targetProjectId) || null;
    await manager.getStore().moveMessage(id, targetProjectId);
    setMessages((prev) => prev.filter((m) => m.id !== id));
    applyLocalMetaUpdate((prevAll) =>
      prevAll.map((m) =>
        m.id === id
          ? {
              ...m,
              project_id: targetProjectId,
              project_name: targetProj?.name || m.project_name,
              project_icon: targetProj?.icon || m.project_icon,
              project_color: targetProj?.color || m.project_color,
            }
          : m
      )
    );
    refreshSidebar();
  };

  const handleDeleteMessage = async (id) => {
    if (String(id).startsWith('temp-')) {
      setMessages((prev) => {
        const target = prev.find((m) => m.id === id);
        if (target) {
          revokeBlobUrl(target.audio_url);
          revokeBlobUrl(target.attachment_url);
        }
        return prev.filter((m) => m.id !== id);
      });
      return;
    }
    if (String(id).startsWith('outbox-')) {
      await removeOutboxItem(id);
      setMessages((prev) => {
        const target = prev.find((m) => m.id === id);
        if (target) {
          revokeBlobUrl(target.audio_url);
          revokeBlobUrl(target.attachment_url);
          outboxObjectUrlsRef.current = outboxObjectUrlsRef.current.filter(
            (u) => u !== target.audio_url && u !== target.attachment_url
          );
        }
        return prev.filter((m) => m.id !== id);
      });
      return;
    }
    lastLocalWriteTsRef.current = Date.now();
    await manager.getStore().deleteMessage(id);
    setMessages((prev) => prev.filter((m) => m.id !== id));
    applyLocalMetaUpdate((prevAll) => prevAll.filter((m) => m.id !== id));
  };

  const handleDeleteMediaMessages = async (ids) => {
    if (!ids || ids.length === 0) return;
    const idSet = new Set(ids);
    const outboxIds = ids.filter((id) => String(id).startsWith('outbox-'));
    const persistedIds = ids.filter(
      (id) => !String(id).startsWith('temp-') && !String(id).startsWith('outbox-')
    );
    for (const oid of outboxIds) {
      await removeOutboxItem(oid);
    }
    if (persistedIds.length > 0) {
      lastLocalWriteTsRef.current = Date.now();
      await manager.getStore().deleteMessagesBulk(persistedIds);
    }
    setMessages((prev) => {
      for (const m of prev) {
        if (idSet.has(m.id) && (m.__failed || m.__queuedOffline || m.__pending)) {
          revokeBlobUrl(m.audio_url);
          revokeBlobUrl(m.attachment_url);
          outboxObjectUrlsRef.current = outboxObjectUrlsRef.current.filter(
            (u) => u !== m.audio_url && u !== m.attachment_url
          );
        }
      }
      return prev.filter((m) => !idSet.has(m.id));
    });
    applyLocalMetaUpdate((prevAll) => prevAll.filter((m) => !idSet.has(m.id)));
  };

  const handleGetStorageReport = useCallback(
    () => manager.getStore().getStorageReport(),
    [manager]
  );

  const handleConnectCloud = async (cfg) => {
    allMessagesMetaRef.current = null;
    const saved = await manager.connectToCloud(cfg);
    setIsCloudConnected(true);
    setCloudConfig(saved);
    setActiveView({ kind: 'project', projectId: null });
    await syncAuthAndWorkspace(false);
    await refreshMessages();
  };

  const handleDisconnectCloud = async () => {
    await clearOutbox();
    await clearCloudSnapshotCache();
    allMessagesMetaRef.current = null;
    revokeAllOutboxObjectUrls();
    saveLastCloudLockState('');
    manager.disconnectCloud();
    setIsCloudConnected(false);
    setCloudConfig(null);
    setMessages([]);
    setCategories([]);
    setProjects([]);
    setAllMessagesForMeta([]);
    setDueReminders([]);
    setStickers([]);
    closeAllModals();
    setActiveView({ kind: 'project', projectId: null });
    await syncAuthAndWorkspace(false);
  };

  const handleUnlock = async ({ username, password, rememberDevice }) => {
    let activeAuth = authRecord;
    if (activeAuth?.__offlineAuthPlaceholder) {
      const store = manager.getStore();
      try {
        const fresh =
          typeof store.getAuthRecord === 'function' ? await store.getAuthRecord() : null;
        if (manager.isConnectedToCloud()) {
          saveCachedCloudAuth(fresh);
          saveLastCloudLockState(fresh?.password_hash ? 'locked' : 'open');
        }
        setAuthRecord(fresh);
        activeAuth = fresh;
      } catch {
        throw new Error(
          'Cannot verify Cloud password while offline. Reconnect to the internet and try again.'
        );
      }
    }

    if (!activeAuth?.password_hash) {
      setUnlocked(true);
      try {
        await Promise.all([loadWorkspace(), loadAppPrefsFromStore()]);
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err;
      }
      return;
    }
    const expectedUser = String(activeAuth.username || 'owner').trim().toLowerCase();
    const enteredUser = String(username || '').trim().toLowerCase();
    if (expectedUser && enteredUser !== expectedUser) {
      throw new Error('Incorrect username');
    }
    const valid = await verifyPassword(password, activeAuth.password_hash);
    if (!valid) {
      throw new Error('Incorrect password');
    }

    if (!manager.isConnectedToCloud() && activeAuth.enc_salt && isWebCryptoEncryptionAvailable()) {
      const key = await deriveEncryptionKey(password, activeAuth.enc_salt);
      manager.getLocalStore().setEncryptionKey(key);
    }

    await markSessionUnlocked(activeAuth, rememberDevice);
    setUnlocked(true);
    if (manager.isConnectedToCloud()) {
      const cachedSnap = await loadCloudSnapshotCache();
      if (cachedSnap) applyWorkspaceSnapshot(cachedSnap);
      Promise.all([
        withTimeout(loadWorkspace(), 9000),
        withTimeout(loadAppPrefsFromStore(), 9000),
      ]).catch(() => {});
    } else {
      try {
        await Promise.all([loadWorkspace(), loadAppPrefsFromStore()]);
      } catch (err) {
        if (!isOfflineOrNetworkError(err)) throw err;
      }
    }
    const promptMode = getInitialCloudPromptMode(manager.isConnectedToCloud());
    if (promptMode) {
      setCloudModal({ open: true, promptMode });
    }
  };

  const handleSetPassword = async ({ username, password, hint }) => {
    const store = manager.getStore();
    const isCloud = manager.isConnectedToCloud();
    const prevAuth = authRecord;
    const password_hash = await hashPassword(password);
    let enc_salt = '';
    let nextKey = null;
    if (!isCloud && isWebCryptoEncryptionAvailable()) {
      enc_salt = generateHexSalt(16);
      nextKey = await deriveEncryptionKey(password, enc_salt);
    }
    const saved = await store.setAuthRecord({ username, password_hash, hint, enc_salt });
    if (!isCloud && nextKey) {
      try {
        await manager.getLocalStore().rekeyAllLocalRecords(nextKey);
      } catch (err) {
        try {
          if (prevAuth?.password_hash) {
            await store.setAuthRecord({
              username: prevAuth.username || 'owner',
              password_hash: prevAuth.password_hash,
              hint: prevAuth.hint || '',
              enc_salt: prevAuth.enc_salt || '',
            });
          } else {
            await store.clearAuthRecord();
          }
        } catch {
          // best-effort rollback
        }
        throw err;
      }
    }
    if (isCloud) {
      saveCachedCloudAuth(saved);
      saveLastCloudLockState(saved?.password_hash ? 'locked' : 'open');
    }
    setAuthRecord(saved);
    await markSessionUnlocked(saved, false);
    setUnlocked(true);
  };

  const handleChangePassword = async ({ currentPassword, username, newPassword, hint }) => {
    if (!authRecord?.password_hash) {
      return handleSetPassword({ username, password: newPassword, hint });
    }
    const valid = await verifyPassword(currentPassword, authRecord.password_hash);
    if (!valid) {
      throw new Error('Current password is incorrect');
    }
    const store = manager.getStore();
    const isCloud = manager.isConnectedToCloud();
    const prevAuth = authRecord;
    const password_hash = await hashPassword(newPassword);
    let enc_salt = authRecord.enc_salt || '';
    let nextKey = null;
    if (!isCloud && isWebCryptoEncryptionAvailable()) {
      enc_salt = generateHexSalt(16);
      nextKey = await deriveEncryptionKey(newPassword, enc_salt);
    }
    const saved = await store.setAuthRecord({ username, password_hash, hint, enc_salt });
    if (!isCloud && nextKey) {
      try {
        await manager.getLocalStore().rekeyAllLocalRecords(nextKey);
      } catch (err) {
        try {
          await store.setAuthRecord({
            username: prevAuth.username || 'owner',
            password_hash: prevAuth.password_hash,
            hint: prevAuth.hint || '',
            enc_salt: prevAuth.enc_salt || '',
          });
        } catch {
          // best-effort rollback
        }
        throw err;
      }
    }
    if (isCloud) {
      saveCachedCloudAuth(saved);
      saveLastCloudLockState(saved?.password_hash ? 'locked' : 'open');
    }
    setAuthRecord(saved);
    await markSessionUnlocked(saved, false);
  };

  const handleRemovePassword = async ({ currentPassword }) => {
    if (authRecord?.password_hash) {
      const valid = await verifyPassword(currentPassword, authRecord.password_hash);
      if (!valid) {
        throw new Error('Current password is incorrect');
      }
    }
    if (!manager.isConnectedToCloud() && manager.getLocalStore().hasEncryptionKey()) {
      await manager.getLocalStore().rekeyAllLocalRecords(null);
    }
    await manager.getStore().clearAuthRecord();
    if (manager.isConnectedToCloud()) {
      saveCachedCloudAuth(null);
      saveLastCloudLockState('open');
    }
    clearSessionUnlock();
    setAuthRecord(null);
    setUnlocked(true);
  };

  const handleLockNow = () => {
    clearSessionUnlock();
    manager.getLocalStore().setEncryptionKey(null);
    clearLockedWorkspaceState();
  };

  const getBackupStateSnapshot = useCallback(async () => {
    let rawMsgs = messages;
    try {
      const store = manager.getStore();
      if (typeof store.getAllMessages === 'function') {
        const fetched = await store.getAllMessages();
        if (Array.isArray(fetched)) rawMsgs = fetched;
      } else if (Array.isArray(allMessagesMetaRef.current) && allMessagesMetaRef.current.length > 0) {
        rawMsgs = allMessagesMetaRef.current;
      }
    } catch {
      // fall back to in-memory messages
    }
    const wp = wallpaperPrefsRef.current || wallpaperPrefs;
    return {
      projects,
      categories,
      messages: rawMsgs,
      folderProjectIds: wp.folderProjectIds || [],
      linkMeta: wp.linkMeta || {},
      expenses: wp.expenses || [],
      moneyAccounts: wp.moneyAccounts || [],
      moneyAccountGroups: wp.moneyAccountGroups || [],
      customMoneyCategories: wp.customMoneyCategories || [],
      moneySubcategories: wp.moneySubcategories || {},
      moneyTags: wp.moneyTags || [],
      spendDailyNotes: wp.spendDailyNotes || [],
      defaultCurrency: wp.defaultCurrency || '₹',
      customStickers: stickers.filter((s) => !s.is_builtin),
    };
  }, [manager, projects, categories, messages, wallpaperPrefs, stickers]);

  const handleExportScopedBackup = useCallback(
    async (scope = 'all') => {
      const snap = await getBackupStateSnapshot();
      const payload = buildScopedBackup(scope, snap);
      const filename = getBackupFilename(scope);
      triggerJsonDownload(filename, payload);
      return filename;
    },
    [getBackupStateSnapshot]
  );

  const handleBackupAllThreeNow = useCallback(async () => {
    const snap = await getBackupStateSnapshot();
    const now = new Date();
    const files = [];
    for (const scope of ['notes', 'saves', 'spend']) {
      const payload = buildScopedBackup(scope, snap, now);
      const filename = getBackupFilename(scope, now);
      triggerJsonDownload(filename, payload);
      files.push(filename);
    }
    const prefs = readBackupPrefs();
    saveBackupPrefs({ ...prefs, lastBackupAt: now.toISOString() });
    return files;
  }, [getBackupStateSnapshot]);

  const handleExportBackup = async () => {
    await handleExportScopedBackup('all');
  };

  const handleImportScopedBackup = async (rawJson) => {
    const parsed = parseBackupPayload(rawJson);
    const wp = wallpaperPrefsRef.current || wallpaperPrefs;
    const isCloud = manager.isConnectedToCloud();

    // Legacy full JSON backup
    if (parsed.isLegacy) {
      if (isCloud) {
        throw new Error('Legacy full backup restore is only available in Local Mode. Use Spend backup for Cloud.');
      }
      await manager.getLocalStore().importRawBackup(parsed.data);
      await loadWorkspace();
      await refreshMessages();
      return parsed;
    }

    // Spend backup works in BOTH Local & Cloud mode!
    if ((parsed.scope === 'spend' || parsed.scope === 'all') && parsed.data?.spend) {
      const sp = parsed.data.spend;
      await handleSaveWallpaperPrefs({
        ...wp,
        expenses: Array.isArray(sp.expenses) ? sp.expenses : wp.expenses,
        moneyAccounts: Array.isArray(sp.moneyAccounts) ? sp.moneyAccounts : wp.moneyAccounts,
        moneyAccountGroups: Array.isArray(sp.moneyAccountGroups) ? sp.moneyAccountGroups : wp.moneyAccountGroups,
        customMoneyCategories: Array.isArray(sp.customMoneyCategories)
          ? sp.customMoneyCategories
          : wp.customMoneyCategories,
        moneySubcategories:
          sp.moneySubcategories && typeof sp.moneySubcategories === 'object'
            ? sp.moneySubcategories
            : wp.moneySubcategories,
        moneyTags: Array.isArray(sp.moneyTags) ? sp.moneyTags : wp.moneyTags,
        spendDailyNotes: Array.isArray(sp.spendDailyNotes) ? sp.spendDailyNotes : wp.spendDailyNotes,
        defaultCurrency: sp.defaultCurrency || wp.defaultCurrency || '₹',
      });
    }

    // Saves linkMeta & folderProjectIds metadata
    if ((parsed.scope === 'saves' || parsed.scope === 'all') && parsed.data?.saves) {
      const sv = parsed.data.saves;
      const mergedFolderIds = Array.from(
        new Set([...(wp.folderProjectIds || []), ...(Array.isArray(sv.folderProjectIds) ? sv.folderProjectIds : [])])
      );
      await handleSaveWallpaperPrefs({
        ...wallpaperPrefsRef.current,
        folderProjectIds: mergedFolderIds,
        linkMeta: { ...(wp.linkMeta || {}), ...(sv.linkMeta || {}) },
      });
    }

    // Local store import for Notes / Saves entities
    if (!isCloud && (parsed.scope === 'notes' || parsed.scope === 'saves' || parsed.scope === 'all')) {
      const existingRaw = await manager.getLocalStore().getRawExportData();
      const notesData = parsed.data?.notes || {};
      const savesData = parsed.data?.saves || {};
      const mergeById = (prev = [], next = []) => {
        const map = new Map();
        for (const it of Array.isArray(prev) ? prev : []) if (it?.id) map.set(it.id, it);
        for (const it of Array.isArray(next) ? next : []) if (it?.id) map.set(it.id, it);
        return Array.from(map.values());
      };
      const merged = {
        ...existingRaw,
        categories:
          parsed.scope === 'notes' || parsed.scope === 'all'
            ? mergeById(existingRaw.categories, notesData.categories)
            : existingRaw.categories,
        projects: mergeById(existingRaw.projects, [
          ...(Array.isArray(notesData.projects) ? notesData.projects : []),
          ...(Array.isArray(savesData.folders) ? savesData.folders : []),
        ]),
        messages: mergeById(existingRaw.messages, [
          ...(Array.isArray(notesData.messages) ? notesData.messages : []),
          ...(Array.isArray(savesData.messages) ? savesData.messages : []),
        ]),
      };
      await manager.getLocalStore().importRawBackup(merged);
      await loadWorkspace();
      await refreshMessages();
    } else if (isCloud && (parsed.scope === 'notes' || parsed.scope === 'saves')) {
      if (parsed.scope === 'notes') {
        throw new Error('Notes restore is supported in Local Mode. Spend backup can be restored anytime.');
      }
    }

    return parsed;
  };

  const handleImportBackup = async (json) => {
    await handleImportScopedBackup(json);
  };

  // Weekly auto-backup check on web when enabled
  const weeklyCheckRanRef = useRef(false);
  useEffect(() => {
    if (!unlocked || weeklyCheckRanRef.current || projects.length === 0) return;
    const prefs = readBackupPrefs();
    if (!prefs.enabled || !isWeeklyBackupDue(prefs.lastBackupAt)) return;
    weeklyCheckRanRef.current = true;
    handleBackupAllThreeNow().catch(() => {});
  }, [unlocked, projects.length, handleBackupAllThreeNow]);

  const handleResetLocalData = async () => {
    if (!window.confirm('Clear all local browser tasks, voice notes, and categories?')) return;
    allMessagesMetaRef.current = null;
    await manager.getLocalStore().clearAllLocalData();
    clearSessionUnlock();
    localStorage.removeItem('taskchat_seen_welcome_v1');
    localStorage.removeItem('taskchat_cloud_prompt_date_v1');
    setAuthRecord(null);
    setUnlocked(true);
    setMessages([]);
    setActiveView({ kind: 'project', projectId: null });
    setShowSettingsModal(false);
    await loadWorkspace();
    await refreshMessages();
  };

  const handleSnoozeReminder = async (item, minutes) => {
    const nextIso = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    notifiedIdsRef.current.delete(item.id);
    await handleUpdateMessage(item.id, { remind_at: nextIso, reminded_at: null });
  };

  const handleDismissReminder = async (item) => {
    await handleUpdateMessage(item.id, { reminded_at: new Date().toISOString() });
  };

  nativeActionHandlersRef.current = {
    onOpen: (projectId, messageId) => handleSelectProject(projectId, messageId),
    onMarkDone: (messageId) => handleUpdateMessage(messageId, { status: 'done' }),
    onSnooze: (messageId, mins) => handleSnoozeReminder({ id: messageId }, mins),
  };

  const showLoadingHint = splashMinDone && !bootReady;

  if (!bootReady) {
    return <LaunchSplash exiting={false} stillLoading={showLoadingHint} />;
  }

  if (authRecord?.password_hash && !unlocked) {
    return (
      <>
        <LoginLockScreen
          authRecord={authRecord}
          isCloudConnected={isCloudConnected}
          suppressAutoFocus={splashVisible}
          onUnlock={handleUnlock}
          onDisconnectCloud={handleDisconnectCloud}
        />
        {splashVisible && <LaunchSplash exiting={splashExiting} stillLoading={false} />}
      </>
    );
  }

  const activeHubAccent = getHubTabAccent(hubMode, wallpaperPrefs.hubTabColors, theme === 'light');

  return (
    <div
      style={{ '--ambient-color': activeHubAccent.dot }}
      className="relative h-[var(--vvh,100dvh)] w-full flex flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]"
    >
      <div className="ambient-canvas" aria-hidden="true" />
      {splashVisible && <LaunchSplash exiting={splashExiting} stillLoading={false} />}
      <ReminderBanner
        reminders={dueReminders}
        onOpenTask={(item) => handleSelectProject(item.project_id, item.id)}
        onMarkDone={(item) => handleUpdateMessage(item.id, { status: 'done' })}
        onSnooze={handleSnoozeReminder}
        onDismiss={handleDismissReminder}
      />

      <div className="relative z-10 flex-1 min-h-0 flex overflow-hidden">
        <div
          className={`${mobileShowChat && hubMode === 'chats' ? 'hidden md:flex' : 'flex'} ${
            hubMode === 'chats' ? 'w-full md:w-auto' : 'w-full'
          } h-full`}
        >
          <Sidebar
            hubMode={hubMode}
            onChangeHubMode={handleChangeHubMode}
            hubTabOrder={wallpaperPrefs.hubTabOrder}
            hubTabColors={wallpaperPrefs.hubTabColors}
            defaultHubTab={wallpaperPrefs.defaultHubTab}
            onSaveHubNavPrefs={handleSaveHubNavPrefs}
            isCloudConnected={isCloudConnected}
            hasPassword={Boolean(authRecord?.password_hash)}
            categories={categories}
            hiddenCategoryIds={wallpaperPrefs.hiddenCategoryIds || []}
            hiddenProjectIds={wallpaperPrefs.hiddenProjectIds || []}
            folderProjectIds={wallpaperPrefs.folderProjectIds || []}
            projects={activeProjects}
            allMessages={allMessagesForMeta}
            linkMeta={wallpaperPrefs.linkMeta || {}}
            expenses={wallpaperPrefs.expenses || []}
            moneyAccounts={wallpaperPrefs.moneyAccounts || []}
            moneyAccountGroups={wallpaperPrefs.moneyAccountGroups || []}
            customMoneyCategories={wallpaperPrefs.customMoneyCategories || []}
            moneySubcategories={wallpaperPrefs.moneySubcategories || {}}
            moneyTags={wallpaperPrefs.moneyTags || []}
            spendDailyNotes={wallpaperPrefs.spendDailyNotes || []}
            defaultCurrency={wallpaperPrefs.defaultCurrency || '₹'}
            onUpdateLinkMeta={handleUpdateLinkMeta}
            onSaveExpenses={handleSaveExpenses}
            onSaveMoneyAccounts={handleSaveMoneyAccounts}
            onSaveMoneyAccountGroups={handleSaveMoneyAccountGroups}
            onSaveCustomMoneyCategories={handleSaveCustomMoneyCategories}
            onSaveMoneySubcategories={handleSaveMoneySubcategories}
            onSaveMoneyTags={handleSaveMoneyTags}
            onSaveSpendDailyNotes={handleSaveSpendDailyNotes}
            onSaveDefaultCurrency={handleSaveDefaultCurrency}
            onQuickSaveToFolder={async (folderId, text) => {
              const saved = await manager.getStore().createMessage(folderId, {
                type: 'text',
                content: text,
                status: 'note',
              });
              lastLocalWriteTsRef.current = Date.now();
              if (saved?.id) {
                const projMeta = projectsMetaRef.current.find((p) => p.id === folderId);
                const enriched = {
                  ...saved,
                  project_name: saved.project_name || projMeta?.name,
                  project_icon: saved.project_icon || projMeta?.icon || '🔖',
                  project_color: saved.project_color || projMeta?.color || '#0ea5e9',
                };
                applyLocalMetaUpdate((prevAll) =>
                  prevAll.some((m) => m.id === enriched.id)
                    ? prevAll.map((m) => (m.id === enriched.id ? enriched : m))
                    : [enriched, ...prevAll]
                );
              }
              if (activeViewRef.current?.kind === 'project' && activeViewRef.current.projectId === folderId) {
                refreshMessages().catch(() => {});
              }
              refreshSidebar().catch(() => {});
            }}
            onDeleteSavedMessage={async (msg) => {
              if (!msg?.id) return;
              await handleDeleteMessage(msg.id);
            }}
            archivedProjects={archivedProjects}
            activeView={activeView}
            smartCounts={smartCounts}
            onSelectProject={(id) => handleSelectProject(id)}
            onSelectSmartView={handleSelectSmartView}
            onNewCategory={() => setCategoryModal({ open: true, category: null })}
            onEditCategory={(cat) => setCategoryModal({ open: true, category: cat })}
            onDeleteCategory={handleDeleteCategory}
            onNewProject={(catId, opts) =>
              setProjectModal({
                open: true,
                project: null,
                defaultCategoryId: catId || null,
                defaultIsFolder: Boolean(opts?.isFolder),
                lockThreadType: Boolean(opts?.lockThreadType),
              })
            }
            onEditProject={(p) =>
              setProjectModal({
                open: true,
                project: p,
                defaultCategoryId: p.category_id || null,
                defaultIsFolder: (wallpaperPrefs.folderProjectIds || []).includes(p.id),
                lockThreadType: false,
              })
            }
            onUpdateProject={handleUpdateProject}
            onClearProjectChat={handleClearProjectChat}
            onDeleteProject={handleDeleteProject}
            onOpenSearch={() => setShowSearchModal(true)}
            onOpenCloud={() => setCloudModal({ open: true, promptMode: 'setup' })}
            onOpenSettings={() => setShowSettingsModal(true)}
            onLockNow={handleLockNow}
          />
        </div>

        <main
          className={`${
            hubMode !== 'chats'
              ? 'hidden'
              : mobileShowChat
                ? 'flex'
                : 'hidden md:flex'
          } flex-1 min-w-0 h-full flex-col`}
        >
          {activeView.kind === 'smart' ? (
            <SmartViewPane
              view={activeView.view}
              messages={messages}
              projects={activeProjects}
              stickers={stickers}
              loading={loadingMessages}
              theme={theme}
              wallpaperPrefs={wallpaperPrefs}
              onBackMobile={() => setMobileShowChat(false)}
              onJumpToProject={(projectId, msgId) => handleSelectProject(projectId, msgId)}
              onUpdateMessage={handleUpdateMessage}
              onToggleReaction={handleToggleReaction}
              onCreateSticker={handleCreateSticker}
              onDeleteSticker={handleDeleteSticker}
              onMoveMessage={handleMoveMessage}
              onDeleteMessage={handleDeleteMessage}
              onRetrySend={handleRetrySend}
            />
          ) : (
            <ChatPane
              project={currentProject}
              isFolder={Boolean(
                currentProject && (wallpaperPrefs.folderProjectIds || []).includes(currentProject.id)
              )}
              projects={activeProjects}
              categories={categories}
              messages={messages}
              loading={loadingMessages}
              stickers={stickers}
              theme={theme}
              wallpaperPrefs={wallpaperPrefs}
              dictationLangId={dictationLangId}
              onChangeDictationLang={setDictationLangId}
              onOpenSettings={() => setShowSettingsModal(true)}
              onOpenWallpaper={() => setShowWallpaperModal(true)}
              filter={filter}
              searchQuery={searchQuery}
              highlightMessageId={highlightMessageId}
              onChangeFilter={setFilter}
              onChangeSearch={setSearchQuery}
              onBackMobile={() => setMobileShowChat(false)}
              onEditProject={(p) =>
                setProjectModal({ open: true, project: p, defaultCategoryId: p.category_id || null })
              }
              onClearProjectChat={handleClearProjectChat}
              onExportProjectChat={handleExportProjectChat}
              onDeleteProject={handleDeleteProject}
              onBulkDeleteMessages={handleDeleteMediaMessages}
              onBulkMarkDone={handleBulkMarkDone}
              onUpdateLinkMeta={handleUpdateLinkMeta}
              onSendMessage={handleSendMessage}
              onUpdateMessage={handleUpdateMessage}
              onToggleReaction={handleToggleReaction}
              onCreateSticker={handleCreateSticker}
              onDeleteSticker={handleDeleteSticker}
              onMoveMessage={handleMoveMessage}
              onDeleteMessage={handleDeleteMessage}
              onRetrySend={handleRetrySend}
            />
          )}
        </main>
      </div>

      {categoryModal.open && (
        <CategoryModal
          category={categoryModal.category}
          showInAll={
            categoryModal.category
              ? !(wallpaperPrefs.hiddenCategoryIds || []).includes(categoryModal.category.id)
              : true
          }
          onSave={handleSaveCategory}
          onDelete={(cat) => handleDeleteCategory(cat, { skipConfirm: true })}
          onClose={() => setCategoryModal({ open: false, category: null })}
        />
      )}

      {projectModal.open && (
        <ProjectModal
          project={projectModal.project}
          categories={categories}
          hiddenCategoryIds={wallpaperPrefs.hiddenCategoryIds || []}
          defaultCategoryId={projectModal.defaultCategoryId}
          lockThreadType={Boolean(projectModal.lockThreadType)}
          showInAll={
            projectModal.project
              ? !(wallpaperPrefs.hiddenProjectIds || []).includes(projectModal.project.id)
              : true
          }
          isFolder={
            projectModal.project
              ? (wallpaperPrefs.folderProjectIds || []).includes(projectModal.project.id)
              : Boolean(projectModal.defaultIsFolder)
          }
          onSave={handleSaveProject}
          onClearChat={handleClearProjectChat}
          onExportChat={handleExportProjectChat}
          onToggleArchive={async (p) => {
            await handleUpdateProject(p.id, { is_archived: !p.is_archived });
          }}
          onDeleteProject={handleDeleteProject}
          onClose={() =>
            setProjectModal({
              open: false,
              project: null,
              defaultCategoryId: null,
              defaultIsFolder: false,
              lockThreadType: false,
            })
          }
        />
      )}

      {showSearchModal && (() => {
        const folderSet = new Set(wallpaperPrefs.folderProjectIds || []);
        const noteOnlyProjects = activeProjects.filter((p) => !folderSet.has(p.id));
        return (
          <GlobalSearchModal
            projects={noteOnlyProjects}
            onSearch={async (q) => {
              const rows = await manager.getStore().getSmartMessages('search', q);
              return (rows || []).filter((m) => !folderSet.has(m.project_id));
            }}
            onJumpToProject={(projectId, msgId) => handleSelectProject(projectId, msgId)}
            onClose={() => setShowSearchModal(false)}
          />
        );
      })()}

      {cloudModal.open && (
        <Suspense fallback={null}>
          <CloudSyncModal
            promptMode={cloudModal.promptMode}
            isConnected={isCloudConnected}
            cloudConfig={cloudConfig}
            onConnect={handleConnectCloud}
            onDisconnect={handleDisconnectCloud}
            onSyncNow={async () => {
              await Promise.all([loadWorkspace(), loadAppPrefsFromStore()]);
            }}
            onDismissPrompt={markCloudPromptHandled}
            onClose={() => setCloudModal({ open: false, promptMode: 'setup' })}
          />
        </Suspense>
      )}

      {showSettingsModal && (
        <SettingsModal
          isCloudConnected={isCloudConnected}
          authRecord={authRecord}
          theme={theme}
          hubTabOrder={wallpaperPrefs.hubTabOrder}
          hubTabColors={wallpaperPrefs.hubTabColors}
          defaultHubTab={wallpaperPrefs.defaultHubTab}
          onSaveHubNavPrefs={handleSaveHubNavPrefs}
          defaultCurrency={wallpaperPrefs.defaultCurrency || '₹'}
          onSaveDefaultCurrency={handleSaveDefaultCurrency}
          dictationLangId={dictationLangId}
          onChangeDictationLang={setDictationLangId}
          onToggleTheme={handleToggleTheme}
          onOpenWallpaper={() => setShowWallpaperModal(true)}
          stickers={stickers}
          onDeleteSticker={handleDeleteSticker}
          onOpenStorage={() => setShowStorageModal(true)}
          onOpenCloud={() => setCloudModal({ open: true, promptMode: 'setup' })}
          onSetPassword={handleSetPassword}
          onChangePassword={handleChangePassword}
          onRemovePassword={handleRemovePassword}
          onLockNow={handleLockNow}
          onExportBackup={handleExportBackup}
          onExportScopedBackup={handleExportScopedBackup}
          onBackupAllThreeNow={handleBackupAllThreeNow}
          onImportBackup={handleImportBackup}
          onImportScopedBackup={handleImportScopedBackup}
          onResetLocalData={handleResetLocalData}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showStorageModal && (
        <Suspense fallback={null}>
          <StorageAnalyzerModal
            isCloudConnected={isCloudConnected}
            getStorageReport={handleGetStorageReport}
            onDeleteMessages={handleDeleteMediaMessages}
            onClose={() => setShowStorageModal(false)}
          />
        </Suspense>
      )}

      {showWallpaperModal && (
        <Suspense fallback={null}>
          <WallpaperModal
            theme={theme}
            wallpaperPrefs={wallpaperPrefs}
            isCloudConnected={isCloudConnected}
            onUploadWallpaper={handleUploadWallpaper}
            onSavePrefs={handleSaveWallpaperPrefs}
            onClose={() => setShowWallpaperModal(false)}
          />
        </Suspense>
      )}

      {pendingShare && (
        <Suspense fallback={null}>
          <ShareTargetModal
            shareData={pendingShare}
            projects={activeProjects}
            categories={categories}
            folderProjectIds={wallpaperPrefs.folderProjectIds || []}
            defaultProjectId={activeView.kind === 'project' ? activeView.projectId : null}
            expenses={wallpaperPrefs.expenses || []}
            moneyAccounts={wallpaperPrefs.moneyAccounts || []}
            customMoneyCategories={wallpaperPrefs.customMoneyCategories || []}
            moneySubcategories={wallpaperPrefs.moneySubcategories || {}}
            moneyTags={wallpaperPrefs.moneyTags || []}
            defaultCurrency={wallpaperPrefs.defaultCurrency || '₹'}
            onSaveExpenses={handleSaveExpenses}
            onSaveCustomMoneyCategories={handleSaveCustomMoneyCategories}
            onSaveMoneyTags={handleSaveMoneyTags}
            onSaveToProject={handleSaveSharedToProject}
            onCreateFolder={async (folderName) => {
              const created = await manager.getStore().createProject({
                name: folderName,
                icon: '🔖',
                color: '#0ea5e9',
              });
              const curFolders = Array.isArray(wallpaperPrefsRef.current?.folderProjectIds)
                ? wallpaperPrefsRef.current.folderProjectIds
                : [];
              await handleSaveWallpaperPrefs({
                ...wallpaperPrefsRef.current,
                folderProjectIds: [...curFolders, created.id],
                updatedAt: new Date().toISOString(),
              });
              await refreshSidebar();
              return created;
            }}
            onClose={() => setPendingShare(null)}
          />
        </Suspense>
      )}
      <ThemedConfirmModal
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title || ''}
        message={confirmDialog?.message || ''}
        confirmLabel={confirmDialog?.confirmLabel || 'Confirm'}
        danger={Boolean(confirmDialog?.danger)}
        onCancel={() => {
          const resolve = confirmDialog?.resolve;
          setConfirmDialog(null);
          resolve?.(false);
        }}
        onConfirm={() => {
          const resolve = confirmDialog?.resolve;
          setConfirmDialog(null);
          resolve?.(true);
        }}
      />
    </div>
  );
}
