export const NATIVE_REMINDER_CHANNEL_ID = 'taskchat_alarms';
export const NATIVE_REMINDER_ACTION_TYPE_ID = 'TASKCHAT_REMINDER_ACTIONS';

const REMIND_TYPES_STORAGE_KEY = 'taskchat_remind_types_v1';
const DEFAULT_REMIND_TYPE_KEY = 'taskchat_default_remind_type_v1';
export const VALID_REMIND_TYPES = ['in_app', 'notification', 'alarm'];

export function isNativeApp() {
  return false;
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
        ? `SelfSpace Alarm${m.project_name ? ` — ${m.project_name}` : ''}`
        : `SelfSpace Reminder${m.project_name ? ` — ${m.project_name}` : ''}`;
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

export async function initNativeReminders() {
  // Web-only build; native alarms & notifications live in the Expo app (mobile/).
}

export async function getNotificationPermissionStatus() {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission() {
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
  return 'web';
}

export async function openExactAlarmSettings() {
  return 'web';
}

export async function checkFullScreenAlarmStatus() {
  return true;
}

export async function openFullScreenAlarmSettings() {}

export async function checkOverlayAlarmStatus() {
  return { granted: true, isXiaomiOem: false };
}

export async function openOverlayAlarmSettings() {}

export async function openOemPopupSettings() {}

export function syncNativeReminders(messages = []) {
  pruneRemindTypesMap(messages);
  return Promise.resolve();
}

export async function drainPendingNativeAlarmActions() {
  return [];
}

export function subscribeNativeReminderActions() {
  return () => {};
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
