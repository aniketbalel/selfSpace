import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export const NATIVE_REMINDER_CHANNEL_ID = 'taskchat_alarms';
export const NATIVE_REMINDER_ACTION_TYPE_ID = 'TASKCHAT_REMINDER_ACTIONS';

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
 * Build normalized list of future active reminders to schedule natively on Android.
 */
export function buildNativeReminderPlan(messages = [], nowMs = Date.now()) {
  if (!Array.isArray(messages)) return [];
  const plan = [];
  const seenIds = new Set();

  for (const m of messages) {
    if (!m || !m.id || !m.remind_at || m.reminded_at) continue;
    if (m.status === 'done' || m.status === 'not_happened') continue;

    const atMs = Date.parse(m.remind_at);
    if (!Number.isFinite(atMs) || atMs <= nowMs + 1000) continue;

    let id = messageIdToNotificationId(m.id);
    while (seenIds.has(id)) {
      id = (id % 2147483646) + 1;
    }
    seenIds.add(id);

    const title = m.project_name
      ? `TaskChat Alarm — ${m.project_name}`
      : 'TaskChat Alarm & Reminder';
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
    });
  }

  return plan;
}

export function playReminderChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playNote = (freq, start, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    playNote(660, now, 0.2);
    playNote(880, now + 0.16, 0.28);
    setTimeout(() => ctx.close().catch(() => {}), 700);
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
          description: 'Exact scheduled task alarms and voice note reminders',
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

export function syncNativeReminders(messages = []) {
  if (!isNativeApp()) return Promise.resolve();
  nativeSyncChain = nativeSyncChain
    .then(async () => {
      await initNativeReminders();
      const perm = await LocalNotifications.checkPermissions().catch(() => null);
      if (perm?.display !== 'granted') return;

      const plan = buildNativeReminderPlan(messages, Date.now());
      const desiredById = new Map(plan.map((item) => [item.id, item]));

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
      for (const item of plan) {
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
