import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export const NATIVE_REMINDER_CHANNEL_ID = 'taskchat_alarms';
export const NATIVE_REMINDER_ACTION_TYPE_ID = 'TASKCHAT_REMINDER_ACTIONS';

const REMIND_TYPES_STORAGE_KEY = 'taskchat_remind_types_v1';
const DEFAULT_REMIND_TYPE_KEY = 'taskchat_default_remind_type_v1';
export const VALID_REMIND_TYPES = ['in_app', 'notification', 'alarm'];

const TaskChatAlarm = registerPlugin('TaskChatAlarm');

let nativeInitPromise = null;
let nativeSyncChain = Promise.resolve();

export function isNativeApp() {
  try {
    return Boolean(Capacitor?.isNativePlatform?.());
  } catch {
    return false;
  }
}

export const isNativeAndroid = isNativeApp;

export function getDefaultRemindType() {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(DEFAULT_REMIND_TYPE_KEY);
      if (VALID_REMIND_TYPES.includes(saved)) return saved;
    }
  } catch {
    // ignore storage errors
  }
  return isNativeApp() ? 'alarm' : 'notification';
}

export function setDefaultRemindType(type) {
  const clean = VALID_REMIND_TYPES.includes(type) ? type : 'notification';
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DEFAULT_REMIND_TYPE_KEY, clean);
    }
  } catch {
    // ignore
  }
  return clean;
}

