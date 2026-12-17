import {
  BUILTIN_STICKERS,
  MAX_ATTACHMENT_BYTES,
  VALID_STATUSES,
  buildStorageReport,
  computeProjectStats,
  computeSmartViewMessages,
  filterProjectMessages,
  safeJsonArray,
  sanitizeSafeExt,
  sanitizeUploadContentType,
  validateAttachmentFile,
} from './helpers.js';
import {
  decryptBlobRecord,
  decryptJsonValue,
  encryptBlobRecord,
  encryptJsonValue,
} from './passwordCrypto.js';
import {
  APP_PREFS_ID,
  parseAppPrefsRow,
  serializeAppPrefsRow,
} from './wallpapers.js';

const DB_NAME = 'taskchat_local_v1';
const DB_VERSION = 2;
const SEEDED_KEY = 'taskchat_local_seeded_v1';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_DATA_URL_RE =
  /^data:([a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+)?(;charset=[^;,]+)?;base64,/i;
const RASTER_EXT_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

function pickCategoryPatch(patch) {
  const out = {};
  if (!patch || typeof patch !== 'object') return out;
  if (patch.name !== undefined) out.name = String(patch.name).trim();
  if (patch.icon !== undefined) out.icon = patch.icon;
  if (patch.color !== undefined) out.color = patch.color;
  if (patch.sort_order !== undefined) out.sort_order = Number(patch.sort_order) || 0;
  return out;
}

function pickProjectPatch(patch) {
  const out = {};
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

function pickMessagePatch(patch) {
  const out = {};
  if (!patch || typeof patch !== 'object') return out;
  if (patch.content !== undefined) out.content = String(patch.content).trim();
  if (patch.status !== undefined && VALID_STATUSES.has(patch.status)) {
    out.status = patch.status;
  }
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

function uuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function openIdb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('app_auth')) {
        db.createObjectStore('app_auth', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('categories')) {
        db.createObjectStore('categories', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('projects')) {
        db.createObjectStore('projects', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('messages')) {
        db.createObjectStore('messages', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('stickers')) {
        db.createObjectStore('stickers', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('blobs')) {
        db.createObjectStore('blobs', { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txPromise(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl) {
  if (typeof dataUrl !== 'string' || !SAFE_DATA_URL_RE.test(dataUrl)) {
    throw new Error('Invalid backup media data URL');
  }
  const res = await fetch(dataUrl);
  return res.blob();
}

export function createLocalStore() {
  const objectUrls = new Map();
  let seedingPromise = null;
  let encryptionKey = null;

  function clearCachedObjectUrls() {
    for (const url of objectUrls.values()) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    objectUrls.clear();
  }

  async function sealJson(obj) {
    return encryptionKey ? encryptJsonValue(encryptionKey, obj) : obj;
  }

  async function unsealJson(rec) {
    if (!rec) return null;
    return rec.__enc ? decryptJsonValue(encryptionKey, rec) : rec;
  }

  async function sealBlob(rec) {
    return encryptionKey ? encryptBlobRecord(encryptionKey, rec) : rec;
  }

  async function unsealBlob(rec) {
    if (!rec) return null;
    return rec.__enc ? decryptBlobRecord(encryptionKey, rec) : rec;
  }

  async function withStore(storeNames, mode, fn) {
    const db = await openIdb();
    const tx = db.transaction(storeNames, mode);
    const result = await fn(tx);
    await txPromise(tx);
    db.close();
    return result;
  }

  async function runSeedOnce() {
    const [existingCats, existingStickers, existingProjects] = await withStore(
      ['categories', 'stickers', 'projects'],
      'readonly',
      (tx) =>
        Promise.all([
          reqPromise(tx.objectStore('categories').getAll()),
          reqPromise(tx.objectStore('stickers').getAll()),
          reqPromise(tx.objectStore('projects').getAll()),
        ])
    );

    const alreadySeeded = localStorage.getItem(SEEDED_KEY) === '1';

    if (existingStickers.length === 0) {
      const now = new Date().toISOString();
      await withStore(['stickers'], 'readwrite', (tx) => {
        const store = tx.objectStore('stickers');
        for (const s of BUILTIN_STICKERS) {
          store.put({ ...s, created_at: now });
        }
      });
    }

    if (!alreadySeeded && existingCats.length === 0 && existingProjects.length === 0) {
      const now = new Date().toISOString();
      const cat1 = await sealJson({
        id: 'cat-work-default',
        name: 'Work & Projects',
        icon: '💼',
        color: '#10b981',
        sort_order: 0,
        created_at: now,
      });
      const cat2 = await sealJson({
        id: 'cat-personal-default',
        name: 'Personal',
        icon: '🏠',
        color: '#0ea5e9',
        sort_order: 1,
        created_at: now,
      });
      const inbox = await sealJson({
        id: 'proj-quick-inbox-default',
        category_id: 'cat-work-default',
        name: 'Quick Inbox',
        description: 'Drop quick voice & text tasks here from anywhere',
        icon: '📥',
        color: '#10b981',
        is_pinned: true,
        is_archived: false,
        sort_order: 0,
        created_at: now,
        updated_at: now,
      });

      await withStore(['categories', 'projects'], 'readwrite', (tx) => {
        tx.objectStore('categories').put(cat1);
        tx.objectStore('categories').put(cat2);
        tx.objectStore('projects').put(inbox);
      });
      localStorage.setItem(SEEDED_KEY, '1');
    } else if (existingProjects.length > 0) {
      localStorage.setItem(SEEDED_KEY, '1');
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

  async function resolveBlobUrl(blobKey) {
    if (!blobKey) return null;
    if (objectUrls.has(blobKey)) return objectUrls.get(blobKey);
    const rawRec = await withStore(['blobs'], 'readonly', (tx) =>
      reqPromise(tx.objectStore('blobs').get(blobKey))
    );
    const rec = await unsealBlob(rawRec);
    if (!rec?.blob) return null;
    const url = URL.createObjectURL(rec.blob);
    objectUrls.set(blobKey, url);
    return url;
  }

  async function hydrateMessages(rawMessages, rawStickers, rawProjects = []) {
    const stickerMap = new Map(rawStickers.map((s) => [s.id, s]));
    const msgMap = new Map(rawMessages.map((m) => [m.id, m]));
    const projMap = new Map(rawProjects.map((p) => [p.id, p]));

    const hydrated = [];
    for (const m of rawMessages) {
      const audioUrl = m.audio_storage_key ? await resolveBlobUrl(m.audio_storage_key) : null;
      const attachUrl = m.attachment_storage_key
        ? await resolveBlobUrl(m.attachment_storage_key)
        : null;

      const reactionIds = Array.isArray(m.reaction_ids) ? m.reaction_ids : [];
      const reactions = reactionIds
        .map((sid) => stickerMap.get(sid))
        .filter(Boolean)
        .map((st) => ({
          id: st.id,
          emoji: st.emoji,
          label: st.label,
          color: st.color,
          is_builtin: Boolean(st.is_builtin),
        }));

      const replyTarget = m.reply_to_id ? msgMap.get(m.reply_to_id) : null;
      const proj = projMap.get(m.project_id);

      hydrated.push({
        ...m,
        audio_url: audioUrl,
        attachment_url: attachUrl,
        waveform: safeJsonArray(m.waveform_json),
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
      });
    }
    return hydrated;
  }

  async function getAllRaw() {
    await ensureSeeded();
    const raw = await withStore(['categories', 'projects', 'messages', 'stickers'], 'readonly', async (tx) => {
      const [categories, projects, messages, stickers] = await Promise.all([
        reqPromise(tx.objectStore('categories').getAll()),
        reqPromise(tx.objectStore('projects').getAll()),
        reqPromise(tx.objectStore('messages').getAll()),
        reqPromise(tx.objectStore('stickers').getAll()),
      ]);
      return { categories, projects, messages, stickers };
    });

    const [categories, projects, messages] = await Promise.all([
      Promise.all(raw.categories.map(unsealJson)),
      Promise.all(raw.projects.map(unsealJson)),
      Promise.all(raw.messages.map(unsealJson)),
    ]);

    return { categories, projects, messages, stickers: raw.stickers };
  }

  return {
    mode: 'local',

    setEncryptionKey(key) {
      encryptionKey = key || null;
      if (!key) clearCachedObjectUrls();
    },

    hasEncryptionKey() {
      return Boolean(encryptionKey);
    },

    async rekeyAllLocalRecords(nextKey) {
      const raw = await withStore(
        ['categories', 'projects', 'messages', 'blobs'],
        'readonly',
        async (tx) => {
          const [categories, projects, messages, blobs] = await Promise.all([
            reqPromise(tx.objectStore('categories').getAll()),
            reqPromise(tx.objectStore('projects').getAll()),
            reqPromise(tx.objectStore('messages').getAll()),
            reqPromise(tx.objectStore('blobs').getAll()),
          ]);
          return { categories, projects, messages, blobs };
        }
      );

      // Decrypt with current encryptionKey (before switching)
      const [decCats, decProjs, decMsgs, decBlobs] = await Promise.all([
        Promise.all(raw.categories.map(unsealJson)),
        Promise.all(raw.projects.map(unsealJson)),
        Promise.all(raw.messages.map(unsealJson)),
        Promise.all(raw.blobs.map(unsealBlob)),
      ]);

      // Re-encrypt with nextKey (or leave plaintext if nextKey === null)
      const [outCats, outProjs, outMsgs, outBlobs] = await Promise.all([
        Promise.all(decCats.map((c) => (nextKey ? encryptJsonValue(nextKey, c) : c))),
        Promise.all(decProjs.map((p) => (nextKey ? encryptJsonValue(nextKey, p) : p))),
        Promise.all(decMsgs.map((m) => (nextKey ? encryptJsonValue(nextKey, m) : m))),
        Promise.all(decBlobs.map((b) => (nextKey ? encryptBlobRecord(nextKey, b) : b))),
      ]);

      await withStore(
        ['categories', 'projects', 'messages', 'blobs'],
        'readwrite',
        (tx) => {
          const catStore = tx.objectStore('categories');
          const projStore = tx.objectStore('projects');
          const msgStore = tx.objectStore('messages');
          const blobStore = tx.objectStore('blobs');
          for (const c of outCats) catStore.put(c);
          for (const p of outProjs) projStore.put(p);
          for (const m of outMsgs) msgStore.put(m);
          for (const b of outBlobs) blobStore.put(b);
        }
      );

      encryptionKey = nextKey || null;
      clearCachedObjectUrls();
    },

    async getCategories() {
      const { categories } = await getAllRaw();
      return categories.sort(
        (a, b) =>
          (a.sort_order || 0) - (b.sort_order || 0) ||
          String(a.created_at).localeCompare(String(b.created_at))
      );
    },

    async createCategory({ name, icon = '📂', color = '#10b981' }) {
      const cats = await this.getCategories();
      const cat = {
        id: uuid(),
        name: String(name || '').trim(),
        icon: icon || '📂',
        color: color || '#10b981',
        sort_order: cats.length,
        created_at: new Date().toISOString(),
      };
      const sealed = await sealJson(cat);
      await withStore(['categories'], 'readwrite', (tx) => tx.objectStore('categories').put(sealed));
      return cat;
    },

    async updateCategory(id, patch) {
      const raw = await withStore(['categories'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('categories').get(id))
      );
      const existing = await unsealJson(raw);
      if (!existing) throw new Error('Category not found');
      const safePatch = pickCategoryPatch(patch);
      const next = { ...existing, ...safePatch, id };
      const sealed = await sealJson(next);
      await withStore(['categories'], 'readwrite', (tx) => tx.objectStore('categories').put(sealed));
      return next;
    },

    async deleteCategory(id) {
      const { projects } = await getAllRaw();
      const affected = projects
        .filter((p) => p.category_id === id)
        .map((p) => ({ ...p, category_id: null }));
      const sealedAffected = await Promise.all(affected.map(sealJson));

      await withStore(['categories', 'projects'], 'readwrite', (tx) => {
        tx.objectStore('categories').delete(id);
        const projStore = tx.objectStore('projects');
        for (const p of sealedAffected) projStore.put(p);
      });
    },

    async getProjects(includeArchived = false) {
      const { projects, messages } = await getAllRaw();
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
      const proj = {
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
      };
      const sealed = await sealJson(proj);
      await withStore(['projects'], 'readwrite', (tx) => tx.objectStore('projects').put(sealed));
      const all = await this.getProjects(true);
      return all.find((p) => p.id === proj.id);
    },

    async updateProject(id, patch) {
      const raw = await withStore(['projects'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('projects').get(id))
      );
      const existing = await unsealJson(raw);
      if (!existing) throw new Error('Project not found');
      const safePatch = pickProjectPatch(patch);
      const next = {
        ...existing,
        ...safePatch,
        id,
        updated_at: new Date().toISOString(),
      };
      const sealed = await sealJson(next);
      await withStore(['projects'], 'readwrite', (tx) => tx.objectStore('projects').put(sealed));
      const all = await this.getProjects(true);
      return all.find((p) => p.id === id);
    },

    async deleteProject(id) {
      const { messages } = await getAllRaw();
      const toDeleteMsgs = messages.filter((m) => m.project_id === id);
      await withStore(['projects', 'messages', 'blobs'], 'readwrite', (tx) => {
        tx.objectStore('projects').delete(id);
        const msgStore = tx.objectStore('messages');
        const blobStore = tx.objectStore('blobs');
        for (const m of toDeleteMsgs) {
          msgStore.delete(m.id);
          if (m.audio_storage_key) {
            blobStore.delete(m.audio_storage_key);
            if (objectUrls.has(m.audio_storage_key)) {
              URL.revokeObjectURL(objectUrls.get(m.audio_storage_key));
              objectUrls.delete(m.audio_storage_key);
            }
          }
          if (m.attachment_storage_key) {
            blobStore.delete(m.attachment_storage_key);
            if (objectUrls.has(m.attachment_storage_key)) {
              URL.revokeObjectURL(objectUrls.get(m.attachment_storage_key));
              objectUrls.delete(m.attachment_storage_key);
            }
          }
        }
      });
    },

    async getProjectMessages(projectId, filters = {}) {
      const { projects, messages, stickers } = await getAllRaw();
      const projMessages = messages.filter((m) => m.project_id === projectId);
      const hydrated = await hydrateMessages(projMessages, stickers, projects);
      return filterProjectMessages(hydrated, filters);
    },

    async getSmartMessages(view, q = '') {
      const { projects, messages, stickers } = await getAllRaw();
      const hydrated = await hydrateMessages(messages, stickers, projects);
      return computeSmartViewMessages(view, projects, hydrated, q);
    },

    async getAllMessages() {
      const { projects, messages, stickers } = await getAllRaw();
      return hydrateMessages(messages, stickers, projects);
    },

    async createMessage(projectId, payload) {
      const now = new Date().toISOString();
      const msgId =
        typeof payload.id === 'string' && UUID_RE.test(payload.id) ? payload.id : uuid();
      let audioKey = null;
      let audioMime = null;
      let attachKey = null;
      let attachName = null;
      let attachMime = null;

      if (payload.audioBlob) {
        const audioCheck = validateAttachmentFile(payload.audioBlob);
        if (!audioCheck.ok) throw new Error(audioCheck.error);
        audioKey = `audio/${uuid()}`;
        const audioExt = sanitizeSafeExt(payload.audioBlob.name, payload.audioBlob.type, '.webm');
        audioMime = sanitizeUploadContentType(payload.audioBlob.type || 'audio/webm', audioExt);
        const safeAudioBlob =
          payload.audioBlob.type === audioMime
            ? payload.audioBlob
            : new Blob([payload.audioBlob], { type: audioMime });
        const sealedBlob = await sealBlob({ id: audioKey, blob: safeAudioBlob, mime: audioMime });
        await withStore(['blobs'], 'readwrite', (tx) => tx.objectStore('blobs').put(sealedBlob));
      }

      if (payload.attachmentFile) {
        const check = validateAttachmentFile(payload.attachmentFile);
        if (!check.ok) throw new Error(check.error);
        attachKey = `files/${uuid()}`;
        attachName = payload.attachmentFile.name || 'attachment';
        const dotIdx = attachName.lastIndexOf('.');
        const ext = dotIdx !== -1 ? attachName.slice(dotIdx) : '';
        attachMime = sanitizeUploadContentType(payload.attachmentFile.type, ext);
        const safeAttachBlob =
          payload.attachmentFile.type === attachMime
            ? payload.attachmentFile
            : new Blob([payload.attachmentFile], { type: attachMime });
        const sealedBlob = await sealBlob({
          id: attachKey,
          blob: safeAttachBlob,
          mime: attachMime,
        });
        await withStore(['blobs'], 'readwrite', (tx) => tx.objectStore('blobs').put(sealedBlob));
      }

      const type = payload.audioBlob ? 'voice' : payload.attachmentFile ? 'file' : 'text';
      const status = VALID_STATUSES.has(payload.status) ? payload.status : 'pending';
      const msg = {
        id: msgId,
        project_id: projectId,
        type,
        content: String(payload.content || '').trim(),
        audio_storage_key: audioKey,
        audio_mime: audioMime,
        duration_ms: Math.max(0, Number(payload.duration_ms || 0) || 0),
        waveform_json: JSON.stringify(Array.isArray(payload.waveform) ? payload.waveform : []),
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
        checklist_json: JSON.stringify(Array.isArray(payload.checklist) ? payload.checklist : []),
        reaction_ids: [],
        edited_at: null,
        created_at: now,
        updated_at: now,
      };

      const rawProj = await withStore(['projects'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('projects').get(projectId))
      );
      const proj = await unsealJson(rawProj);
      const sealedMsg = await sealJson(msg);
      const sealedProj = proj ? await sealJson({ ...proj, updated_at: now }) : null;

      await withStore(['messages', 'projects'], 'readwrite', (tx) => {
        tx.objectStore('messages').put(sealedMsg);
        if (sealedProj) tx.objectStore('projects').put(sealedProj);
      });

      const { projects, messages, stickers } = await getAllRaw();
      const hydrated = await hydrateMessages(
        messages.filter((m) => m.id === msgId),
        stickers,
        projects
      );
      return hydrated[0];
    },

    async updateMessage(id, patch) {
      const raw = await withStore(['messages'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('messages').get(id))
      );
      const existing = await unsealJson(raw);
      if (!existing) throw new Error('Message not found');
      const now = new Date().toISOString();
      const safePatch = pickMessagePatch(patch);

      let editedAt = existing.edited_at;
      if (safePatch.content !== undefined && safePatch.content !== existing.content) {
        editedAt = now;
      }

      const next = {
        ...existing,
        ...safePatch,
        id,
        edited_at: editedAt,
        updated_at: now,
      };

      const sealed = await sealJson(next);
      await withStore(['messages'], 'readwrite', (tx) => tx.objectStore('messages').put(sealed));
      const { projects, messages, stickers } = await getAllRaw();
      const hydrated = await hydrateMessages(
        messages.filter((m) => m.id === id),
        stickers,
        projects
      );
      return hydrated[0];
    },

    async toggleReaction(id, stickerId) {
      const raw = await withStore(['messages'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('messages').get(id))
      );
      const existing = await unsealJson(raw);
      if (!existing) throw new Error('Message not found');
      const cur = Array.isArray(existing.reaction_ids) ? existing.reaction_ids : [];
      const has = cur.includes(stickerId);
      const nextIds = has ? cur.filter((x) => x !== stickerId) : [...cur, stickerId];
      const sealed = await sealJson({
        ...existing,
        reaction_ids: nextIds,
        updated_at: new Date().toISOString(),
      });
      await withStore(['messages'], 'readwrite', (tx) => tx.objectStore('messages').put(sealed));
      const { projects, messages, stickers } = await getAllRaw();
      const hydrated = await hydrateMessages(
        messages.filter((m) => m.id === id),
        stickers,
        projects
      );
      return hydrated[0];
    },

    async moveMessage(id, targetProjectId) {
      const [rawMsg, rawSrcProj, rawDstProj] = await withStore(
        ['messages', 'projects'],
        'readonly',
        (tx) =>
          Promise.all([
            reqPromise(tx.objectStore('messages').get(id)),
            reqPromise(tx.objectStore('projects').get(targetProjectId)),
            null,
          ])
      );
      const existing = await unsealJson(rawMsg);
      if (!existing) throw new Error('Message not found');
      const rawOrigin = await withStore(['projects'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('projects').get(existing.project_id))
      );
      const [srcProj, dstProj] = await Promise.all([
        unsealJson(rawOrigin),
        unsealJson(rawSrcProj),
      ]);
      const now = new Date().toISOString();
      const sealedMsg = await sealJson({ ...existing, project_id: targetProjectId, updated_at: now });
      const sealedSrc = srcProj ? await sealJson({ ...srcProj, updated_at: now }) : null;
      const sealedDst = dstProj ? await sealJson({ ...dstProj, updated_at: now }) : null;

      await withStore(['messages', 'projects'], 'readwrite', (tx) => {
        tx.objectStore('messages').put(sealedMsg);
        const projStore = tx.objectStore('projects');
        if (sealedSrc) projStore.put(sealedSrc);
        if (sealedDst) projStore.put(sealedDst);
      });
    },

    async deleteMessage(id) {
      const raw = await withStore(['messages'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('messages').get(id))
      );
      const existing = await unsealJson(raw);
      if (!existing) return;
      await withStore(['messages', 'blobs'], 'readwrite', (tx) => {
        tx.objectStore('messages').delete(id);
        const blobStore = tx.objectStore('blobs');
        if (existing.audio_storage_key) blobStore.delete(existing.audio_storage_key);
        if (existing.attachment_storage_key) blobStore.delete(existing.attachment_storage_key);
      });
    },

    async getStickers() {
      const { stickers } = await getAllRaw();
      return stickers.sort((a, b) => Number(b.is_builtin) - Number(a.is_builtin));
    },

    async createSticker({ emoji, label, color = '#64748b' }) {
      const slug = String(label || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 24);
      const st = {
        id: `custom-${slug || 'tag'}-${Math.random().toString(36).slice(2, 7)}`,
        emoji: String(emoji || '🏷️').trim(),
        label: String(label || '').trim(),
        color: color || '#64748b',
        is_builtin: false,
        created_at: new Date().toISOString(),
      };
      await withStore(['stickers'], 'readwrite', (tx) => tx.objectStore('stickers').put(st));
      return st;
    },

    async deleteSticker(id) {
      const { messages } = await getAllRaw();
      const updated = messages
        .filter((m) => Array.isArray(m.reaction_ids) && m.reaction_ids.includes(id))
        .map((m) => ({ ...m, reaction_ids: m.reaction_ids.filter((x) => x !== id) }));
      const sealedUpdated = await Promise.all(updated.map(sealJson));

      await withStore(['stickers', 'messages'], 'readwrite', (tx) => {
        tx.objectStore('stickers').delete(id);
        const msgStore = tx.objectStore('messages');
        for (const m of sealedUpdated) msgStore.put(m);
      });
    },

    async getAuthRecord() {
      const rec = await withStore(['app_auth'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('app_auth').get('default'))
      );
      return rec || null;
    },

    async setAuthRecord({ username = 'owner', password_hash, hint = '', enc_salt = '' }) {
      const existing = await this.getAuthRecord();
      const now = new Date().toISOString();
      const rec = {
        id: 'default',
        username: String(username || 'owner').trim() || 'owner',
        password_hash,
        enc_salt: enc_salt || existing?.enc_salt || '',
        hint: String(hint || '').trim(),
        created_at: existing?.created_at || now,
        updated_at: now,
      };
      await withStore(['app_auth'], 'readwrite', (tx) => tx.objectStore('app_auth').put(rec));
      return rec;
    },

    async clearAuthRecord() {
      await withStore(['app_auth'], 'readwrite', (tx) => tx.objectStore('app_auth').delete('default'));
    },

    async getAppPrefs() {
      const row = await withStore(['app_auth'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('app_auth').get(APP_PREFS_ID))
      );
      const parsed = parseAppPrefsRow(row);
      if (!parsed) return null;
      if (parsed.kind === 'custom' && parsed.storageKey) {
        const url = await resolveBlobUrl(parsed.storageKey);
        return { ...parsed, customUrl: url };
      }
      return parsed;
    },

    async saveAppPrefs(prefs) {
      const prevRow = await withStore(['app_auth'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('app_auth').get(APP_PREFS_ID))
      );
      const prevPrefs = parseAppPrefsRow(prevRow);
      const row = serializeAppPrefsRow(prefs);
      const nextPrefs = parseAppPrefsRow(row);

      await withStore(['app_auth', 'blobs'], 'readwrite', (tx) => {
        tx.objectStore('app_auth').put(row);
        if (
          prevPrefs?.storageKey &&
          prevPrefs.storageKey.startsWith('wallpapers/') &&
          prevPrefs.storageKey !== nextPrefs?.storageKey
        ) {
          tx.objectStore('blobs').delete(prevPrefs.storageKey);
        }
      });

      if (
        prevPrefs?.storageKey &&
        prevPrefs.storageKey !== nextPrefs?.storageKey &&
        objectUrls.has(prevPrefs.storageKey)
      ) {
        try {
          URL.revokeObjectURL(objectUrls.get(prevPrefs.storageKey));
        } catch {
          // ignore
        }
        objectUrls.delete(prevPrefs.storageKey);
      }

      const customUrl =
        nextPrefs?.kind === 'custom' && nextPrefs?.storageKey
          ? await resolveBlobUrl(nextPrefs.storageKey)
          : null;
      return nextPrefs ? { ...nextPrefs, customUrl } : null;
    },

    async uploadWallpaperBlob(file) {
      const check = validateAttachmentFile(file);
      if (!check.ok) throw new Error(check.error);
      const rawExt = sanitizeSafeExt(file?.name, file?.type, '.webp');
      const effectiveType = file?.type || RASTER_EXT_MIME[rawExt] || '';
      const mime = sanitizeUploadContentType(effectiveType, rawExt);
      if (!mime.startsWith('image/') || mime.includes('svg')) {
        throw new Error('Wallpaper must be a raster image (PNG, JPG, WebP, GIF, AVIF)');
      }
      const key = `wallpapers/${uuid()}`;
      const safeBlob = file?.type === mime ? file : new Blob([file], { type: mime });
      const sealedBlob = await sealBlob({ id: key, blob: safeBlob, mime });
      await withStore(['blobs'], 'readwrite', (tx) => tx.objectStore('blobs').put(sealedBlob));
      const url = await resolveBlobUrl(key);
      return { storageKey: key, url };
    },

    async getRawExportData() {
      const { categories, projects, messages, stickers } = await getAllRaw();
      const authRec = await this.getAuthRecord();
      const prefsRow = await withStore(['app_auth'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('app_auth').get(APP_PREFS_ID))
      );
      const authRows = [];
      if (authRec) authRows.push(authRec);
      if (prefsRow) authRows.push(prefsRow);
      const rawBlobs = await withStore(['blobs'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('blobs').getAll())
      );
      const blobs = await Promise.all(rawBlobs.map(unsealBlob));
      const encodedBlobs = [];
      for (const b of blobs) {
        if (b?.blob) {
          encodedBlobs.push({
            id: b.id,
            mime: b.mime || b.blob.type,
            dataUrl: await blobToDataUrl(b.blob),
          });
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
        blobs: encodedBlobs,
      };
    },

    async importRawBackup(data) {
      if (!data || !Array.isArray(data.projects) || !Array.isArray(data.messages)) {
        throw new Error('Invalid TaskChat backup JSON file');
      }
      const decodedBlobs = [];
      for (const b of data.blobs || []) {
        if (b?.id && b?.dataUrl) {
          const blob = await dataUrlToBlob(b.dataUrl);
          if (blob.size > MAX_ATTACHMENT_BYTES) {
            throw new Error(
              `Backup media "${b.id}" exceeds the ${Math.round(MAX_ATTACHMENT_BYTES / (1024 * 1024))} MB limit`
            );
          }
          const safeMime = sanitizeUploadContentType(b.mime || blob.type, '');
          const safeBlob = blob.type === safeMime ? blob : new Blob([blob], { type: safeMime });
          decodedBlobs.push({
            id: b.id,
            mime: safeMime,
            blob: safeBlob,
          });
        }
      }

      const [sealedCats, sealedProjs, sealedMsgs, sealedBlobs] = await Promise.all([
        Promise.all((data.categories || []).map(sealJson)),
        Promise.all((data.projects || []).map(sealJson)),
        Promise.all((data.messages || []).map(sealJson)),
        Promise.all(decodedBlobs.map(sealBlob)),
      ]);

      const safePrefsRows = (data.app_auth || [])
        .filter((a) => a && a.id === APP_PREFS_ID)
        .map((a) => {
          const parsed = parseAppPrefsRow(a);
          return parsed ? serializeAppPrefsRow(parsed) : null;
        })
        .filter(Boolean);

      await withStore(
        ['app_auth', 'categories', 'projects', 'messages', 'stickers', 'blobs'],
        'readwrite',
        (tx) => {
          for (const a of safePrefsRows) tx.objectStore('app_auth').put(a);
          for (const c of sealedCats) tx.objectStore('categories').put(c);
          for (const p of sealedProjs) tx.objectStore('projects').put(p);
          for (const m of sealedMsgs) tx.objectStore('messages').put(m);
          for (const s of data.stickers || []) tx.objectStore('stickers').put(s);
          for (const b of sealedBlobs) tx.objectStore('blobs').put(b);
        }
      );
      localStorage.setItem(SEEDED_KEY, '1');
    },

    async getRawBlobsMap() {
      const rawBlobs = await withStore(['blobs'], 'readonly', (tx) =>
        reqPromise(tx.objectStore('blobs').getAll())
      );
      const blobs = await Promise.all(rawBlobs.map(unsealBlob));
      return new Map(blobs.map((b) => [b.id, b]));
    },

    async getStorageReport() {
      const { categories, projects, messages, stickers } = await getAllRaw();
      const hydrated = await hydrateMessages(messages, stickers, projects);
      const blobsMap = await this.getRawBlobsMap();
      const sizeByKey = new Map();
      for (const [key, rec] of blobsMap.entries()) {
        sizeByKey.set(key, rec?.blob?.size || 0);
      }
      return buildStorageReport(categories, projects, hydrated, sizeByKey);
    },

    async deleteMessagesBulk(ids = []) {
      for (const id of ids) {
        await this.deleteMessage(id);
      }
    },

    async updateMessagesStatusBulk(ids = [], status = 'done') {
      if (!VALID_STATUSES.has(status)) return [];
      const updated = [];
      for (const id of ids) {
        const res = await this.updateMessage(id, { status }).catch(() => null);
        if (res) updated.push(res);
      }
      return updated;
    },

    async clearAllLocalData() {
      encryptionKey = null;
      clearCachedObjectUrls();
      await withStore(
        ['app_auth', 'categories', 'projects', 'messages', 'stickers', 'blobs'],
        'readwrite',
        (tx) => {
          tx.objectStore('app_auth').clear();
          tx.objectStore('categories').clear();
          tx.objectStore('projects').clear();
          tx.objectStore('messages').clear();
          tx.objectStore('stickers').clear();
          tx.objectStore('blobs').clear();
        }
      );
      localStorage.removeItem(SEEDED_KEY);
    },
  };
}
