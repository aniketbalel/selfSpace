import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Notifications from 'expo-notifications';
import { Image, NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { messageIdToNotificationId, uuid } from './helpers';
import type { Message, RemindType, SharedPayload } from './types';

export const NATIVE_REMINDER_CHANNEL_ID = 'taskchat_alarms';
export const NATIVE_REMINDER_ACTION_TYPE_ID = 'TASKCHAT_REMINDER_ACTIONS';
const REMIND_TYPES_STORAGE_KEY = 'taskchat_remind_types_v1';
const DEFAULT_REMIND_TYPE_KEY = 'taskchat_default_remind_type_v1';
const EVENT_SHARE_RECEIVED = 'TaskChatShareReceived';

const VALID_REMIND_TYPES: RemindType[] = ['in_app', 'notification', 'alarm'];

const NativeMod = Platform.OS === 'android' ? NativeModules.TaskChatNative : null;
const nativeEmitter = NativeMod ? new NativeEventEmitter(NativeMod) : null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

let remindTypeCache: Record<string, RemindType> = {};
let defaultRemindTypeCache: RemindType = 'alarm';
let cacheLoaded = false;

export async function loadRemindTypePrefs(): Promise<{
  map: Record<string, RemindType>;
  defaultType: RemindType;
}> {
  try {
    const [rawMap, rawDef] = await Promise.all([
      AsyncStorage.getItem(REMIND_TYPES_STORAGE_KEY),
      AsyncStorage.getItem(DEFAULT_REMIND_TYPE_KEY),
    ]);
    if (rawMap) {
      const parsed = JSON.parse(rawMap);
      if (parsed && typeof parsed === 'object') remindTypeCache = parsed;
    }
    if (rawDef && VALID_REMIND_TYPES.includes(rawDef as RemindType)) {
      defaultRemindTypeCache = rawDef as RemindType;
    }
  } catch {
    // ignore
  }
  cacheLoaded = true;
  return { map: remindTypeCache, defaultType: defaultRemindTypeCache };
}

export function getDefaultRemindTypeSync(): RemindType {
  return defaultRemindTypeCache;
}

export async function saveDefaultRemindType(type: RemindType): Promise<RemindType> {
  const clean: RemindType = VALID_REMIND_TYPES.includes(type) ? type : 'alarm';
  defaultRemindTypeCache = clean;
  try {
    await AsyncStorage.setItem(DEFAULT_REMIND_TYPE_KEY, clean);
  } catch {
    // ignore
  }
  return clean;
}

export function getMessageRemindTypeSync(messageId?: string | null): RemindType {
  if (!messageId) return defaultRemindTypeCache;
  const val = remindTypeCache[String(messageId)];
  return VALID_REMIND_TYPES.includes(val) ? val : defaultRemindTypeCache;
}

export async function saveMessageRemindType(messageId: string, type: RemindType): Promise<void> {
  if (!messageId) return;
  const clean: RemindType = VALID_REMIND_TYPES.includes(type) ? type : defaultRemindTypeCache;
  remindTypeCache[String(messageId)] = clean;
  const keys = Object.keys(remindTypeCache);
  if (keys.length > 500) {
    const trimmed: Record<string, RemindType> = {};
    for (const k of keys.slice(-400)) trimmed[k] = remindTypeCache[k];
    remindTypeCache = trimmed;
  }
  try {
    await AsyncStorage.setItem(REMIND_TYPES_STORAGE_KEY, JSON.stringify(remindTypeCache));
  } catch {
    // ignore
  }
}

export function hasTaskChatNative(): boolean {
  return Boolean(NativeMod);
}

export async function initNativeNotifications(): Promise<void> {
  if (!cacheLoaded) await loadRemindTypePrefs();
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(NATIVE_REMINDER_CHANNEL_ID, {
      name: 'TaskChat Reminders & Alarms',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 300, 200, 300],
      lightColor: '#10b981',
      enableVibrate: true,
      enableLights: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      sound: 'default',
    }).catch(() => {});
  }
  await Notifications.setNotificationCategoryAsync(NATIVE_REMINDER_ACTION_TYPE_ID, [
    { identifier: 'done', buttonTitle: 'Mark Done', options: { opensAppToForeground: false } },
    { identifier: 'snooze', buttonTitle: 'Snooze 15m', options: { opensAppToForeground: false } },
    { identifier: 'open', buttonTitle: 'Open Task', options: { opensAppToForeground: true } },
  ]).catch(() => {});
}