export function readRemindTypesMap() {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(REMIND_TYPES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getMessageRemindType(messageId) {
  if (!messageId) return getDefaultRemindType();
  const map = readRemindTypesMap();
  const val = map[String(messageId)];
  return VALID_REMIND_TYPES.includes(val) ? val : getDefaultRemindType();
}

export function setMessageRemindType(messageId, type) {
  if (!messageId) return;
  const clean = VALID_REMIND_TYPES.includes(type) ? type : getDefaultRemindType();
  try {
    if (typeof localStorage !== 'undefined') {
      const map = readRemindTypesMap();
      map[String(messageId)] = clean;
      const keys = Object.keys(map);
      if (keys.length > 500) {
        const trimmed = {};
        for (const k of keys.slice(-400)) {
          trimmed[k] = map[k];
        }
        localStorage.setItem(REMIND_TYPES_STORAGE_KEY, JSON.stringify(trimmed));
      } else {
        localStorage.setItem(REMIND_TYPES_STORAGE_KEY, JSON.stringify(map));
      }
    }
  } catch {
    // ignore
  }
}

export function pruneRemindTypesMap(messages = []) {
  if (!Array.isArray(messages) || messages.length === 0) return;
  try {
    if (typeof localStorage === 'undefined') return;
    const map = readRemindTypesMap();
    const keys = Object.keys(map);
    if (keys.length <= 50) return;
    const validIds = new Set(messages.map((m) => (m && m.id ? String(m.id) : '')).filter(Boolean));
    let changed = false;
    const next = {};
    for (const k of keys) {
      if (validIds.has(k)) {
        next[k] = map[k];
      } else {
        changed = true;
      }
    }
    if (changed) {
      localStorage.setItem(REMIND_TYPES_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Deterministic positive 31-bit integer (1..2147483646) for Android NotificationCompat IDs.
 */
export function messageIdToNotificationId(messageId) {
  const str = String(messageId || '');
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 2147483646) + 1;
}

/**
 * Build normalized list of future active reminders split by remindType ('notification' | 'alarm').
 * 'in_app' reminders stay inside the app and are excluded from OS scheduling.
 */
export function buildNativeReminderPlan(messages = [], nowMs = Date.now(), remindTypeMap = null) {
  if (!Array.isArray(messages)) return [];
  const typeMap = remindTypeMap || readRemindTypesMap();
  const defaultType = getDefaultRemindType();
  const plan = [];
  const seenIds = new Set();

  for (const m of messages) {
    if (!m || !m.id || !m.remind_at || m.reminded_at) continue;
    if (m.status === 'done' || m.status === 'not_happened') continue;

    const rawType = m.remind_type || typeMap[String(m.id)] || defaultType;
    const remindType = VALID_REMIND_TYPES.includes(rawType) ? rawType : defaultType;
    if (remindType === 'in_app') continue;

    const atMs = Date.parse(m.remind_at);
    if (!Number.isFinite(atMs) || atMs <= nowMs + 1000) continue;

    let id = messageIdToNotificationId(m.id);
    while (seenIds.has(id)) {
      id = (id % 2147483646) + 1;
    }
    seenIds.add(id);

    const title =
      remindType === 'alarm'
        ? `TaskChat Alarm${m.project_name ? ` — ${m.project_name}` : ''}`
        : `TaskChat Reminder${m.project_name ? ` — ${m.project_name}` : ''}`;
    const body =
      String(m.content || '').trim() ||
      (m.type === 'voice' ? 'Voice task reminder' : 'Scheduled task reminder');

    plan.push({
      id,
      messageId: String(m.id),
      projectId: m.project_id ? String(m.project_id) : null,
      title,
      body,
      atMs,
      remindType,
    });
  }

  return plan;
}

export function playReminderChime(isAlarm = false) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (freq, start, duration, peak = 0.14) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isAlarm ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    if (isAlarm) {
      for (let i = 0; i < 3; i++) {
        const offset = i * 0.45;
        playNote(880, now + offset, 0.18, 0.24);
        playNote(1046, now + offset + 0.18, 0.2, 0.24);
      }
      setTimeout(() => ctx.close().catch(() => {}), 1800);
    } else {
      playNote(660, now, 0.2);
      playNote(880, now + 0.16, 0.28);
      setTimeout(() => ctx.close().catch(() => {}), 700);
    }
  } catch {
    // ignore Web Audio blocks before user gesture
  }
}

function normalizeCapPermission(state) {
  if (state === 'granted') return 'granted';
  if (state === 'denied') return 'denied';
  return 'default';
}

export async function initNativeReminders() {
  if (!isNativeApp()) return;
  if (!nativeInitPromise) {
    nativeInitPromise = (async () => {
      try {
        await LocalNotifications.createChannel({
          id: NATIVE_REMINDER_CHANNEL_ID,
          name: 'TaskChat Alarms & Reminders',
          description: 'Scheduled task reminders and lock-screen alerts',
          importance: 5,
          visibility: 1,
          vibration: true,
          lights: true,
          lightColor: '#10b981',
        });
      } catch {
        // ignore channel errors on non-Android targets
      }
      try {
        await LocalNotifications.registerActionTypes({
          types: [
            {
              id: NATIVE_REMINDER_ACTION_TYPE_ID,
              actions: [
                { id: 'done', title: 'Mark Done' },
                { id: 'snooze_15', title: 'Snooze 15m' },
              ],
            },
          ],
        });
      } catch {
        // ignore action registration errors
      }
    })().catch(() => {
      nativeInitPromise = null;
    });
  }
  await nativeInitPromise;
}

export async function getNotificationPermissionStatus() {
  if (isNativeApp()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      return normalizeCapPermission(res?.display);
    } catch {
      return 'default';
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission() {
  if (isNativeApp()) {
    try {
      await initNativeReminders();
      const res = await LocalNotifications.requestPermissions();
      return normalizeCapPermission(res?.display);
    } catch {
      return 'default';
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'default';
  }
}

export async function ensureNativeNotificationPermission() {
  const status = await getNotificationPermissionStatus();
  if (status === 'default') {
    return requestNotificationPermission();
  }
  return status;
}

export async function checkExactAlarmStatus() {
  if (!isNativeApp()) return 'web';
  try {
    const res = await LocalNotifications.checkExactNotificationSetting();
    return res?.exact_alarm || 'prompt';
  } catch {
    return 'prompt';
  }
}

export async function openExactAlarmSettings() {
  if (!isNativeApp()) return 'web';
  try {
    const res = await LocalNotifications.changeExactNotificationSetting();
    return res?.exact_alarm || 'prompt';
  } catch {
    return 'prompt';
  }
}

export async function checkFullScreenAlarmStatus() {
  if (!isNativeApp()) return true;
  try {
    const res = await TaskChatAlarm.checkFullScreenIntentPermission();
    return Boolean(res?.granted);
  } catch {
    return true;
  }
}

export async function openFullScreenAlarmSettings() {
  if (!isNativeApp()) return;
  try {
    await TaskChatAlarm.openFullScreenIntentSettings();
  } catch {
    // ignore
  }
}

export async function checkOverlayAlarmStatus() {
  if (!isNativeApp()) return { granted: true, isXiaomiOem: false };
  try {
    const res = await TaskChatAlarm.checkOverlayPermission();
    return {
      granted: Boolean(res?.granted),
      isXiaomiOem: Boolean(res?.isXiaomiOem),
    };
  } catch {
    return { granted: true, isXiaomiOem: false };
  }
}

export async function openOverlayAlarmSettings() {
  if (!isNativeApp()) return;
  try {
    await TaskChatAlarm.openOverlaySettings();
  } catch {
    // ignore
  }
}

export async function openOemPopupSettings() {
  if (!isNativeApp()) return;
  try {
    await TaskChatAlarm.openOemPopupSettings();
  } catch {
    // ignore
  }
}

export function syncNativeReminders(messages = []) {
  pruneRemindTypesMap(messages);
  if (!isNativeApp()) return Promise.resolve();
  nativeSyncChain = nativeSyncChain
    .then(async () => {
      await initNativeReminders();
      const plan = buildNativeReminderPlan(messages, Date.now());
      const notificationPlan = plan.filter((item) => item.remindType === 'notification');
      const alarmPlan = plan.filter((item) => item.remindType === 'alarm');

      // 1. Sync full-screen AlarmManager alarms (TaskChatAlarm plugin)
      try {
        await TaskChatAlarm.syncAlarms({
          alarms: alarmPlan.map((a) => ({
            id: a.id,
            messageId: a.messageId,
            projectId: a.projectId || '',
            title: a.title,
            body: a.body,
            atMs: a.atMs,
          })),
        });
      } catch {
        // ignore if native alarm plugin unavailable
      }

      // 2. Sync lock-screen notifications (LocalNotifications plugin)
      const perm = await LocalNotifications.checkPermissions().catch(() => null);
      if (perm?.display !== 'granted') return;

      const desiredById = new Map(notificationPlan.map((item) => [item.id, item]));
      const pendingRes = await LocalNotifications.getPending().catch(() => ({ notifications: [] }));
      const pendingList = Array.isArray(pendingRes?.notifications) ? pendingRes.notifications : [];
      const pendingById = new Map(pendingList.map((n) => [n.id, n]));

      const toCancel = [];
      for (const p of pendingList) {
        const desired = desiredById.get(p.id);
        const pendingAt = p?.schedule?.at ? Date.parse(p.schedule.at) : NaN;
        if (
          !desired ||
          !Number.isFinite(pendingAt) ||
          Math.abs(pendingAt - desired.atMs) > 1000 ||
          p.title !== desired.title ||
          p.body !== desired.body
        ) {
          toCancel.push({ id: p.id });
        }
      }

      if (toCancel.length > 0) {
        await LocalNotifications.cancel({ notifications: toCancel }).catch(() => {});
      }

      const toSchedule = [];
      for (const item of notificationPlan) {
        const existing = pendingById.get(item.id);
        const existingAt = existing?.schedule?.at ? Date.parse(existing.schedule.at) : NaN;
        const alreadyMatching =
          existing &&
          Number.isFinite(existingAt) &&
          Math.abs(existingAt - item.atMs) <= 1000 &&
          existing.title === item.title &&
          existing.body === item.body;

        if (!alreadyMatching) {
          toSchedule.push({
            id: item.id,
            title: item.title,
            body: item.body,
            channelId: NATIVE_REMINDER_CHANNEL_ID,
            actionTypeId: NATIVE_REMINDER_ACTION_TYPE_ID,
            foreground: true,
            autoCancel: true,
            isExactNotification: true,
            schedule: {
              at: new Date(item.atMs),
              allowWhileIdle: true,
            },
            extra: {
              messageId: item.messageId,
              projectId: item.projectId,
            },
          });
        }
      }

      if (toSchedule.length > 0) {
        await LocalNotifications.schedule({ notifications: toSchedule });
      }
    })
    .catch(() => {});

  return nativeSyncChain;
}

export async function drainPendingNativeAlarmActions() {
  if (!isNativeApp()) return [];
  try {
    const res = await TaskChatAlarm.drainPendingActions();
    return Array.isArray(res?.actions) ? res.actions : [];
  } catch {
    return [];
  }
}

export function subscribeNativeReminderActions({ onOpen, onMarkDone, onSnooze } = {}) {
  if (!isNativeApp()) return () => {};
  let disposed = false;
  let handle = null;

  LocalNotifications.addListener('localNotificationActionPerformed', (event) => {
    const extra = event?.notification?.extra || {};
    const messageId = extra.messageId;
    const projectId = extra.projectId;
    const actionId = event?.actionId;

    if (actionId === 'done' && messageId) {
      onMarkDone?.(messageId);
      return;
    }
    if (actionId === 'snooze_15' && messageId) {
      onSnooze?.(messageId, 15);
      return;
    }
    if (projectId || messageId) {
      onOpen?.(projectId, messageId);
    }
  })
    .then((listenerHandle) => {
      if (disposed) {
        listenerHandle.remove().catch(() => {});
      } else {
        handle = listenerHandle;
      }
    })
    .catch(() => {});

  return () => {
    disposed = true;
    handle?.remove?.().catch(() => {});
  };
}

export function sendBrowserNotification(title, body) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/icon.svg',
      tag: `taskchat-rem-${Date.now()}`,
    });
  } catch {
    // ignore
  }
}
