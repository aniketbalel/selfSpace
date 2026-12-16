import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ChatPane from './components/ChatPane.jsx';
import CloudSyncModal from './components/CloudSyncModal.jsx';
import LoginLockScreen from './components/LoginLockScreen.jsx';
import {
  CategoryModal,
  GlobalSearchModal,
  ProjectModal,
  SettingsModal,
} from './components/Modals.jsx';
import ReminderBanner from './components/ReminderBanner.jsx';
import Sidebar from './components/Sidebar.jsx';
import SmartViewPane from './components/SmartViewPane.jsx';
import StorageAnalyzerModal from './components/StorageAnalyzerModal.jsx';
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

export default function App() {
  const managerRef = useRef(null);
  if (!managerRef.current) {
    managerRef.current = createAppStoreManager();
  }
  const manager = managerRef.current;

  const [theme, setTheme] = useState(() => localStorage.getItem('taskchat_theme') || 'dark');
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
  const syncingOutboxRef = useRef(false);
  const refreshSeqRef = useRef(0);
  const outboxObjectUrlsRef = useRef([]);
  const lastLocalWriteTsRef = useRef(0);
  const historyDepthRef = useRef(0);
  const ignoringPopCountRef = useRef(0);
  const navStateRef = useRef({});
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );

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
      for (const u of outboxObjectUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
      outboxObjectUrlsRef.current = [];
    };
  }, []);

  const [categoryModal, setCategoryModal] = useState({ open: false, category: null });
  const [projectModal, setProjectModal] = useState({
    open: false,
    project: null,
    defaultCategoryId: null,
  });
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showStorageModal, setShowStorageModal] = useState(false);
  const [authRecord, setAuthRecord] = useState(null);
  const [unlocked, setUnlocked] = useState(false);
  const [bootReady, setBootReady] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('taskchat_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('taskchat_dictation_lang_v1', dictationLangId);
  }, [dictationLangId]);

  navStateRef.current = {
    mobileShowChat,
    showStorageModal,
    projectModalOpen: projectModal.open,
    categoryModalOpen: categoryModal.open,
    showSearchModal,
    cloudModalOpen: cloudModal.open,
    showSettingsModal,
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
        setProjectModal({ open: false, project: null, defaultCategoryId: null });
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
      if (st.showSettingsModal) {
        setShowSettingsModal(false);
        return true;
      }
      if (st.mobileShowChat) {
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
    (showSettingsModal ? 1 : 0);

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

  const refreshSidebar = useCallback(async () => {
    const store = manager.getStore();
    if (typeof store.getWorkspaceSnapshot === 'function') {
      const snap = await store.getWorkspaceSnapshot();
      allMessagesMetaRef.current = snap.allMessages;
      setCategories(snap.categories);
      setProjects(snap.projects);
      setStickers(snap.stickers);
      setAllMessagesForMeta(snap.allMessages);
      return snap;
    }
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
    return { categories: cats, projects: projs, stickers: stickList, allMessages: allMsgs };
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

  const syncAuthAndWorkspace = useCallback(
    async (showCloudPromptIfNeeded = false) => {
      const store = manager.getStore();
      const cloudMode = manager.isConnectedToCloud();
      const rec = typeof store.getAuthRecord === 'function' ? await store.getAuthRecord() : null;
      if (cloudMode) {
        saveCachedCloudAuth(rec);
      }
      setAuthRecord(rec);
      const ok = await isSessionUnlocked(rec, cloudMode, manager.getLocalStore());
      setUnlocked(ok);
      if (ok) {
        await loadWorkspace();
        if (showCloudPromptIfNeeded) {
          const promptMode = getInitialCloudPromptMode(cloudMode);
          if (promptMode) {
            setCloudModal({ open: true, promptMode });
          }
        }
      }
    },
    [loadWorkspace, manager]
  );

  // Initial startup + DB password check + first-time / daily cloud sync prompt
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await syncAuthAndWorkspace(true);
      } catch (err) {
        // Only fall back to local IndexedDB on auth/config errors, not when temporarily offline
        if (manager.isConnectedToCloud() && !isOfflineOrNetworkError(err)) {
          manager.disconnectCloud();
          setIsCloudConnected(false);
          setCloudConfig(null);
          await syncAuthAndWorkspace(true);
        } else if (manager.isConnectedToCloud()) {
          const cachedAuth = getCachedCloudAuth();
          setAuthRecord(cachedAuth);
          const ok = await isSessionUnlocked(cachedAuth, true, manager.getLocalStore());
          setUnlocked(ok);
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
  }, [manager, syncAuthAndWorkspace]);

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
    try {
      const store = manager.getStore();
      for (const item of queued) {
        try {
          const payload = {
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
          const saved = await store.createMessage(item.project_id, payload);
          await removeOutboxItem(item.id);
          if (saved) {
            setMessages((prev) => {
              const withoutQueued = prev.filter((m) => m.id !== item.id);
              return withoutQueued.some((m) => m.id === saved.id)
                ? withoutQueued.map((m) => (m.id === saved.id ? saved : m))
                : [...withoutQueued, saved];
            });
          }
          refreshSidebar();
        } catch (err) {
          if (isOfflineOrNetworkError(err)) {
            break; // Stop and wait for next online signal
          }
        }
      }
    } finally {
      syncingOutboxRef.current = false;
    }
  }, [isCloudConnected, unlocked, manager, refreshSidebar]);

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
        await flushOfflineOutbox();
        await loadWorkspace();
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
  }, [bootReady, unlocked, isCloudConnected, flushOfflineOutbox, loadWorkspace, refreshMessages]);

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
          let ok = unlocked;
          if (tables.has('app_auth') || tables.size === 0) {
            const rec =
              typeof store.getAuthRecord === 'function' ? await store.getAuthRecord() : null;
            saveCachedCloudAuth(rec);
            setAuthRecord(rec);
            ok = await isSessionUnlocked(rec, true, manager.getLocalStore());
            setUnlocked(ok);
          }
          if (ok) {
            const snap = await refreshSidebar();
            const allMsgs = snap?.allMessages || [];
            if (activeView.kind === 'project' && activeView.projectId) {
              const params = {};
              if (filter === 'voice') params.type = 'voice';
              else if (filter === 'pinned') params.pinned = true;
              else if (filter !== 'all') params.status = filter;
              if (searchQuery.trim()) params.q = searchQuery.trim();
              const projMsgs = allMsgs.filter((m) => m.project_id === activeView.projectId);
              const filtered = filterProjectMessages(projMsgs, params);
              setMessages((prev) => {
                const pending = prev.filter(
                  (m) =>
                    (m.__pending || m.__failed || m.__queuedOffline) &&
                    m.project_id === activeView.projectId &&
                    !filtered.some((x) => x.id === m.id)
                );
                return [...filtered, ...pending];
              });
            } else if (activeView.kind === 'smart') {
              setMessages(
                computeSmartViewMessages(activeView.view, snap?.projects || [], allMsgs)
              );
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
  }, [isCloudConnected, manager, refreshSidebar, unlocked, activeView, filter, searchQuery]);

  // Background Reminder checker (every 15s + on data change) + Native Android Alarm sync
  useEffect(() => {
    const checkReminders = () => {
      const due = findDueReminders(allMessagesForMeta, Date.now());
      setDueReminders(due);
      for (const item of due) {
        if (!notifiedIdsRef.current.has(item.id)) {
          notifiedIdsRef.current.add(item.id);
          const rType = getMessageRemindType(item.id);
          playReminderChime(rType === 'alarm');
          if (!isNativeApp() && rType !== 'in_app') {
            sendBrowserNotification(
              `TaskChat ${rType === 'alarm' ? 'Alarm' : 'Reminder'}${item.project_name ? ` — ${item.project_name}` : ''}`,
              item.content || (item.type === 'voice' ? 'Voice task due now' : 'Scheduled task')
            );
          }
        }
      }
    };
    checkReminders();
    if (isNativeApp()) {
      syncNativeReminders(allMessagesForMeta).catch(() => {});
    }
    const timer = setInterval(checkReminders, 15000);
    return () => clearInterval(timer);
  }, [allMessagesForMeta]);

  const nativeActionHandlersRef = useRef({});
  useEffect(() => {
    if (!isNativeApp()) return undefined;
    initNativeReminders().catch(() => {});
    const unsub = subscribeNativeReminderActions({
      onOpen: (projectId, messageId) => {
        if (projectId) nativeActionHandlersRef.current.onOpen?.(projectId, messageId);
      },
      onMarkDone: (messageId) => nativeActionHandlersRef.current.onMarkDone?.(messageId),
      onSnooze: (messageId, mins) => nativeActionHandlersRef.current.onSnooze?.(messageId, mins),
    });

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
    processPendingAlarmActions();
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') processPendingAlarmActions();
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      unsub();
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, []);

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
    setMessages([]);
    setActiveView({ kind: 'project', projectId });
    setFilter('all');
    setSearchQuery('');
    setHighlightMessageId(targetMessageId);
    setMobileShowChat(true);
  };

  const handleSelectSmartView = (view) => {
    setMessages([]);
    setActiveView({ kind: 'smart', view });
    setHighlightMessageId(null);
    setMobileShowChat(true);
  };

  const handleSaveCategory = async (payload) => {
    const store = manager.getStore();
    if (categoryModal.category) {
      await store.updateCategory(categoryModal.category.id, payload);
    } else {
      await store.createCategory(payload);
    }
    await refreshSidebar();
  };

  const handleDeleteCategory = async (cat) => {
    if (!window.confirm(`Delete category "${cat.name}"? Projects inside will move to General.`)) return;
    await manager.getStore().deleteCategory(cat.id);
    await refreshSidebar();
  };

  const handleSaveProject = async (payload) => {
    const store = manager.getStore();
    if (projectModal.project) {
      await store.updateProject(projectModal.project.id, payload);
      await refreshSidebar();
    } else {
      await store.createProject(payload);
      await refreshSidebar();
    }
  };

  const handleUpdateProject = async (id, payload) => {
    await manager.getStore().updateProject(id, payload);
    await refreshSidebar();
  };

  const handleDeleteProject = async (project) => {
    if (!window.confirm(`Delete "${project.name}" and all its tasks & voice notes?`)) return false;
    if (activeView.kind === 'project' && activeView.projectId === project.id) {
      const remaining = projects.filter((p) => p.id !== project.id);
      const next = remaining.find((p) => !p.is_archived) || remaining[0];
      setMessages([]);
      setActiveView(next ? { kind: 'project', projectId: next.id } : { kind: 'smart', view: 'pending' });
      setMobileShowChat(false);
    }
    const queued = await listOutboxItems(project.id);
    for (const q of queued) {
      await removeOutboxItem(q.id);
    }
    await manager.getStore().deleteProject(project.id);
    await refreshSidebar();
    return true;
  };

  const handleClearProjectChat = async (project, { onlyDone = false } = {}) => {
    if (!project) return false;
    const promptMsg = onlyDone
      ? `Clear all completed (Done) tasks & their media in "${project.name}"?`
      : `Clear ALL messages, voice notes, and attachments in "${project.name}"?\n\nThe project itself will remain, but its chat history will be permanently deleted.`;
    if (!window.confirm(promptMsg)) return false;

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
      `TaskChat Export — ${project.name}`,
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
    a.download = `taskchat-${slug}-${new Date().toISOString().slice(0, 10)}.txt`;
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

  const handleSendMessage = async (payload) => {
    if (!currentProject) return;
    const targetProjectId = currentProject.id;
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
      await enqueueOutboxItem({
        id: outboxId,
        project_id: targetProjectId,
        type: optimisticMsg.type,
        content: optimisticMsg.content,
        status: optimisticMsg.status,
        remind_at: optimisticMsg.remind_at,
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
      if (tempAudioUrl) URL.revokeObjectURL(tempAudioUrl);
      if (tempAttachUrl) URL.revokeObjectURL(tempAttachUrl);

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
          project_name: saved.project_name || currentProject.name,
          project_icon: saved.project_icon || currentProject.icon || '📁',
          project_color: saved.project_color || currentProject.color || '#10b981',
        };
        setMessages((prev) => {
          const withoutTemp = prev.filter((m) => m.id !== tempId);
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

  const handleRetrySend = async (failedMsg) => {
    const payload = failedMsg?.__payload;
    if (!payload) return;
    setMessages((prev) => prev.filter((m) => m.id !== failedMsg.id));
    await handleSendMessage(payload);
  };

  const handleUpdateMessage = async (id, payload) => {
    lastLocalWriteTsRef.current = Date.now();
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
    await manager.getStore().moveMessage(id, targetProjectId);
    setMessages((prev) => prev.filter((m) => m.id !== id));
    refreshSidebar();
  };

  const handleDeleteMessage = async (id) => {
    if (String(id).startsWith('temp-')) {
      setMessages((prev) => prev.filter((m) => m.id !== id));
      return;
    }
    if (String(id).startsWith('outbox-')) {
      await removeOutboxItem(id);
      setMessages((prev) => prev.filter((m) => m.id !== id));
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
    setMessages((prev) => prev.filter((m) => !idSet.has(m.id)));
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
    allMessagesMetaRef.current = null;
    manager.disconnectCloud();
    setIsCloudConnected(false);
    setCloudConfig(null);
    setMessages([]);
    setCategories([]);
    setProjects([]);
    setActiveView({ kind: 'project', projectId: null });
    await syncAuthAndWorkspace(false);
    if (unlocked) {
      await refreshMessages();
    }
  };

  const handleUnlock = async ({ username, password, rememberDevice }) => {
    if (!authRecord?.password_hash) {
      setUnlocked(true);
      return;
    }
    const expectedUser = String(authRecord.username || 'owner').trim().toLowerCase();
    const enteredUser = String(username || '').trim().toLowerCase();
    if (expectedUser && enteredUser !== expectedUser) {
      throw new Error('Incorrect username');
    }
    const valid = await verifyPassword(password, authRecord.password_hash);
    if (!valid) {
      throw new Error('Incorrect password');
    }

    if (!manager.isConnectedToCloud() && authRecord.enc_salt && isWebCryptoEncryptionAvailable()) {
      const key = await deriveEncryptionKey(password, authRecord.enc_salt);
      manager.getLocalStore().setEncryptionKey(key);
    }

    await markSessionUnlocked(authRecord, rememberDevice);
    setUnlocked(true);
    try {
      await loadWorkspace();
    } catch (err) {
      if (!isOfflineOrNetworkError(err)) throw err;
    }
    const promptMode = getInitialCloudPromptMode(manager.isConnectedToCloud());
    if (promptMode) {
      setCloudModal({ open: true, promptMode });
    }
  };

  const handleSetPassword = async ({ username, password, hint }) => {
    const password_hash = await hashPassword(password);
    let enc_salt = '';
    if (!manager.isConnectedToCloud() && isWebCryptoEncryptionAvailable()) {
      enc_salt = generateHexSalt(16);
      const key = await deriveEncryptionKey(password, enc_salt);
      await manager.getLocalStore().rekeyAllLocalRecords(key);
    }
    const saved = await manager.getStore().setAuthRecord({ username, password_hash, hint, enc_salt });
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
    const password_hash = await hashPassword(newPassword);
    let enc_salt = authRecord.enc_salt || '';
    if (!manager.isConnectedToCloud() && isWebCryptoEncryptionAvailable()) {
      enc_salt = generateHexSalt(16);
      const nextKey = await deriveEncryptionKey(newPassword, enc_salt);
      await manager.getLocalStore().rekeyAllLocalRecords(nextKey);
    }
    const saved = await manager.getStore().setAuthRecord({ username, password_hash, hint, enc_salt });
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
    clearSessionUnlock();
    setAuthRecord(null);
    setUnlocked(true);
  };

  const handleLockNow = () => {
    clearSessionUnlock();
    allMessagesMetaRef.current = null;
    manager.getLocalStore().setEncryptionKey(null);
    setMessages([]);
    setCategories([]);
    setProjects([]);
    setUnlocked(false);
    setShowSettingsModal(false);
    setShowSearchModal(false);
  };

  const handleExportBackup = async () => {
    const data = await manager.getStore().getRawExportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `taskchat-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportBackup = async (json) => {
    await manager.getLocalStore().importRawBackup(json);
    await loadWorkspace();
    await refreshMessages();
  };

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

  if (!bootReady) {
    return (
      <div className="h-[100dvh] flex items-center justify-center bg-[var(--bg-app)] text-sm text-[var(--text-secondary)]">
        Loading TaskChat...
      </div>
    );
  }

  if (authRecord?.password_hash && !unlocked) {
    return (
      <LoginLockScreen
        authRecord={authRecord}
        isCloudConnected={isCloudConnected}
        onUnlock={handleUnlock}
      />
    );
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      <ReminderBanner
        reminders={dueReminders}
        onOpenTask={(item) => handleSelectProject(item.project_id, item.id)}
        onMarkDone={(item) => handleUpdateMessage(item.id, { status: 'done' })}
        onSnooze={handleSnoozeReminder}
        onDismiss={handleDismissReminder}
      />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className={`${mobileShowChat ? 'hidden md:flex' : 'flex'} w-full md:w-auto h-full`}>
          <Sidebar
            isCloudConnected={isCloudConnected}
            hasPassword={Boolean(authRecord?.password_hash)}
            categories={categories}
            projects={activeProjects}
            archivedProjects={archivedProjects}
            activeView={activeView}
            smartCounts={smartCounts}
            onSelectProject={(id) => handleSelectProject(id)}
            onSelectSmartView={handleSelectSmartView}
            onNewCategory={() => setCategoryModal({ open: true, category: null })}
            onEditCategory={(cat) => setCategoryModal({ open: true, category: cat })}
            onDeleteCategory={handleDeleteCategory}
            onNewProject={(catId) =>
              setProjectModal({ open: true, project: null, defaultCategoryId: catId || null })
            }
            onEditProject={(p) =>
              setProjectModal({ open: true, project: p, defaultCategoryId: p.category_id || null })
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
            mobileShowChat ? 'flex' : 'hidden md:flex'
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
              onBackMobile={() => setMobileShowChat(false)}
              onJumpToProject={(projectId, msgId) => handleSelectProject(projectId, msgId)}
              onUpdateMessage={handleUpdateMessage}
              onToggleReaction={handleToggleReaction}
              onCreateSticker={handleCreateSticker}
              onMoveMessage={handleMoveMessage}
              onDeleteMessage={handleDeleteMessage}
              onRetrySend={handleRetrySend}
            />
          ) : (
            <ChatPane
              project={currentProject}
              projects={activeProjects}
              categories={categories}
              messages={messages}
              loading={loadingMessages}
              stickers={stickers}
              theme={theme}
              dictationLangId={dictationLangId}
              onChangeDictationLang={setDictationLangId}
              onOpenSettings={() => setShowSettingsModal(true)}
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
              onSendMessage={handleSendMessage}
              onUpdateMessage={handleUpdateMessage}
              onToggleReaction={handleToggleReaction}
              onCreateSticker={handleCreateSticker}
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
          onSave={handleSaveCategory}
          onClose={() => setCategoryModal({ open: false, category: null })}
        />
      )}

      {projectModal.open && (
        <ProjectModal
          project={projectModal.project}
          categories={categories}
          defaultCategoryId={projectModal.defaultCategoryId}
          onSave={handleSaveProject}
          onClearChat={handleClearProjectChat}
          onExportChat={handleExportProjectChat}
          onToggleArchive={async (p) => {
            await handleUpdateProject(p.id, { is_archived: !p.is_archived });
          }}
          onDeleteProject={handleDeleteProject}
          onClose={() =>
            setProjectModal({ open: false, project: null, defaultCategoryId: null })
          }
        />
      )}

      {showSearchModal && (
        <GlobalSearchModal
          onSearch={(q) => manager.getStore().getSmartMessages('search', q)}
          onJumpToProject={(projectId, msgId) => handleSelectProject(projectId, msgId)}
          onClose={() => setShowSearchModal(false)}
        />
      )}

      {cloudModal.open && (
        <CloudSyncModal
          promptMode={cloudModal.promptMode}
          isConnected={isCloudConnected}
          cloudConfig={cloudConfig}
          onConnect={handleConnectCloud}
          onDisconnect={handleDisconnectCloud}
          onDismissPrompt={markCloudPromptHandled}
          onClose={() => setCloudModal({ open: false, promptMode: 'setup' })}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          isCloudConnected={isCloudConnected}
          authRecord={authRecord}
          theme={theme}
          dictationLangId={dictationLangId}
          onChangeDictationLang={setDictationLangId}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          stickers={stickers}
          onDeleteSticker={handleDeleteSticker}
          onOpenStorage={() => setShowStorageModal(true)}
          onOpenCloud={() => setCloudModal({ open: true, promptMode: 'setup' })}
          onSetPassword={handleSetPassword}
          onChangePassword={handleChangePassword}
          onRemovePassword={handleRemovePassword}
          onLockNow={handleLockNow}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onResetLocalData={handleResetLocalData}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showStorageModal && (
        <StorageAnalyzerModal
          isCloudConnected={isCloudConnected}
          getStorageReport={handleGetStorageReport}
          onDeleteMessages={handleDeleteMediaMessages}
          onClose={() => setShowStorageModal(false)}
        />
      )}
    </div>
  );
}