export async function getNotificationPermissionStatus(): Promise<string> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status;
  } catch {
    return 'undetermined';
  }
}

export async function requestNotificationPermission(): Promise<string> {
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    return status;
  } catch {
    return 'denied';
  }
}

export async function checkExactAlarmStatus(): Promise<boolean> {
  if (!NativeMod?.checkExactAlarmPermission) return true;
  try {
    return Boolean(await NativeMod.checkExactAlarmPermission());
  } catch {
    return true;
  }
}

export async function openExactAlarmSettings(): Promise<void> {
  try {
    await NativeMod?.openExactAlarmSettings?.();
  } catch {
    // ignore
  }
}

export async function checkFullScreenAlarmStatus(): Promise<boolean> {
  if (!NativeMod?.checkFullScreenIntentPermission) return true;
  try {
    return Boolean(await NativeMod.checkFullScreenIntentPermission());
  } catch {
    return true;
  }
}

export async function openFullScreenAlarmSettings(): Promise<void> {
  try {
    await NativeMod?.openFullScreenIntentSettings?.();
  } catch {
    // ignore
  }
}

export async function checkOverlayAlarmStatus(): Promise<{
  granted: boolean;
  isXiaomiOem: boolean;
}> {
  if (!NativeMod?.checkOverlayPermission) {
    return { granted: true, isXiaomiOem: false };
  }
  try {
    const res = await NativeMod.checkOverlayPermission();
    return { granted: Boolean(res?.granted), isXiaomiOem: Boolean(res?.isXiaomiOem) };
  } catch {
    return { granted: true, isXiaomiOem: false };
  }
}

export async function openOverlayAlarmSettings(): Promise<void> {
  try {
    await NativeMod?.openOverlaySettings?.();
  } catch {
    // ignore
  }
}

export async function openOemPopupSettings(): Promise<void> {
  try {
    await NativeMod?.openOemPopupSettings?.();
  } catch {
    // ignore
  }
}

export interface NativeAlarmPlanItem {
  id: number;
  messageId: string;
  projectId: string | null;
  title: string;
  body: string;
  atMs: number;
  remindType: RemindType;
}

export async function syncNativeReminders(messages: Message[] = []): Promise<void> {
  if (!cacheLoaded) await loadRemindTypePrefs();
  const nowMs = Date.now();
  const alarms: NativeAlarmPlanItem[] = [];
  const notifPlans: NativeAlarmPlanItem[] = [];
  const seenIds = new Set<number>();

  for (const m of messages) {
    if (!m?.id || !m.remind_at || m.reminded_at) continue;
    if (m.status === 'done' || m.status === 'not_happened') continue;
    const remindType = getMessageRemindTypeSync(m.id);
    if (remindType === 'in_app') continue;
    const atMs = Date.parse(m.remind_at);
    if (!Number.isFinite(atMs) || atMs <= nowMs + 1000) continue;

    let id = messageIdToNotificationId(m.id);
    while (seenIds.has(id)) id = (id % 2147483645) + 1;
    seenIds.add(id);

    const item: NativeAlarmPlanItem = {
      id,
      messageId: String(m.id),
      projectId: m.project_id ? String(m.project_id) : null,
      title:
        remindType === 'alarm'
          ? `TaskChat Alarm${m.project_name ? ` — ${m.project_name}` : ''}`
          : `TaskChat Reminder${m.project_name ? ` — ${m.project_name}` : ''}`,
      body:
        String(m.content || '').trim() ||
        (m.type === 'voice' ? 'Voice task reminder' : 'Scheduled task reminder'),
      atMs,
      remindType,
    };

    if (remindType === 'alarm' && NativeMod?.syncAlarms) {
      alarms.push(item);
    } else {
      notifPlans.push(item);
    }
  }

  // 1. Sync lock-screen native AlarmManager alarms
  if (NativeMod?.syncAlarms) {
    try {
      await NativeMod.syncAlarms(JSON.stringify(alarms));
    } catch {
      // ignore
    }
  }

  // 2. Sync standard expo-notifications scheduled reminders
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    const { status } = await Notifications.getPermissionsAsync();
    if (status === 'granted') {
      for (const n of notifPlans.slice(0, 40)) {
        await Notifications.scheduleNotificationAsync({
          identifier: `tc_rem_${n.messageId}`,
          content: {
            title: n.title,
            body: n.body,
            categoryIdentifier: NATIVE_REMINDER_ACTION_TYPE_ID,
            sound: 'default',
            data: { messageId: n.messageId, projectId: n.projectId },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(n.atMs),
            channelId: NATIVE_REMINDER_CHANNEL_ID,
          },
        });
      }
    }
  } catch {
    // ignore scheduling errors
  }
}

