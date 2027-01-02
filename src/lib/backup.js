// SelfSpace modular JSON backup & weekly auto-backup helpers (Web)
// Format: versioned UTF-8 JSON (.json) — human-readable, tiny for text/links/expenses,
// safe across app updates, and validated by scope before restoring.

export const BACKUP_APP_NAME = 'SelfSpace';
export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
export const BACKUP_PREFS_KEY = 'selfspace_backup_prefs_v1';

export const BACKUP_SCOPES = ['notes', 'saves', 'spend', 'all'];

function dateStamp(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getBackupFilename(scope = 'all', date = new Date()) {
  const safe = BACKUP_SCOPES.includes(scope) ? scope : 'all';
  return `selfspace-${safe}-${dateStamp(date)}.json`;
}

export function buildScopedBackup(scope, state = {}, now = new Date()) {
  const safeScope = BACKUP_SCOPES.includes(scope) ? scope : 'all';
  const projects = Array.isArray(state.projects) ? state.projects : [];
  const categories = Array.isArray(state.categories) ? state.categories : [];
  const messages = Array.isArray(state.messages) ? state.messages : [];
  const folderIds = Array.isArray(state.folderProjectIds) ? state.folderProjectIds : [];
  const folderSet = new Set(folderIds);

  const noteProjects = projects.filter((p) => p && !folderSet.has(p.id));
  const noteProjectIds = new Set(noteProjects.map((p) => p.id));
  const noteMessages = messages.filter((m) => m && noteProjectIds.has(m.project_id));

  const saveFolders = projects.filter((p) => p && folderSet.has(p.id));
  const saveFolderIds = new Set(saveFolders.map((p) => p.id));
  const saveMessages = messages.filter((m) => m && saveFolderIds.has(m.project_id));

  const expenses = Array.isArray(state.expenses) ? state.expenses : [];
  const moneyAccounts = Array.isArray(state.moneyAccounts) ? state.moneyAccounts : [];
  const moneyAccountGroups = Array.isArray(state.moneyAccountGroups) ? state.moneyAccountGroups : [];
  const customMoneyCategories = Array.isArray(state.customMoneyCategories) ? state.customMoneyCategories : [];
  const moneySubcategories =
    state.moneySubcategories && typeof state.moneySubcategories === 'object' ? state.moneySubcategories : {};
  const moneyTags = Array.isArray(state.moneyTags) ? state.moneyTags : [];
  const spendDailyNotes = Array.isArray(state.spendDailyNotes) ? state.spendDailyNotes : [];
  const defaultCurrency = state.defaultCurrency || '₹';
  const linkMeta = state.linkMeta && typeof state.linkMeta === 'object' ? state.linkMeta : {};
  const customStickers = Array.isArray(state.customStickers) ? state.customStickers : [];

  const counts = {};
  const data = {};

  if (safeScope === 'notes' || safeScope === 'all') {
    data.notes = {
      categories,
      projects: noteProjects,
      messages: noteMessages,
      customStickers,
    };
    counts.categories = categories.length;
    counts.noteProjects = noteProjects.length;
    counts.noteMessages = noteMessages.length;
  }

  if (safeScope === 'saves' || safeScope === 'all') {
    const scopedLinkMeta = {};
    for (const [k, v] of Object.entries(linkMeta)) {
      scopedLinkMeta[k] = v;
    }
    data.saves = {
      folderProjectIds: Array.from(saveFolderIds),
      folders: saveFolders,
      messages: saveMessages,
      linkMeta: scopedLinkMeta,
    };
    counts.saveFolders = saveFolders.length;
    counts.saveItems = saveMessages.length;
  }

  if (safeScope === 'spend' || safeScope === 'all') {
    data.spend = {
      expenses,
      moneyAccounts,
      moneyAccountGroups,
      customMoneyCategories,
      moneySubcategories,
      moneyTags,
      spendDailyNotes,
      defaultCurrency,
    };
    counts.transactions = expenses.length;
    counts.accounts = moneyAccounts.length;
  }

  return {
    app: BACKUP_APP_NAME,
    formatVersion: BACKUP_FORMAT_VERSION,
    scope: safeScope,
    exportedAt: now.toISOString(),
    counts,
    data,
  };
}

export function parseBackupPayload(raw) {
  let obj = raw;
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

  // Modern versioned SelfSpace scoped envelope
  if (obj.app === BACKUP_APP_NAME && obj.data && typeof obj.data === 'object') {
    const scope = BACKUP_SCOPES.includes(obj.scope) ? obj.scope : 'all';
    return {
      isLegacy: false,
      scope,
      formatVersion: Number(obj.formatVersion) || 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : null,
      counts: obj.counts && typeof obj.counts === 'object' ? obj.counts : {},
      data: obj.data,
    };
  }

  // Legacy full JSON backup format (categories / projects / messages)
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

export function isWeeklyBackupDue(lastBackupAt, nowMs = Date.now()) {
  if (!lastBackupAt) return true;
  const lastMs = typeof lastBackupAt === 'number' ? lastBackupAt : Date.parse(String(lastBackupAt));
  if (!Number.isFinite(lastMs) || lastMs <= 0) return true;
  return nowMs - lastMs >= BACKUP_WEEK_MS;
}

export function formatBackupStatusText(lastBackupAt, enabled, nowMs = Date.now()) {
  if (!lastBackupAt) {
    return enabled ? 'No backup yet · Due now' : 'No backup created yet';
  }
  const lastMs = typeof lastBackupAt === 'number' ? lastBackupAt : Date.parse(String(lastBackupAt));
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

export function readBackupPrefs() {
  try {
    const raw = localStorage.getItem(BACKUP_PREFS_KEY);
    if (!raw) return { enabled: false, lastBackupAt: null, folderName: '' };
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed?.enabled),
      lastBackupAt: typeof parsed?.lastBackupAt === 'string' ? parsed.lastBackupAt : null,
      folderName: typeof parsed?.folderName === 'string' ? parsed.folderName : '',
    };
  } catch {
    return { enabled: false, lastBackupAt: null, folderName: '' };
  }
}

export function saveBackupPrefs(prefs) {
  try {
    localStorage.setItem(BACKUP_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function triggerJsonDownload(filename, payload) {
  const json = typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
