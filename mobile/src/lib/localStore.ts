import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as SQLite from 'expo-sqlite';
import { BUILTIN_STICKERS } from './constants';
import {
  MAX_ATTACHMENT_BYTES,
  VALID_STATUSES,
  buildStorageReport,
  computeProjectStats,
  computeSmartViewMessages,
  filterProjectMessages,
  safeJsonArray,
  sanitizeSafeExt,
  sanitizeUploadContentType,
  uuid,
  validateAttachmentFile,
} from './helpers';
import type {
  AppAuthRecord,
  Category,
  CreateMessagePayload,
  Message,
  Project,
  Sticker,
  TaskChatStore,
  TaskStatus,
  WallpaperPrefs,
} from './types';
import { APP_PREFS_ID, parseAppPrefsRow, serializeAppPrefsRow } from './wallpapers';

const SEEDED_KEY = 'taskchat_local_seeded_v1';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RASTER_EXT_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

let dbInstance: SQLite.SQLiteDatabase | null = null;

function getDb(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync('taskchat_local.db');
    dbInstance.execSync(`
      CREATE TABLE IF NOT EXISTS app_auth (
        id TEXT PRIMARY KEY NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS stickers (
        id TEXT PRIMARY KEY NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS media_index (
        storage_key TEXT PRIMARY KEY NOT NULL,
        file_uri TEXT NOT NULL,
        mime TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0
      );
    `);
  }
  return dbInstance;
}

function getMediaDir(): string {
  return `${FileSystem.documentDirectory || FileSystem.cacheDirectory || ''}taskchat_media/`;
}