export interface NativeAlarmAction {
  action: 'done' | 'snooze' | 'snooze_15' | 'open' | 'dismiss';
  messageId: string;
  projectId?: string | null;
  snoozeUntilMs?: number;
}

export async function drainPendingNativeAlarmActions(): Promise<NativeAlarmAction[]> {
  if (!NativeMod?.drainPendingActions) return [];
  try {
    const raw = await NativeMod.drainPendingActions();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NativeAlarmAction[]) : [];
  } catch {
    return [];
  }
}

const handledNotifIds = new Set<string>();

function parseNotificationResponse(
  response: Notifications.NotificationResponse | null | undefined
): NativeAlarmAction | null {
  const data = response?.notification?.request?.content?.data as any;
  if (!data?.messageId) return null;
  const reqId = response?.notification?.request?.identifier || '';
  const actionId = response?.actionIdentifier || '';
  const dedupeKey = `${reqId}:${actionId}`;
  if (reqId && handledNotifIds.has(dedupeKey)) return null;
  if (reqId) handledNotifIds.add(dedupeKey);
  if (actionId === 'done') {
    return { action: 'done', messageId: String(data.messageId), projectId: data.projectId };
  }
  if (actionId === 'snooze') {
    return {
      action: 'snooze',
      messageId: String(data.messageId),
      projectId: data.projectId,
      snoozeUntilMs: Date.now() + 15 * 60 * 1000,
    };
  }
  return { action: 'open', messageId: String(data.messageId), projectId: data.projectId };
}

export async function drainLastNotificationResponse(): Promise<NativeAlarmAction | null> {
  try {
    const response = await Notifications.getLastNotificationResponseAsync();
    return parseNotificationResponse(response);
  } catch {
    return null;
  }
}

export function subscribeNotificationActions(
  onAction: (action: NativeAlarmAction) => void
): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const act = parseNotificationResponse(response);
    if (act) onAction(act);
  });
  return () => sub.remove();
}

export async function drainPendingNativeShare(): Promise<SharedPayload | null> {
  if (!NativeMod?.drainPendingShare) return null;
  try {
    const raw = await NativeMod.drainPendingShare();
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed) return null;
    return {
      subject: String(parsed.subject || ''),
      text: String(parsed.text || ''),
      files: Array.isArray(parsed.files) ? parsed.files : [],
    };
  } catch {
    return null;
  }
}

export function subscribeNativeShareEvents(
  onShare: (payload: SharedPayload) => void
): () => void {
  if (!nativeEmitter) return () => {};
  const sub = nativeEmitter.addListener(EVENT_SHARE_RECEIVED, (raw: string) => {
    try {
      const parsed = JSON.parse(raw);
      if (!parsed) return;
      onShare({
        subject: String(parsed.subject || ''),
        text: String(parsed.text || ''),
        files: Array.isArray(parsed.files) ? parsed.files : [],
      });
    } catch {
      // ignore
    }
  });
  return () => sub.remove();
}

export interface CompressedImageResult {
  uri: string;
  name: string;
  mime: string;
  size: number;
  width: number;
  height: number;
}

function getImageDimensions(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      () => resolve({ width: 0, height: 0 })
    );
  });
}

