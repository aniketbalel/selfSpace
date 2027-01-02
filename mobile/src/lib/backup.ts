// SelfSpace modular JSON backup & weekly auto-backup helpers (Android)
// Format: versioned UTF-8 JSON (.json) — human-readable, tiny for text/links/expenses,
// safe across app updates, and validated by scope before restoring.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import type {
  CurrencySymbol,
  ExpenseEntry,
  LinkMeta,
  MoneyAccount,
  MoneyAccountGroup,
  MoneyCategory,
  SpendDailyNote,
} from './superFeatures';
import type { Category, Message, Project } from './types';

export const BACKUP_APP_NAME = 'SelfSpace';
export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const BACKUP_PREFS_KEY = 'selfspace_backup_prefs_v1';

export type BackupScope = 'notes' | 'saves' | 'spend' | 'all';

export interface BackupPrefs {
  enabled: boolean;
  folderUri: string | null;
  folderName: string;
  lastBackupAt: string | null;
}

export interface BackupWorkspaceState {
  projects: Project[];
  categories: Category[];
  messages: Message[];
  folderProjectIds: string[];
  linkMeta: Record<string, LinkMeta>;
  expenses: ExpenseEntry[];
  moneyAccounts: MoneyAccount[];
  moneyAccountGroups: MoneyAccountGroup[];
  customMoneyCategories: MoneyCategory[];
  moneySubcategories: Record<string, string[]>;
  moneyTags: string[];
  spendDailyNotes?: SpendDailyNote[];
  defaultCurrency: CurrencySymbol;
}

export interface ParsedBackup {
  isLegacy: boolean;
  scope: BackupScope;
  formatVersion: number;
  exportedAt: string | null;
  counts: Record<string, number>;
  data: any;
}

function dateStamp(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getBackupFilename(scope: BackupScope = 'all', date = new Date()): string {
  return `selfspace-${scope}-${dateStamp(date)}.json`;
}

export function buildScopedBackup(scope: BackupScope, state: BackupWorkspaceState, now = new Date()) {
  const folderSet = new Set(Array.isArray(state.folderProjectIds) ? state.folderProjectIds : []);
  const projects = Array.isArray(state.projects) ? state.projects : [];
  const categories = Array.isArray(state.categories) ? state.categories : [];
  const messages = Array.isArray(state.messages) ? state.messages : [];

  const noteProjects = projects.filter((p) => p && !folderSet.has(p.id));
  const noteProjectIds = new Set(noteProjects.map((p) => p.id));
  const noteMessages = messages.filter((m) => m && noteProjectIds.has(m.project_id));

  const saveFolders = projects.filter((p) => p && folderSet.has(p.id));
  const saveFolderIds = new Set(saveFolders.map((p) => p.id));
  const saveMessages = messages.filter((m) => m && saveFolderIds.has(m.project_id));

  const counts: Record<string, number> = {};
  const data: Record<string, any> = {};

  if (scope === 'notes' || scope === 'all') {
    data.notes = {
      categories,
      projects: noteProjects,
      messages: noteMessages,
    };
    counts.categories = categories.length;
    counts.noteProjects = noteProjects.length;
    counts.noteMessages = noteMessages.length;
  }

  if (scope === 'saves' || scope === 'all') {
    data.saves = {
      folderProjectIds: Array.from(saveFolderIds),
      folders: saveFolders,
      messages: saveMessages,
      linkMeta: state.linkMeta || {},
    };
    counts.saveFolders = saveFolders.length;
    counts.saveItems = saveMessages.length;
  }

  if (scope === 'spend' || scope === 'all') {
    data.spend = {
      expenses: Array.isArray(state.expenses) ? state.expenses : [],
      moneyAccounts: Array.isArray(state.moneyAccounts) ? state.moneyAccounts : [],
      moneyAccountGroups: Array.isArray(state.moneyAccountGroups) ? state.moneyAccountGroups : [],
      customMoneyCategories: Array.isArray(state.customMoneyCategories) ? state.customMoneyCategories : [],
      moneySubcategories: state.moneySubcategories || {},
      moneyTags: Array.isArray(state.moneyTags) ? state.moneyTags : [],
      spendDailyNotes: Array.isArray(state.spendDailyNotes) ? state.spendDailyNotes : [],
      defaultCurrency: state.defaultCurrency || '₹',
    };
    counts.transactions = data.spend.expenses.length;
    counts.accounts = data.spend.moneyAccounts.length;
  }

  return {
    app: BACKUP_APP_NAME,
    formatVersion: BACKUP_FORMAT_VERSION,
    scope,
    exportedAt: now.toISOString(),
    counts,
    data,
  };
}

export function parseBackupPayload(raw: string | Record<string, any>): ParsedBackup {
  let obj: any = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      throw new Error('Invalid JSON backup file.');
    }
  }
  if (!obj || typeof obj !== 'object') {
    throw new Error('Backup file is empty or corrupted.');
  }

  if (obj.app === BACKUP_APP_NAME && obj.data && typeof obj.data === 'object') {
    const scope: BackupScope = ['notes', 'saves', 'spend', 'all'].includes(obj.scope) ? obj.scope : 'all';
    return {
      isLegacy: false,
      scope,
      formatVersion: Number(obj.formatVersion) || 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : null,
      counts: obj.counts && typeof obj.counts === 'object' ? obj.counts : {},
      data: obj.data,
    };
  }

  if (Array.isArray(obj.projects) || Array.isArray(obj.messages) || Array.isArray(obj.categories)) {
    return {
      isLegacy: true,
      scope: 'all',
      formatVersion: 0,
      exportedAt: null,
      counts: {
        projects: Array.isArray(obj.projects) ? obj.projects.length : 0,
        messages: Array.isArray(obj.messages) ? obj.messages.length : 0,
      },
      data: obj,
    };
  }

  throw new Error('This file is not a valid SelfSpace backup.');
}