async function ensureMediaDir(): Promise<string> {
  const dir = getMediaDir();
  if (!dir) return '';
  const info = await FileSystem.getInfoAsync(dir).catch(() => ({ exists: false }));
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

function readAllJson<T = any>(table: string): T[] {
  const db = getDb();
  const rows = db.getAllSync<{ data_json: string }>(`SELECT data_json FROM ${table};`);
  const out: T[] = [];
  for (const r of rows) {
    try {
      out.push(JSON.parse(r.data_json) as T);
    } catch {
      // skip corrupt row
    }
  }
  return out;
}

function readOneJson<T = any>(table: string, id: string): T | null {
  const db = getDb();
  const row = db.getFirstSync<{ data_json: string }>(
    `SELECT data_json FROM ${table} WHERE id = ?;`,
    [id]
  );
  if (!row?.data_json) return null;
  try {
    return JSON.parse(row.data_json) as T;
  } catch {
    return null;
  }
}

function writeJson(table: string, id: string, value: any): void {
  const db = getDb();
  db.runSync(
    `INSERT OR REPLACE INTO ${table} (id, data_json) VALUES (?, ?);`,
    [id, JSON.stringify(value)]
  );
}

function deleteRow(table: string, id: string): void {
  const db = getDb();
  db.runSync(`DELETE FROM ${table} WHERE id = ?;`, [id]);
}

function pickCategoryPatch(patch: Record<string, any>) {
  const out: Record<string, any> = {};
  if (!patch || typeof patch !== 'object') return out;
  if (patch.name !== undefined) out.name = String(patch.name).trim();
  if (patch.icon !== undefined) out.icon = patch.icon;
  if (patch.color !== undefined) out.color = patch.color;
  if (patch.sort_order !== undefined) out.sort_order = Number(patch.sort_order) || 0;
  return out;
}

function pickProjectPatch(patch: Record<string, any>) {
  const out: Record<string, any> = {};
  if (!patch || typeof patch !== 'object') return out;
  if (patch.category_id !== undefined) out.category_id = patch.category_id || null;
  if (patch.name !== undefined) out.name = String(patch.name).trim();
  if (patch.description !== undefined) out.description = String(patch.description || '').trim();
  if (patch.icon !== undefined) out.icon = patch.icon;
  if (patch.color !== undefined) out.color = patch.color;
  if (patch.is_pinned !== undefined) out.is_pinned = Boolean(patch.is_pinned);
  if (patch.is_archived !== undefined) out.is_archived = Boolean(patch.is_archived);
  if (patch.sort_order !== undefined) out.sort_order = Number(patch.sort_order) || 0;
  return out;
}

function pickMessagePatch(patch: Record<string, any>) {
  const out: Record<string, any> = {};
  if (!patch || typeof patch !== 'object') return out;
  if (patch.content !== undefined) out.content = String(patch.content).trim();
  if (patch.status !== undefined && VALID_STATUSES.has(patch.status)) out.status = patch.status;
  if (patch.due_at !== undefined) out.due_at = patch.due_at || null;
  if (patch.remind_at !== undefined) out.remind_at = patch.remind_at || null;
  if (patch.reminded_at !== undefined) out.reminded_at = patch.reminded_at || null;
  if (patch.is_pinned !== undefined) out.is_pinned = Boolean(patch.is_pinned);
  if (patch.is_starred !== undefined) out.is_starred = Boolean(patch.is_starred);
  if (patch.checklist !== undefined) {
    out.checklist_json = JSON.stringify(Array.isArray(patch.checklist) ? patch.checklist : []);
  } else if (patch.checklist_json !== undefined) {
    out.checklist_json =
      typeof patch.checklist_json === 'string'
        ? patch.checklist_json
        : JSON.stringify(Array.isArray(patch.checklist_json) ? patch.checklist_json : []);
  }
  return out;
}

export interface LocalMediaRecord {
  storage_key: string;
  file_uri: string;
  mime: string;
  size_bytes: number;
}

export interface LocalTaskChatStore extends TaskChatStore {
  getRawMediaList: () => Promise<LocalMediaRecord[]>;
}

export function createLocalStore(): LocalTaskChatStore {
  let seedingPromise: Promise<void> | null = null;

  async function runSeedOnce() {
    const existingStickers = readAllJson<Sticker>('stickers');
    const existingCats = readAllJson<Category>('categories');
    const existingProjects = readAllJson<Project>('projects');
    const alreadySeeded = (await AsyncStorage.getItem(SEEDED_KEY)) === '1';

    if (existingStickers.length === 0) {
      const now = new Date().toISOString();
      for (const s of BUILTIN_STICKERS) {
        writeJson('stickers', s.id, { ...s, created_at: now });
      }
    }

    if (!alreadySeeded && existingCats.length === 0 && existingProjects.length === 0) {
      const now = new Date().toISOString();
      const cat1: Category = {
        id: '00000000-0000-4000-8000-000000000001',
        name: 'Work & Projects',
        icon: '💼',
        color: '#10b981',
        sort_order: 0,
        created_at: now,
      };
      const cat2: Category = {
        id: '00000000-0000-4000-8000-000000000002',
        name: 'Personal',
        icon: '🏠',
        color: '#0ea5e9',
        sort_order: 1,
        created_at: now,
      };
      const inbox: Project = {
        id: '00000000-0000-4000-8000-000000000003',
        category_id: '00000000-0000-4000-8000-000000000001',
        name: 'Quick Inbox',
        description: 'Drop quick voice & text tasks here from anywhere',
        icon: '📥',
        color: '#10b981',
        is_pinned: true,
        is_archived: false,
        sort_order: 0,
        created_at: now,
        updated_at: now,
      };
      writeJson('categories', cat1.id, cat1);
      writeJson('categories', cat2.id, cat2);
      writeJson('projects', inbox.id, inbox);
      await AsyncStorage.setItem(SEEDED_KEY, '1');
    } else if (existingProjects.length > 0 && !alreadySeeded) {
      await AsyncStorage.setItem(SEEDED_KEY, '1');
    }
  }

  async function ensureSeeded() {
    if (!seedingPromise) {
      seedingPromise = runSeedOnce().finally(() => {
        seedingPromise = null;
      });
    }
    return seedingPromise;
  }

  function resolveMediaUri(storageKey?: string | null): string | null {
    if (!storageKey) return null;
    const db = getDb();
    const row = db.getFirstSync<{ file_uri: string }>(
      'SELECT file_uri FROM media_index WHERE storage_key = ?;',
      [storageKey]
    );
    return row?.file_uri || null;
  }

  async function saveMediaFile(
    storageKey: string,
    srcUri: string,
    mime: string,
    ext: string
  ): Promise<{ fileUri: string; sizeBytes: number }> {
    const dir = await ensureMediaDir();
    const safeName = storageKey.replace(/[^a-zA-Z0-9._-]/g, '_');
    const dest = `${dir}${safeName}${ext}`;
    await FileSystem.copyAsync({ from: srcUri, to: dest });
    const info = await FileSystem.getInfoAsync(dest).catch(() => null);
    const sizeBytes = info && 'size' in info && typeof info.size === 'number' ? info.size : 0;
    const db = getDb();
    db.runSync(
      'INSERT OR REPLACE INTO media_index (storage_key, file_uri, mime, size_bytes) VALUES (?, ?, ?, ?);',
      [storageKey, dest, mime, sizeBytes]
    );
    return { fileUri: dest, sizeBytes };
  }

  async function removeMediaFile(storageKey?: string | null): Promise<void> {
    if (!storageKey) return;
    const db = getDb();
    const row = db.getFirstSync<{ file_uri: string }>(
      'SELECT file_uri FROM media_index WHERE storage_key = ?;',
      [storageKey]
    );
    if (row?.file_uri) {
      await FileSystem.deleteAsync(row.file_uri, { idempotent: true }).catch(() => {});
    }
    db.runSync('DELETE FROM media_index WHERE storage_key = ?;', [storageKey]);
  }

  function getAllRawSync() {
    return {
      categories: readAllJson<Category>('categories'),
      projects: readAllJson<Project>('projects'),
      messages: readAllJson<Message>('messages'),
      stickers: readAllJson<Sticker>('stickers'),
    };
  }

  function hydrateMessages(
    rawMessages: Message[],
    rawStickers: Sticker[],
    rawProjects: Project[] = []
  ): Message[] {
    const stickerMap = new Map(rawStickers.map((s) => [s.id, s]));
    const msgMap = new Map(rawMessages.map((m) => [m.id, m]));
    const projMap = new Map(rawProjects.map((p) => [p.id, p]));

    return rawMessages.map((m) => {
      const audioUrl = m.audio_storage_key ? resolveMediaUri(m.audio_storage_key) : null;
      const attachUrl = m.attachment_storage_key ? resolveMediaUri(m.attachment_storage_key) : null;
      const reactionIds = Array.isArray(m.reaction_ids) ? m.reaction_ids : [];
      const reactions = reactionIds
        .map((sid) => stickerMap.get(sid))
        .filter((st): st is Sticker => Boolean(st))
        .map((st) => ({
          id: st.id,
          emoji: st.emoji,
          label: st.label,
          color: st.color,
          is_builtin: Boolean(st.is_builtin),
        }));
      const replyTarget = m.reply_to_id ? msgMap.get(m.reply_to_id) : null;
      const proj = projMap.get(m.project_id);

      return {
        ...m,
        is_pinned: Boolean(m.is_pinned),
        is_starred: Boolean(m.is_starred),
        audio_url: audioUrl,
        attachment_url: attachUrl,
        waveform: safeJsonArray<number>(m.waveform_json),
        checklist: safeJsonArray(m.checklist_json),
        reactions,
        project_name: proj?.name || m.project_name || '',
        project_icon: proj?.icon || m.project_icon || '📁',
        project_color: proj?.color || m.project_color || '#10b981',
        reply_to: replyTarget
          ? {
              id: replyTarget.id,
              project_id: replyTarget.project_id,
              type: replyTarget.type,
              content: replyTarget.content,
              duration_ms: replyTarget.duration_ms || 0,
              status: replyTarget.status,
              attachment_name: replyTarget.attachment_name || null,
            }
          : null,
      };
    });
  }

  return {
    mode: 'local',

    async getWorkspaceSnapshot() {
      await ensureSeeded();
      const { categories, projects, messages, stickers } = getAllRawSync();
      const sortedCats = [...categories].sort(
        (a, b) =>
          (a.sort_order || 0) - (b.sort_order || 0) ||
          String(a.created_at).localeCompare(String(b.created_at))
      );
      const enrichedProjects = computeProjectStats(projects, messages);
      const sortedStickers = [...(stickers.length > 0 ? stickers : BUILTIN_STICKERS)].sort(
        (a, b) => Number(b.is_builtin) - Number(a.is_builtin)
      );
      const allMessages = hydrateMessages(messages, sortedStickers, projects);
      return {
        categories: sortedCats,
        projects: enrichedProjects,
        stickers: sortedStickers,
        allMessages,
      };
    },

    async getCategories() {
      await ensureSeeded();
      const { categories } = getAllRawSync();
      return categories.sort(
        (a, b) =>
          (a.sort_order || 0) - (b.sort_order || 0) ||
          String(a.created_at).localeCompare(String(b.created_at))
      );
    },

    async createCategory({ name, icon = '📂', color = '#10b981' }) {
      const cats = await this.getCategories();
      const cat: Category = {
        id: uuid(),
        name: String(name || '').trim(),
        icon: icon || '📂',
        color: color || '#10b981',
        sort_order: cats.length,
        created_at: new Date().toISOString(),
      };
      writeJson('categories', cat.id, cat);
      return cat;
    },

    async updateCategory(id, patch) {
      const existing = readOneJson<Category>('categories', id);
      if (!existing) throw new Error('Category not found');
      const next: Category = { ...existing, ...pickCategoryPatch(patch), id };
      writeJson('categories', id, next);
      return next;
    },

    async deleteCategory(id) {
      const { projects } = getAllRawSync();
      for (const p of projects) {
        if (p.category_id === id) {
          writeJson('projects', p.id, { ...p, category_id: null });
        }
      }
      deleteRow('categories', id);
    },

    async getProjects(includeArchived = false) {
      await ensureSeeded();
      const { projects, messages } = getAllRawSync();
      const enriched = computeProjectStats(projects, messages);
      return includeArchived ? enriched : enriched.filter((p) => !p.is_archived);
    },

    async createProject({
      name,
      description = '',
      category_id = null,
      icon = '📁',
      color = '#10b981',
      is_pinned = false,
    }) {
      const now = new Date().toISOString();
      const proj: Project = {
        id: uuid(),
        category_id: category_id || null,
        name: String(name || '').trim(),
        description: String(description || '').trim(),
        icon: icon || '📁',
        color: color || '#10b981',
        is_pinned: Boolean(is_pinned),
        is_archived: false,
        sort_order: 10,
        created_at: now,
        updated_at: now,
        total_tasks: 0,
        done_count: 0,
        pending_count: 0,
        due_count: 0,
        voice_count: 0,
        last_message: null,
      };
      writeJson('projects', proj.id, proj);
      return proj;
    },

    async updateProject(id, patch) {
      const existing = readOneJson<Project>('projects', id);
      if (!existing) throw new Error('Project not found');
      const next: Project = {
        ...existing,
        ...pickProjectPatch(patch),
        id,
        updated_at: new Date().toISOString(),
      };
      writeJson('projects', id, next);
      const all = await this.getProjects(true);
      return all.find((p) => p.id === id) || next;
    },

    async deleteProject(id) {
      const { messages } = getAllRawSync();
      for (const m of messages) {
        if (m.project_id === id) {
          await removeMediaFile(m.audio_storage_key);
          await removeMediaFile(m.attachment_storage_key);
          deleteRow('messages', m.id);
        }
      }
      deleteRow('projects', id);
    },

    async clearProjectMessages(projectId, opts = {}) {
      const { messages } = getAllRawSync();
      const targets = messages.filter(
        (m) => m.project_id === projectId && (!opts.onlyDone || m.status === 'done')
      );
      for (const m of targets) {
        await removeMediaFile(m.audio_storage_key);
        await removeMediaFile(m.attachment_storage_key);
        deleteRow('messages', m.id);
      }
    },

    async getProjectMessages(projectId, filters = {}) {
      await ensureSeeded();
      const { projects, messages, stickers } = getAllRawSync();
      const hydrated = hydrateMessages(
        messages.filter((m) => m.project_id === projectId),
        stickers,
        projects
      );
      return filterProjectMessages(hydrated, filters);
    },

    async getSmartMessages(view, q = '') {
      await ensureSeeded();
      const { projects, messages, stickers } = getAllRawSync();
      const hydrated = hydrateMessages(messages, stickers, projects);
      return computeSmartViewMessages(view, projects, hydrated, q);
    },

    async getAllMessages() {
      await ensureSeeded();
      const { projects, messages, stickers } = getAllRawSync();
      return hydrateMessages(messages, stickers, projects);
    },

    async createMessage(projectId, payload: CreateMessagePayload) {
      await ensureSeeded();
      const now = new Date().toISOString();
      const msgId =
        typeof payload.id === 'string' && UUID_RE.test(payload.id) ? payload.id : uuid();

      let audioKey: string | null = null;
      let audioMime: string | null = null;
      if (payload.audioUri) {
        const check = validateAttachmentFile({ name: 'voice', size: payload.audioSize });
        if (!check.ok) throw new Error(check.error);
        const rawExt = sanitizeSafeExt(null, payload.audioMime, '.m4a');
        audioMime = sanitizeUploadContentType(payload.audioMime || 'audio/mp4', rawExt);
        const safeExt = audioMime === 'application/octet-stream' ? '.bin' : rawExt;
        audioKey = `audio/${uuid()}`;
        await saveMediaFile(audioKey, payload.audioUri, audioMime, safeExt);
      }

      let attachKey: string | null = null;
      let attachName: string | null = null;
      let attachMime: string | null = null;
      if (payload.attachmentUri) {
        const check = validateAttachmentFile({
          name: payload.attachmentName || 'attachment',
          size: payload.attachmentSize,
        });
        if (!check.ok) throw new Error(check.error);
        attachName = payload.attachmentName || 'attachment';
        const rawExt = sanitizeSafeExt(attachName, payload.attachmentMime, '.bin');
        attachMime = sanitizeUploadContentType(payload.attachmentMime, rawExt);
        const safeExt = attachMime === 'application/octet-stream' ? '.bin' : rawExt;
        attachKey = `files/${uuid()}`;
        await saveMediaFile(attachKey, payload.attachmentUri, attachMime, safeExt);
      }

      const type: Message['type'] = payload.audioUri
        ? 'voice'
        : payload.attachmentUri
          ? 'file'
          : 'text';
      const status: TaskStatus = VALID_STATUSES.has(payload.status || '')
        ? (payload.status as TaskStatus)
        : 'pending';
      const waveformArr = Array.isArray(payload.waveform) ? payload.waveform : [];
      const checklistArr = Array.isArray(payload.checklist) ? payload.checklist : [];

      const msg: Message = {
        id: msgId,
        project_id: projectId,
        type,
        content: String(payload.content || '').trim(),
        audio_storage_key: audioKey,
        audio_mime: audioMime,
        duration_ms: Math.max(0, Number(payload.duration_ms || 0) || 0),
        waveform_json: JSON.stringify(waveformArr),
        attachment_storage_key: attachKey,
        attachment_name: attachName,
        attachment_mime: attachMime,
        status,
        due_at: payload.due_at || null,
        remind_at: payload.remind_at || null,
        reminded_at: null,
        is_pinned: false,
        is_starred: false,
        reply_to_id: payload.reply_to_id || null,
        checklist_json: JSON.stringify(checklistArr),
        reaction_ids: [],
        edited_at: null,
        created_at: now,
        updated_at: now,
      };

      writeJson('messages', msgId, msg);
      const proj = readOneJson<Project>('projects', projectId);
      if (proj) {
        writeJson('projects', projectId, { ...proj, updated_at: now });
      }

      const { projects, messages, stickers } = getAllRawSync();
      const hydrated = hydrateMessages([msg], stickers, projects);
      return {
        ...hydrated[0],
        reply_to: hydrated[0].reply_to || payload.reply_to_preview || null,
      };
    },

    async updateMessage(id, patch) {
      const existing = readOneJson<Message>('messages', id);
      if (!existing) throw new Error('Message not found');
      const now = new Date().toISOString();
      const safePatch = pickMessagePatch(patch);
      let editedAt = existing.edited_at || null;
      if (safePatch.content !== undefined && safePatch.content !== existing.content) {
        editedAt = now;
      }
      const next: Message = {
        ...existing,
        ...safePatch,
        id,
        edited_at: editedAt,
        updated_at: now,
      };
      writeJson('messages', id, next);
      const { projects, stickers } = getAllRawSync();
      return hydrateMessages([next], stickers, projects)[0];
    },

    async toggleReaction(id, stickerId) {
      const existing = readOneJson<Message>('messages', id);
      if (!existing) throw new Error('Message not found');
      const cur = Array.isArray(existing.reaction_ids) ? existing.reaction_ids : [];
      const has = cur.includes(stickerId);
      const nextIds = has ? cur.filter((x) => x !== stickerId) : [...cur, stickerId];
      writeJson('messages', id, {
        ...existing,
        reaction_ids: nextIds,
        updated_at: new Date().toISOString(),
      });
      return { id, stickerId, active: !has };
    },

    async moveMessage(id, targetProjectId) {
      const existing = readOneJson<Message>('messages', id);
      if (!existing) throw new Error('Message not found');
      const now = new Date().toISOString();
      writeJson('messages', id, { ...existing, project_id: targetProjectId, updated_at: now });
      const srcProj = readOneJson<Project>('projects', existing.project_id);
      const dstProj = readOneJson<Project>('projects', targetProjectId);
      if (srcProj) writeJson('projects', srcProj.id, { ...srcProj, updated_at: now });
      if (dstProj) writeJson('projects', dstProj.id, { ...dstProj, updated_at: now });
    },

    async deleteMessage(id) {
      const existing = readOneJson<Message>('messages', id);
      if (!existing) return;
      await removeMediaFile(existing.audio_storage_key);
      await removeMediaFile(existing.attachment_storage_key);
      deleteRow('messages', id);
    },

    async deleteMessagesBulk(ids = []) {
      for (const id of ids) {
        await this.deleteMessage(id);
      }
    },

    async updateMessagesStatusBulk(ids = [], status: TaskStatus = 'done') {
      if (!VALID_STATUSES.has(status)) return [];
      const out: Message[] = [];
      for (const id of ids) {
        try {
          out.push(await this.updateMessage(id, { status }));
        } catch {
          // ignore missing
        }
      }
      return out;
    },

    async getStickers() {
      await ensureSeeded();
      return readAllJson<Sticker>('stickers').sort(
        (a, b) => Number(b.is_builtin) - Number(a.is_builtin)
      );
    },

    async createSticker({ emoji, label, color = '#64748b' }) {
      const slug = String(label || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 24);
      const st: Sticker = {
        id: `custom-${slug || 'tag'}-${Math.random().toString(36).slice(2, 7)}`,
        emoji: String(emoji || '🏷️').trim(),
        label: String(label || '').trim(),
        color: color || '#64748b',
        is_builtin: false,
        created_at: new Date().toISOString(),
      };
      writeJson('stickers', st.id, st);
      return st;
    },

    async deleteSticker(id) {
      const { messages } = getAllRawSync();
      for (const m of messages) {
        if (Array.isArray(m.reaction_ids) && m.reaction_ids.includes(id)) {
          writeJson('messages', m.id, {
            ...m,
            reaction_ids: m.reaction_ids.filter((x) => x !== id),
          });
        }
      }
      deleteRow('stickers', id);
    },

    async getAuthRecord() {
      return readOneJson<AppAuthRecord>('app_auth', 'default');
    },

    async setAuthRecord({ username = 'owner', password_hash, hint = '', enc_salt = '' }) {
      const existing = await this.getAuthRecord();
      const now = new Date().toISOString();
      const rec: AppAuthRecord = {
        id: 'default',
        username: String(username || 'owner').trim() || 'owner',
        password_hash,
        enc_salt: enc_salt || existing?.enc_salt || '',
        hint: String(hint || '').trim(),
        created_at: existing?.created_at || now,
        updated_at: now,
      };
      writeJson('app_auth', 'default', rec);
      return rec;
    },

    async clearAuthRecord() {
      deleteRow('app_auth', 'default');
    },

    async getAppPrefs(): Promise<WallpaperPrefs | null> {
      const row = readOneJson<any>('app_auth', APP_PREFS_ID);
      const parsed = parseAppPrefsRow(row);
      if (!parsed) return null;
      if (parsed.kind === 'custom' && parsed.storageKey) {
        const uri = resolveMediaUri(parsed.storageKey);
        return { ...parsed, customUrl: uri };
      }
      return parsed;
    },

    async saveAppPrefs(prefs: WallpaperPrefs): Promise<WallpaperPrefs | null> {
      const prevRow = readOneJson<any>('app_auth', APP_PREFS_ID);
      const prevPrefs = parseAppPrefsRow(prevRow);
      const row = serializeAppPrefsRow(prefs);
      const nextPrefs = parseAppPrefsRow(row);
      writeJson('app_auth', APP_PREFS_ID, row);

      if (
        prevPrefs?.storageKey &&
        prevPrefs.storageKey.startsWith('wallpapers/') &&
        prevPrefs.storageKey !== nextPrefs?.storageKey
      ) {
        await removeMediaFile(prevPrefs.storageKey);
      }

      const customUrl =
        nextPrefs?.kind === 'custom' && nextPrefs?.storageKey
          ? resolveMediaUri(nextPrefs.storageKey)
          : null;
      return nextPrefs ? { ...nextPrefs, customUrl } : null;
    },

    async uploadWallpaperFile(file) {
      const check = validateAttachmentFile({ name: file?.name, size: file?.size });
      if (!check.ok) throw new Error(check.error);
      const rawExt = sanitizeSafeExt(file?.name, file?.mime, '.jpg');
      const effectiveType = file?.mime || RASTER_EXT_MIME[rawExt] || 'image/jpeg';
      const mime = sanitizeUploadContentType(effectiveType, rawExt);
      if (!mime.startsWith('image/') || mime.includes('svg')) {
        throw new Error('Wallpaper must be a raster image (PNG, JPG, WebP)');
      }
      const key = `wallpapers/${uuid()}`;
      const saved = await saveMediaFile(key, file.uri, mime, rawExt);
      return { storageKey: key, url: saved.fileUri };
    },

    async getRawMediaList() {
      const db = getDb();
      return db.getAllSync<LocalMediaRecord>(
        'SELECT storage_key, file_uri, mime, size_bytes FROM media_index;'
      );
    },

    async getStorageReport() {
      await ensureSeeded();
      const { categories, projects, messages, stickers } = getAllRawSync();
      const hydrated = hydrateMessages(messages, stickers, projects);
      const mediaRows = await this.getRawMediaList();
      const sizeByKey = new Map<string, number>();
      for (const r of mediaRows) {
        sizeByKey.set(r.storage_key, Number(r.size_bytes) || 0);
      }
      return buildStorageReport(categories, projects, hydrated, sizeByKey);
    },

    async getRawExportData() {
      await ensureSeeded();
      const { categories, projects, messages, stickers } = getAllRawSync();
      const authRec = await this.getAuthRecord();
      const prefsRow = readOneJson<any>('app_auth', APP_PREFS_ID);
      const authRows = [];
      if (authRec) authRows.push(authRec);
      if (prefsRow) authRows.push(prefsRow);
      const mediaRows = await this.getRawMediaList();
      const blobs: Array<{ id: string; mime: string; dataUrl: string }> = [];
      for (const rec of mediaRows) {
        if (!rec?.file_uri || !rec.storage_key) continue;
        if (rec.size_bytes > MAX_ATTACHMENT_BYTES) continue;
        try {
          const b64 = await FileSystem.readAsStringAsync(rec.file_uri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          if (!b64) continue;
          const mime = rec.mime || 'application/octet-stream';
          blobs.push({
            id: rec.storage_key,
            mime,
            dataUrl: `data:${mime};base64,${b64}`,
          });
        } catch {
          // skip missing or unreadable local media file
        }
      }
      return {
        exportedAt: new Date().toISOString(),
        version: 3,
        mode: 'local',
        app_auth: authRows,
        categories,
        projects,
        messages,
        stickers,
        blobs,
      };
    },

    async importRawBackup(data) {
      if (!data || !Array.isArray(data.projects) || !Array.isArray(data.messages)) {
        throw new Error('Invalid TaskChat backup JSON file');
      }
      const safePrefsRows = (data.app_auth || [])
        .filter((a: any) => a && a.id === APP_PREFS_ID)
        .map((a: any) => {
          const parsed = parseAppPrefsRow(a);
          return parsed ? serializeAppPrefsRow(parsed) : null;
        })
        .filter(Boolean);

      for (const a of safePrefsRows) writeJson('app_auth', a.id, a);
      for (const c of data.categories || []) if (c?.id) writeJson('categories', c.id, c);
      for (const p of data.projects || []) if (p?.id) writeJson('projects', p.id, p);
      for (const m of data.messages || []) if (m?.id) writeJson('messages', m.id, m);
      for (const s of data.stickers || []) if (s?.id) writeJson('stickers', s.id, s);

      if (Array.isArray(data.blobs)) {
        const dir = await ensureMediaDir();
        const db = getDb();
        for (const b of data.blobs) {
          if (!b?.id || !b?.dataUrl || typeof b.dataUrl !== 'string') continue;
          const comma = b.dataUrl.indexOf(',');
          if (comma === -1) continue;
          const b64 = b.dataUrl.slice(comma + 1);
          const approxBytes = Math.floor((b64.length * 3) / 4);
          if (approxBytes > MAX_ATTACHMENT_BYTES) continue;
          const safeMime = sanitizeUploadContentType(b.mime, '');
          const ext = sanitizeSafeExt(b.id, safeMime, '.bin');
          const safeName = String(b.id).replace(/[^a-zA-Z0-9._-]/g, '_');
          const dest = `${dir}${safeName}${ext}`;
          await FileSystem.writeAsStringAsync(dest, b64, {
            encoding: FileSystem.EncodingType.Base64,
          });
          db.runSync(
            'INSERT OR REPLACE INTO media_index (storage_key, file_uri, mime, size_bytes) VALUES (?, ?, ?, ?);',
            [b.id, dest, safeMime, approxBytes]
          );
        }
      }
      await AsyncStorage.setItem(SEEDED_KEY, '1');
    },

    async clearAllLocalData() {
      const db = getDb();
      const mediaRows = db.getAllSync<{ file_uri: string }>('SELECT file_uri FROM media_index;');
      for (const r of mediaRows) {
        await FileSystem.deleteAsync(r.file_uri, { idempotent: true }).catch(() => {});
      }
      db.execSync(`
        DELETE FROM app_auth;
        DELETE FROM categories;
        DELETE FROM projects;
        DELETE FROM messages;
        DELETE FROM stickers;
        DELETE FROM media_index;
      `);
      await AsyncStorage.removeItem(SEEDED_KEY);
    },
  };
}