export async function compressImageUri(
  uri: string,
  originalName = 'photo.jpg',
  maxDim = 1600,
  compress = 0.78,
  knownDims?: { width?: number; height?: number }
): Promise<CompressedImageResult> {
  try {
    const dims =
      knownDims?.width && knownDims?.height && knownDims.width > 0 && knownDims.height > 0
        ? { width: knownDims.width, height: knownDims.height }
        : await getImageDimensions(uri);
    const actions: ImageManipulator.Action[] =
      dims.width > maxDim || dims.height > maxDim
        ? [
            dims.width >= dims.height
              ? { resize: { width: maxDim } }
              : { resize: { height: maxDim } },
          ]
        : [];
    const result = await ImageManipulator.manipulateAsync(uri, actions, {
      compress,
      format: ImageManipulator.SaveFormat.JPEG,
    });
    const info = await FileSystem.getInfoAsync(result.uri).catch(() => null);
    const size = info && 'size' in info && typeof info.size === 'number' ? info.size : 0;
    const baseName = originalName.replace(/\.[^.]+$/, '') || 'photo';
    return {
      uri: result.uri,
      name: `${baseName}.jpg`,
      mime: 'image/jpeg',
      size,
      width: result.width,
      height: result.height,
    };
  } catch {
    const info = await FileSystem.getInfoAsync(uri).catch(() => null);
    const size = info && 'size' in info && typeof info.size === 'number' ? info.size : 0;
    return {
      uri,
      name: originalName,
      mime: 'image/jpeg',
      size,
      width: 0,
      height: 0,
    };
  }
}

export async function hydrateSharedFiles(
  fileMetas: SharedPayload['files'] = []
): Promise<CompressedImageResult[]> {
  if (!NativeMod?.readSharedFile || !fileMetas.length) return [];
  const results: CompressedImageResult[] = [];
  const cacheDir = `${FileSystem.cacheDirectory || FileSystem.documentDirectory || ''}tc_share_tmp/`;
  const dirInfo = await FileSystem.getInfoAsync(cacheDir).catch(() => ({ exists: false }));
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(cacheDir, { intermediates: true }).catch(() => {});
  }

  for (const meta of fileMetas) {
    try {
      const raw = await NativeMod.readSharedFile(meta.id);
      if (!raw) continue;
      const obj = JSON.parse(raw);
      if (!obj?.base64) continue;
      const tmpUri = `${cacheDir}${uuid()}.bin`;
      await FileSystem.writeAsStringAsync(tmpUri, obj.base64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const compressed = await compressImageUri(tmpUri, obj.name || meta.name || 'shared_photo.jpg');
      if (compressed.uri !== tmpUri) {
        await FileSystem.deleteAsync(tmpUri, { idempotent: true }).catch(() => {});
      }
      results.push(compressed);
    } catch {
      // skip unreadable file
    }
  }
  return results;
}

export async function discardNativeSharedFiles(ids: string[]): Promise<void> {
  if (!NativeMod?.discardSharedFiles || !ids.length) return;
  try {
    await NativeMod.discardSharedFiles(ids);
  } catch {
    // ignore
  }
}

export async function recognizeReceiptText(uri: string): Promise<string> {
  if (!uri || !NativeMod?.recognizeTextFromImage) return '';
  try {
    const task = NativeMod.recognizeTextFromImage(uri);
    const timeout = new Promise<string>((resolve) => setTimeout(() => resolve(''), 5000));
    const raw = await Promise.race([task, timeout]);
    if (!raw || typeof raw !== 'string') return '';
    const parsed = JSON.parse(raw);
    return typeof parsed?.text === 'string' ? parsed.text.trim() : '';
  } catch {
    return '';
  }
}

export async function getNativeAppIcon(): Promise<string | null> {
  if (!NativeMod?.getAppIcon) return null;
  try {
    const id = await NativeMod.getAppIcon();
    return typeof id === 'string' && id ? id : null;
  } catch {
    return null;
  }
}

export async function setNativeAppIcon(
  presetId: string
): Promise<{ ok: boolean; reason?: string }> {
  if (!NativeMod?.setAppIcon) {
    return { ok: false, reason: 'unavailable' };
  }
  try {
    const raw = await NativeMod.setAppIcon(presetId);
    if (!raw || typeof raw !== 'string') return { ok: false, reason: 'empty' };
    const parsed = JSON.parse(raw);
    if (parsed?.ok) return { ok: true };
    return { ok: false, reason: String(parsed?.reason || 'failed') };
  } catch (err: any) {
    return { ok: false, reason: String(err?.message || 'error') };
  }
}