export function isWeeklyBackupDue(lastBackupAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!lastBackupAt) return true;
  const lastMs = Date.parse(String(lastBackupAt));
  if (!Number.isFinite(lastMs) || lastMs <= 0) return true;
  return nowMs - lastMs >= BACKUP_WEEK_MS;
}

export function formatBackupStatusText(lastBackupAt: string | null | undefined, enabled: boolean, nowMs = Date.now()): string {
  if (!lastBackupAt) {
    return enabled ? 'No backup yet · Due now' : 'No backup created yet';
  }
  const lastMs = Date.parse(String(lastBackupAt));
  if (!Number.isFinite(lastMs)) return 'No backup created yet';
  const lastDate = new Date(lastMs).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  if (!enabled) return `Last backup: ${lastDate}`;
  const remainingMs = BACKUP_WEEK_MS - (nowMs - lastMs);
  if (remainingMs <= 0) return `Last backup: ${lastDate} · Due now`;
  const daysLeft = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
  return `Last: ${lastDate} · Next in ${daysLeft}d`;
}

export async function readBackupPrefs(): Promise<BackupPrefs> {
  try {
    const raw = await AsyncStorage.getItem(BACKUP_PREFS_KEY);
    if (!raw) return { enabled: false, folderUri: null, folderName: '', lastBackupAt: null };
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed?.enabled),
      folderUri: typeof parsed?.folderUri === 'string' ? parsed.folderUri : null,
      folderName: typeof parsed?.folderName === 'string' ? parsed.folderName : '',
      lastBackupAt: typeof parsed?.lastBackupAt === 'string' ? parsed.lastBackupAt : null,
    };
  } catch {
    return { enabled: false, folderUri: null, folderName: '', lastBackupAt: null };
  }
}

export async function saveBackupPrefs(prefs: BackupPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(BACKUP_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function extractSafFolderName(directoryUri: string): string {
  try {
    const decoded = decodeURIComponent(directoryUri);
    const parts = decoded.split(/[:/]/).filter(Boolean);
    return parts[parts.length - 1] || 'Selected Folder';
  } catch {
    return 'Selected Folder';
  }
}

export async function pickBackupFolderSaf(): Promise<{ uri: string; name: string } | null> {
  const perm = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!perm.granted || !perm.directoryUri) return null;
  return {
    uri: perm.directoryUri,
    name: extractSafFolderName(perm.directoryUri),
  };
}

export async function writeSeparateBackupsToFolder(
  folderUri: string,
  state: BackupWorkspaceState,
  now = new Date()
): Promise<string[]> {
  const scopes: BackupScope[] = ['notes', 'saves', 'spend'];
  const written: string[] = [];
  for (const scope of scopes) {
    const payload = buildScopedBackup(scope, state, now);
    const filename = getBackupFilename(scope, now);
    const fileUri = await FileSystem.StorageAccessFramework.createFileAsync(
      folderUri,
      filename,
      'application/json'
    );
    await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(payload, null, 2), {
      encoding: FileSystem.EncodingType.UTF8,
    });
    written.push(filename);
  }
  return written;
}

export async function shareSingleBackup(
  scope: BackupScope,
  state: BackupWorkspaceState
): Promise<string> {
  const now = new Date();
  const payload = buildScopedBackup(scope, state, now);
  const filename = getBackupFilename(scope, now);
  const dest = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(dest, JSON.stringify(payload, null, 2), {
    encoding: FileSystem.EncodingType.UTF8,
  });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(dest, { mimeType: 'application/json', dialogTitle: `Save ${scope} backup` });
  }
  return filename;
}
