import { createClient } from '@supabase/supabase-js';
import {
  BUILTIN_STICKERS,
  VALID_STATUSES,
  buildStorageReport,
  computeProjectStats,
  computeSmartViewMessages,
  filterProjectMessages,
  isValidSupabaseUrl,
  safeJsonArray,
  sanitizeSafeExt,
  sanitizeUploadContentType,
  validateAttachmentFile,
} from './helpers.js';
import {
  APP_PREFS_ID,
  parseAppPrefsRow,
  serializeAppPrefsRow,
} from './wallpapers.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RASTER_EXT_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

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

function getExtFromMime(mime, fallbackName, fallbackExt) {
  if (fallbackName && fallbackName.includes('.')) {
    const ext = fallbackName.slice(fallbackName.lastIndexOf('.')).toLowerCase();
    if (ext.length <= 8) return ext;
  }
  const map = {
    'audio/mp4': '.m4a',
    'audio/x-m4a': '.m4a',
    'audio/webm': '.webm',
    'audio/ogg': '.ogg',
    'audio/wav': '.wav',
    'audio/mpeg': '.mp3',
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/webp': '.webp',
    'application/pdf': '.pdf',
  };
  const clean = String(mime || '').split(';')[0].trim().toLowerCase();
  return map[clean] || fallbackExt;
}

export async function testSupabaseConnection({ url, anonKey, bucket = 'taskchat-media' }) {
  const cleanUrl = String(url || '').trim().replace(/\/+$/, '');
  const cleanKey = String(anonKey || '').trim();
  const cleanBucket = String(bucket || 'taskchat-media').trim() || 'taskchat-media';

  if (!isValidSupabaseUrl(cleanUrl) || !cleanKey) {
    throw new Error('Enter a valid Supabase Project URL (https://<ref>.supabase.co) and Anon Key.');
  }

  const client = createClient(cleanUrl, cleanKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error: tableErr } = await client.from('categories').select('id').limit(1);
  if (tableErr) {
    if (
      String(tableErr.message || '').includes('does not exist') ||
      tableErr.code === '42P01' ||
      tableErr.code === 'PGRST205'
    ) {
      throw new Error(
        'Tables not found yet — copy Step 2 SQL and run it in your Supabase SQL Editor first!'
      );
    }
    throw new Error(`Supabase database check failed: ${tableErr.message}`);
  }

  const { error: storageErr } = await client.storage.from(cleanBucket).list('', { limit: 1 });
  if (storageErr) {
    throw new Error(
      `Storage bucket "${cleanBucket}" not accessible (${storageErr.message}). Run Step 2 SQL in Supabase SQL Editor first.`
    );
  }

  return { ok: true };
}

export function createSupabaseStore({ url, anonKey, bucket = 'taskchat-media' }) {
  const cleanUrl = String(url || '').trim().replace(/\/+$/, '');
  const cleanBucket = String(bucket || 'taskchat-media').trim() || 'taskchat-media';
  const client = createClient(cleanUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let seededChecked = false;
  let seedingPromise = null;

  async function runSeedOnce() {
    if (seededChecked) return;
    const { data: cats } = await client.from('categories').select('id').limit(1);
    const { data: projs } = await client.from('projects').select('id').limit(1);

    if ((!cats || cats.length === 0) && (!projs || projs.length === 0)) {
      const workId = '00000000-0000-4000-8000-000000000001';
      const personalId = '00000000-0000-4000-8000-000000000002';
      const inboxId = '00000000-0000-4000-8000-000000000003';
      await client.from('categories').upsert(
        [
          { id: workId, name: 'Work & Projects', icon: '💼', color: '#10b981', sort_order: 0 },
          { id: personalId, name: 'Personal', icon: '🏠', color: '#0ea5e9', sort_order: 1 },
        ],
        { onConflict: 'id' }
      );
      await client.from('projects').upsert(
        [
          {
            id: inboxId,
            category_id: workId,
            name: 'Quick Inbox',
            description: 'Drop quick voice & text tasks here from anywhere',
            icon: '📥',
            color: '#10b981',
            is_pinned: true,
            sort_order: 0,
          },
        ],
        { onConflict: 'id' }
      );
    }
    seededChecked = true;
  }

  async function ensureSeeded() {
    if (seededChecked) return;
    if (!seedingPromise) {
      seedingPromise = runSeedOnce().finally(() => {
        seedingPromise = null;
      });
    }
    return seedingPromise;
  }

  function mediaPublicUrl(key) {
    if (!key) return null;
    const { data } = client.storage.from(cleanBucket).getPublicUrl(key);
    return data?.publicUrl || null;
  }

  function hydrateMessages(rawMessages, reactionsRows, stickers, projects = []) {
    const stickerMap = new Map(stickers.map((s) => [s.id, s]));
    const msgMap = new Map(rawMessages.map((m) => [m.id, m]));
    const projMap = new Map(projects.map((p) => [p.id, p]));

    const reactionsByMsg = new Map();
    for (const r of reactionsRows || []) {
      if (!reactionsByMsg.has(r.message_id)) reactionsByMsg.set(r.message_id, []);
      const st = stickerMap.get(r.sticker_id);
      if (st) {
        reactionsByMsg.get(r.message_id).push({
          id: st.id,
          emoji: st.emoji,
          label: st.label,
          color: st.color,
          is_builtin: Boolean(st.is_builtin),
        });
      }
    }

    return rawMessages.map((m) => {
      const replyTarget = m.reply_to_id ? msgMap.get(m.reply_to_id) : null;
      const proj = projMap.get(m.project_id);
      return {
        ...m,
        audio_url: mediaPublicUrl(m.audio_storage_key),
        attachment_url: mediaPublicUrl(m.attachment_storage_key),
        waveform: safeJsonArray(m.waveform_json),
        checklist: safeJsonArray(m.checklist_json),
        reactions: reactionsByMsg.get(m.id) || [],
        project_name: proj?.name || '',
        project_icon: proj?.icon || '📁',
        project_color: proj?.color || '#10b981',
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

  async function fetchAllRows(table, orderCol = null) {
    const pageSize = 1000;
    const all = [];
    for (let from = 0; ; from += pageSize) {
      let query = client.from(table).select('*').range(from, from + pageSize - 1);
      if (orderCol) query = query.order(orderCol, { ascending: true });
      const { data, error } = await query;
      if (error) throw new Error(error.message);
      const rows = data || [];
      all.push(...rows);
      if (rows.length < pageSize) break;
    }
    return all;
  }

  async function fetchAllData() {
    await ensureSeeded();
    const [categories, projects, messages, reactions, stickers] = await Promise.all([
      fetchAllRows('categories', 'sort_order'),
      fetchAllRows('projects'),
      fetchAllRows('messages', 'created_at'),
      fetchAllRows('message_reactions'),
      fetchAllRows('stickers'),
    ]);

    return {
      categories,
      projects,
      messages,
      reactions,
      stickers: stickers.length > 0 ? stickers : BUILTIN_STICKERS,
    };
  }

  async function fetchSingleHydratedMessage(id) {
    const [msgRes, reactRes, stickRes] = await Promise.all([
      client.from('messages').select('*').eq('id', id).maybeSingle(),
      client.from('message_reactions').select('*').eq('message_id', id),
      client.from('stickers').select('*'),
    ]);
    if (msgRes.error || !msgRes.data) return null;
    const row = msgRes.data;
    const [projRes, replyRes] = await Promise.all([
      client.from('projects').select('*').eq('id', row.project_id).maybeSingle(),
      row.reply_to_id
        ? client.from('messages').select('*').eq('id', row.reply_to_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const rows = replyRes?.data ? [row, replyRes.data] : [row];
    const projs = projRes?.data ? [projRes.data] : [];
    const hydrated = hydrateMessages(
      rows,
      reactRes.data || [],
      stickRes.data || BUILTIN_STICKERS,
      projs
    );
    return hydrated.find((m) => m.id === id) || null;
  }

  return {
    mode: 'supabase',
    supabaseUrl: cleanUrl,
    bucket: cleanBucket,

    async getCategories() {
      await ensureSeeded();
      const { data, error } = await client
        .from('categories')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) throw new Error(error.message);
      return data || [];
    },

    async createCategory({ name, icon = '📂', color = '#10b981' }) {
      const cats = await this.getCategories();
      const { data, error } = await client
        .from('categories')
        .insert({
          id: uuid(),
          name: String(name || '').trim(),
          icon: icon || '📂',
          color: color || '#10b981',
          sort_order: cats.length,
        })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async updateCategory(id, patch) {
      const safePatch = pickCategoryPatch(patch);
      const { data, error } = await client
        .from('categories')
        .update(safePatch)
        .eq('id', id)
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async deleteCategory(id) {
      const { error } = await client.from('categories').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },

    async getProjects(includeArchived = false) {
      const { projects, messages } = await fetchAllData();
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
      const { data, error } = await client
        .from('projects')
        .insert({
          id: uuid(),
          category_id: category_id || null,
          name: String(name || '').trim(),
          description: String(description || '').trim(),
          icon: icon || '📁',
          color: color || '#10b981',
          is_pinned: Boolean(is_pinned),
          is_archived: false,
          sort_order: 10,
        })
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return {
        ...data,
        is_pinned: Boolean(data.is_pinned),
        is_archived: Boolean(data.is_archived),
        total_tasks: 0,
        done_count: 0,
        pending_count: 0,
        due_count: 0,
        voice_count: 0,
        last_message: null,
      };
    },

    async updateProject(id, patch) {
      const safePatch = pickProjectPatch(patch);
      const { data, error } = await client
        .from('projects')
        .update({ ...safePatch, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      return {
        ...data,
        is_pinned: Boolean(data.is_pinned),
        is_archived: Boolean(data.is_archived),
      };
    },

    async deleteProject(id) {
      const { data: msgs } = await client
        .from('messages')
        .select('audio_storage_key, attachment_storage_key')
        .eq('project_id', id);
      const keys = [];
      for (const m of msgs || []) {
        if (m.audio_storage_key) keys.push(m.audio_storage_key);
        if (m.attachment_storage_key) keys.push(m.attachment_storage_key);
      }
      if (keys.length > 0) {
        await client.storage.from(cleanBucket).remove(keys).catch(() => {});
      }
      const { error } = await client.from('projects').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },

    async getProjectMessages(projectId, filters = {}) {
      const [msgsRes, projRes, stickRes] = await Promise.all([
        client
          .from('messages')
          .select('*')
          .eq('project_id', projectId)
          .order('created_at', { ascending: true }),
        client.from('projects').select('*').eq('id', projectId).maybeSingle(),
        client.from('stickers').select('*'),
      ]);
      if (msgsRes.error) throw new Error(msgsRes.error.message);
      const projMsgs = msgsRes.data || [];
      let reactions = [];
      if (projMsgs.length > 0) {
        const msgIds = projMsgs.map((m) => m.id);
        const { data: reactRows } = await client
          .from('message_reactions')
          .select('*')
          .in('message_id', msgIds);
        reactions = reactRows || [];
      }
      const hydrated = hydrateMessages(
        projMsgs,
        reactions,
        stickRes.data || BUILTIN_STICKERS,
        projRes.data ? [projRes.data] : []
      );
      return filterProjectMessages(hydrated, filters);
    },

    async getSmartMessages(view, q = '') {
      const { projects, messages, reactions, stickers } = await fetchAllData();
      const hydrated = hydrateMessages(messages, reactions, stickers, projects);
      return computeSmartViewMessages(view, projects, hydrated, q);
    },

    async getAllMessages() {
      const { projects, messages, reactions, stickers } = await fetchAllData();
      return hydrateMessages(messages, reactions, stickers, projects);
    },

    async createMessage(projectId, payload) {
      const msgId =
        typeof payload.id === 'string' && UUID_RE.test(payload.id) ? payload.id : uuid();
      const now = new Date().toISOString();

      let audioKey = null;
      let audioMime = null;
      if (payload.audioBlob) {
        const audioCheck = validateAttachmentFile(payload.audioBlob);
        if (!audioCheck.ok) throw new Error(audioCheck.error);
        const rawExt = sanitizeSafeExt(payload.audioBlob.name, payload.audioBlob.type, '.webm');
        audioMime = sanitizeUploadContentType(payload.audioBlob.type || 'audio/webm', rawExt);
        const safeExt = audioMime === 'application/octet-stream' ? '.bin' : rawExt;
        audioKey = `audio/p_${projectId}/${uuid()}${safeExt}`;
        const { error: upErr } = await client.storage
          .from(cleanBucket)
          .upload(audioKey, payload.audioBlob, { contentType: audioMime, upsert: true });
        if (upErr) throw new Error(`Voice upload failed: ${upErr.message}`);
      }

      let attachKey = null;
      let attachName = null;
      let attachMime = null;
      if (payload.attachmentFile) {
        const check = validateAttachmentFile(payload.attachmentFile);
        if (!check.ok) throw new Error(check.error);
        const rawExt = sanitizeSafeExt(
          payload.attachmentFile.name,
          payload.attachmentFile.type,
          '.bin'
        );
        attachMime = sanitizeUploadContentType(payload.attachmentFile.type, rawExt);
        const safeExt = attachMime === 'application/octet-stream' ? '.bin' : rawExt;
        attachKey = `files/p_${projectId}/${uuid()}${safeExt}`;
        attachName = payload.attachmentFile.name || `file${safeExt}`;
        const { error: upErr } = await client.storage
          .from(cleanBucket)
          .upload(attachKey, payload.attachmentFile, { contentType: attachMime, upsert: true });
        if (upErr) throw new Error(`File upload failed: ${upErr.message}`);
      }

      const type = payload.audioBlob ? 'voice' : payload.attachmentFile ? 'file' : 'text';
      const status = VALID_STATUSES.has(payload.status) ? payload.status : 'pending';
      const waveformArr = Array.isArray(payload.waveform) ? payload.waveform : [];
      const checklistArr = Array.isArray(payload.checklist) ? payload.checklist : [];

      const row = {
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
        edited_at: null,
        created_at: now,
        updated_at: now,
      };

      const { error } = await client.from('messages').upsert(row, { onConflict: 'id' });
      if (error) throw new Error(error.message);

      await client.from('projects').update({ updated_at: now }).eq('id', projectId);

      return {
        ...row,
        audio_url: mediaPublicUrl(audioKey),
        attachment_url: mediaPublicUrl(attachKey),
        waveform: waveformArr,
        checklist: checklistArr,
        reactions: [],
        reply_to: payload.reply_to_preview || null,
      };
    },

    async updateMessage(id, patch) {
      const now = new Date().toISOString();
      const safePatch = pickMessagePatch(patch);
      const next = { ...safePatch, updated_at: now };
      if (safePatch.content !== undefined) {
        next.edited_at = now;
      }

      const { data: updatedRow, error } = await client
        .from('messages')
        .update(next)
        .eq('id', id)
        .select('*')
        .single();
      if (error || !updatedRow) throw new Error(error?.message || 'Message not found');
      return {
        ...updatedRow,
        audio_url: mediaPublicUrl(updatedRow.audio_storage_key),
        attachment_url: mediaPublicUrl(updatedRow.attachment_storage_key),
        waveform: safeJsonArray(updatedRow.waveform_json),
        checklist: safeJsonArray(updatedRow.checklist_json),
      };
    },

    async toggleReaction(id, stickerId) {
      const { data: existing, error: selErr } = await client
        .from('message_reactions')
        .select('message_id')
        .eq('message_id', id)
        .eq('sticker_id', stickerId)
        .maybeSingle();
      if (selErr) throw new Error(selErr.message);

      if (existing) {
        const { error: delErr } = await client
          .from('message_reactions')
          .delete()
          .eq('message_id', id)
          .eq('sticker_id', stickerId);
        if (delErr) throw new Error(delErr.message);
        return { id, stickerId, active: false };
      } else {
        const { error: insErr } = await client
          .from('message_reactions')
          .insert({ message_id: id, sticker_id: stickerId });
        if (insErr) throw new Error(insErr.message);
        return { id, stickerId, active: true };
      }
    },

    async moveMessage(id, targetProjectId) {
      const { data: existing } = await client
        .from('messages')
        .select('project_id')
        .eq('id', id)
        .single();
      const now = new Date().toISOString();
      const { error } = await client
        .from('messages')
        .update({ project_id: targetProjectId, updated_at: now })
        .eq('id', id);
      if (error) throw new Error(error.message);

      if (existing?.project_id) {
        await client.from('projects').update({ updated_at: now }).eq('id', existing.project_id);
      }
      await client.from('projects').update({ updated_at: now }).eq('id', targetProjectId);
    },

    async deleteMessage(id) {
      const { data: existing } = await client
        .from('messages')
        .select('audio_storage_key, attachment_storage_key')
        .eq('id', id)
        .maybeSingle();
      const keys = [];
      if (existing?.audio_storage_key) keys.push(existing.audio_storage_key);
      if (existing?.attachment_storage_key) keys.push(existing.attachment_storage_key);
      if (keys.length > 0) {
        await client.storage.from(cleanBucket).remove(keys).catch(() => {});
      }
      await client.from('messages').delete().eq('id', id);
    },

    async getStickers() {
      const { data, error } = await client
        .from('stickers')
        .select('*')
        .order('is_builtin', { ascending: false })
        .order('created_at', { ascending: true });
      if (error) throw new Error(error.message);
      return data || BUILTIN_STICKERS;
    },

    async createSticker({ emoji, label, color = '#64748b' }) {
      const slug = String(label || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 24);
      const id = `custom-${slug || 'tag'}-${Math.random().toString(36).slice(2, 7)}`;
      const { data, error } = await client
        .from('stickers')
        .insert({ id, emoji, label, color, is_builtin: false })
        .select()
        .single();
      if (error) throw new Error(error.message);
      return data;
    },

    async deleteSticker(id) {
      const { error } = await client.from('stickers').delete().eq('id', id);
      if (error) throw new Error(error.message);
    },

    async getAuthRecord() {
      const { data, error } = await client
        .from('app_auth')
        .select('*')
        .eq('id', 'default')
        .maybeSingle();
      if (error) {
        if (
          String(error.message || '').includes('does not exist') ||
          error.code === '42P01' ||
          error.code === 'PGRST205'
        ) {
          return null;
        }
        throw new Error(error.message);
      }
      return data || null;
    },

    async setAuthRecord({ username = 'owner', password_hash, hint = '' }) {
      const now = new Date().toISOString();
      const { data, error } = await client
        .from('app_auth')
        .upsert(
          {
            id: 'default',
            username: String(username || 'owner').trim() || 'owner',
            password_hash,
            hint: String(hint || '').trim(),
            updated_at: now,
          },
          { onConflict: 'id' }
        )
        .select()
        .single();
      if (error) {
        if (
          String(error.message || '').includes('does not exist') ||
          error.code === '42P01' ||
          error.code === 'PGRST205'
        ) {
          throw new Error(
            'Table "app_auth" not found in Supabase. Run the updated Setup SQL in Supabase SQL Editor.'
          );
        }
        throw new Error(error.message);
      }
      return data;
    },

    async clearAuthRecord() {
      const { error } = await client.from('app_auth').delete().eq('id', 'default');
      if (error && !String(error.message || '').includes('does not exist')) {
        throw new Error(error.message);
      }
    },

    async getAppPrefs() {
      const { data, error } = await client
        .from('app_auth')
        .select('*')
        .eq('id', APP_PREFS_ID)
        .maybeSingle();
      if (error) {
        if (
          String(error.message || '').includes('does not exist') ||
          error.code === '42P01' ||
          error.code === 'PGRST205'
        ) {
          return null;
        }
        throw new Error(error.message);
      }
      const parsed = parseAppPrefsRow(data);
      if (!parsed) return null;
      if (parsed.kind === 'custom' && parsed.storageKey) {
        return { ...parsed, customUrl: mediaPublicUrl(parsed.storageKey) };
      }
      return parsed;
    },

    async saveAppPrefs(prefs) {
      const prev = await this.getAppPrefs().catch(() => null);
      const row = serializeAppPrefsRow(prefs);
      const nextPrefs = parseAppPrefsRow(row);
      const { error } = await client.from('app_auth').upsert(row, { onConflict: 'id' });
      if (error) throw new Error(error.message);

      if (
        prev?.storageKey &&
        prev.storageKey.startsWith('wallpapers/') &&
        prev.storageKey !== nextPrefs?.storageKey
      ) {
        await client.storage.from(cleanBucket).remove([prev.storageKey]).catch(() => {});
      }

      return {
        ...nextPrefs,
        customUrl:
          nextPrefs?.kind === 'custom' && nextPrefs?.storageKey
            ? mediaPublicUrl(nextPrefs.storageKey)
            : null,
      };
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
      const safeExt = mime === 'application/octet-stream' ? '.bin' : rawExt;
      const key = `wallpapers/${uuid()}${safeExt}`;
      const { error: upErr } = await client.storage
        .from(cleanBucket)
        .upload(key, file, { contentType: mime, upsert: false });
      if (upErr) throw new Error(`Wallpaper upload failed: ${upErr.message}`);
      return { storageKey: key, url: mediaPublicUrl(key) };
    },

    async getRawExportData() {
      const data = await fetchAllData();
      const authRec = await this.getAuthRecord();
      const { data: prefsRow } = await client
        .from('app_auth')
        .select('*')
        .eq('id', APP_PREFS_ID)
        .maybeSingle()
        .catch(() => ({ data: null }));
      const authRows = [];
      if (authRec) authRows.push(authRec);
      if (prefsRow) authRows.push(prefsRow);
      return {
        exportedAt: new Date().toISOString(),
        version: 3,
        mode: 'supabase',
        app_auth: authRows,
        ...data,
      };
    },

    async getWorkspaceSnapshot() {
      const { categories, projects, messages, reactions, stickers } = await fetchAllData();
      const sortedCats = [...categories].sort(
        (a, b) => (a.sort_order || 0) - (b.sort_order || 0)
      );
      const enrichedProjects = computeProjectStats(projects, messages);
      const sortedStickers = [...(stickers || BUILTIN_STICKERS)].sort(
        (a, b) => Number(b.is_builtin) - Number(a.is_builtin)
      );
      const allMessages = hydrateMessages(messages, reactions, sortedStickers, projects);
      return {
        categories: sortedCats,
        projects: enrichedProjects,
        stickers: sortedStickers,
        allMessages,
      };
    },

    async updateMessagesStatusBulk(ids = [], status = 'done') {
      const validIds = [...new Set(ids.filter(Boolean))];
      if (validIds.length === 0 || !VALID_STATUSES.has(status)) return [];
      const now = new Date().toISOString();
      const { error } = await client
        .from('messages')
        .update({ status, updated_at: now })
        .in('id', validIds);
      if (error) throw new Error(error.message);
      const { data: rows } = await client.from('messages').select('*').in('id', validIds);
      const [reactRes, stickRes, projRes] = await Promise.all([
        client.from('message_reactions').select('*').in('message_id', validIds),
        client.from('stickers').select('*'),
        client.from('projects').select('*'),
      ]);
      return hydrateMessages(
        rows || [],
        reactRes.data || [],
        stickRes.data || BUILTIN_STICKERS,
        projRes.data || []
      );
    },

    async getStorageReport() {
      const { categories, projects, messages, reactions, stickers } = await fetchAllData();
      const hydrated = hydrateMessages(messages, reactions, stickers, projects);
      const sizeByKey = new Map();

      const prefixes = new Set();
      for (const m of messages) {
        for (const key of [m.audio_storage_key, m.attachment_storage_key]) {
          if (!key || typeof key !== 'string') continue;
          const slashIdx = key.lastIndexOf('/');
          if (slashIdx > 0) {
            prefixes.add(key.slice(0, slashIdx));
          }
        }
      }

      await Promise.all(
        [...prefixes].map(async (prefix) => {
          for (let offset = 0; ; offset += 1000) {
            const { data } = await client.storage
              .from(cleanBucket)
              .list(prefix, { limit: 1000, offset })
              .catch(() => ({ data: [] }));
            const items = data || [];
            for (const item of items) {
              if (item?.name && item.metadata?.size !== undefined) {
                sizeByKey.set(`${prefix}/${item.name}`, Number(item.metadata.size) || 0);
              }
            }
            if (items.length < 1000) break;
          }
        })
      );

      return buildStorageReport(categories, projects, hydrated, sizeByKey);
    },

    async deleteMessagesBulk(ids = []) {
      const validIds = [...new Set(ids.filter(Boolean))];
      if (validIds.length === 0) return;

      const { data: rows } = await client
        .from('messages')
        .select('id, audio_storage_key, attachment_storage_key')
        .in('id', validIds);

      const keys = [];
      for (const r of rows || []) {
        if (r.audio_storage_key) keys.push(r.audio_storage_key);
        if (r.attachment_storage_key) keys.push(r.attachment_storage_key);
      }
      if (keys.length > 0) {
        await client.storage.from(cleanBucket).remove(keys).catch(() => {});
      }
      const { error } = await client.from('messages').delete().in('id', validIds);
      if (error) throw new Error(error.message);
    },

    async migrateLocalToCloud(localStore) {
      const raw = await localStore.getRawExportData();
      const blobsMap = await localStore.getRawBlobsMap();

      const KNOWN_LEGACY_IDS = {
        'cat-work-default': '00000000-0000-4000-8000-000000000001',
        'cat-personal-default': '00000000-0000-4000-8000-000000000002',
        'proj-quick-inbox-default': '00000000-0000-4000-8000-000000000003',
      };
      const catIdMap = new Map();
      const projIdMap = new Map();
      const msgIdMap = new Map();
      const mapUuid = (idMap, rawId) => {
        if (!rawId) return null;
        if (UUID_RE.test(rawId)) return rawId;
        if (idMap.has(rawId)) return idMap.get(rawId);
        const mapped = KNOWN_LEGACY_IDS[rawId] || uuid();
        idMap.set(rawId, mapped);
        return mapped;
      };

      const keyRemap = new Map();
      for (const [oldKey, rec] of blobsMap.entries()) {
        if (!rec?.blob) continue;
        const fallbackExt = oldKey.startsWith('audio/') ? '.webm' : '.bin';
        const fallbackMime = oldKey.startsWith('audio/') ? 'audio/webm' : '';
        const rawExt = getExtFromMime(rec.mime, '', fallbackExt);
        const safeMime = sanitizeUploadContentType(rec.mime || fallbackMime, rawExt);
        const safeExt = safeMime === 'application/octet-stream' ? '.bin' : rawExt;
        const cloudKey = `${oldKey}${safeExt}`;
        const { error: upErr } = await client.storage
          .from(cleanBucket)
          .upload(cloudKey, rec.blob, { contentType: safeMime, upsert: true });
        if (!upErr) keyRemap.set(oldKey, cloudKey);
      }

      const categoryRows = (raw.categories || []).map((c) => ({
        ...c,
        id: mapUuid(catIdMap, c.id),
      }));
      const projectRows = (raw.projects || []).map((p) => ({
        ...p,
        id: mapUuid(projIdMap, p.id),
        category_id: p.category_id ? mapUuid(catIdMap, p.category_id) : null,
      }));
      for (const m of raw.messages || []) {
        if (m?.id) mapUuid(msgIdMap, m.id);
      }

      const msgRows = [];
      const reactionRows = [];
      for (const m of raw.messages || []) {
        const { reaction_ids, ...rest } = m;
        const mappedMsgId = mapUuid(msgIdMap, m.id);
        const mappedProjId = mapUuid(projIdMap, m.project_id);
        const mappedReplyId = m.reply_to_id ? mapUuid(msgIdMap, m.reply_to_id) : null;
        msgRows.push({
          ...rest,
          id: mappedMsgId,
          project_id: mappedProjId,
          reply_to_id: mappedReplyId,
          audio_storage_key: m.audio_storage_key
            ? keyRemap.get(m.audio_storage_key) || m.audio_storage_key
            : null,
          attachment_storage_key: m.attachment_storage_key
            ? keyRemap.get(m.attachment_storage_key) || m.attachment_storage_key
            : null,
        });
        for (const sid of reaction_ids || []) {
          reactionRows.push({ message_id: mappedMsgId, sticker_id: sid });
        }
      }

      if (Array.isArray(raw.app_auth) && raw.app_auth.length > 0) {
        for (const authItem of raw.app_auth) {
          const { enc_salt: _ignored, ...cloudAuthRow } = authItem;
          if (cloudAuthRow.id === APP_PREFS_ID) {
            const parsedPrefs = parseAppPrefsRow(cloudAuthRow);
            if (parsedPrefs) {
              const remappedHidden = (parsedPrefs.hiddenCategoryIds || [])
                .map((cid) => mapUuid(catIdMap, cid))
                .filter(Boolean);
              const remappedHiddenProjects = (parsedPrefs.hiddenProjectIds || [])
                .map((pid) => mapUuid(projIdMap, pid))
                .filter(Boolean);
              const remappedFolderProjects = (parsedPrefs.folderProjectIds || [])
                .map((pid) => mapUuid(projIdMap, pid))
                .filter(Boolean);
              const remappedStorageKey =
                parsedPrefs.storageKey && keyRemap.has(parsedPrefs.storageKey)
                  ? keyRemap.get(parsedPrefs.storageKey)
                  : parsedPrefs.storageKey;
              const remappedRow = serializeAppPrefsRow({
                ...parsedPrefs,
                storageKey: remappedStorageKey,
                hiddenCategoryIds: remappedHidden,
                hiddenProjectIds: remappedHiddenProjects,
                folderProjectIds: remappedFolderProjects,
              });
              await client.from('app_auth').upsert(remappedRow, { onConflict: 'id' }).catch(() => {});
              continue;
            }
          }
          await client.from('app_auth').upsert(cloudAuthRow, { onConflict: 'id' }).catch(() => {});
        }
      }

      const customStickers = (raw.stickers || []).filter((s) => !s.is_builtin);
      if (customStickers.length > 0) {
        const { error } = await client.from('stickers').upsert(customStickers, { onConflict: 'id' });
        if (error) throw new Error(`Sticker migration failed: ${error.message}`);
      }
      if (categoryRows.length > 0) {
        const { error } = await client.from('categories').upsert(categoryRows, { onConflict: 'id' });
        if (error) throw new Error(`Category migration failed: ${error.message}`);
      }
      if (projectRows.length > 0) {
        const { error } = await client.from('projects').upsert(projectRows, { onConflict: 'id' });
        if (error) throw new Error(`Project migration failed: ${error.message}`);
      }
      if (msgRows.length > 0) {
        const { error } = await client.from('messages').upsert(msgRows, { onConflict: 'id' });
        if (error) throw new Error(`Message migration failed: ${error.message}`);
      }
      if (reactionRows.length > 0) {
        const { error } = await client
          .from('message_reactions')
          .upsert(reactionRows, { onConflict: 'message_id,sticker_id' });
        if (error) throw new Error(`Reaction migration failed: ${error.message}`);
      }
      seededChecked = true;
    },

    subscribeRealtime(onChange) {
      const emit = (table) => (payload) => onChange({ table, payload });
      const channel = client
        .channel('taskchat-personal-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'app_auth' }, emit('app_auth'))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, emit('categories'))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, emit('projects'))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, emit('messages'))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'stickers' }, emit('stickers'))
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'message_reactions' },
          emit('message_reactions')
        )
        .subscribe();

      return () => {
        client.removeChannel(channel);
      };
    },
  };
}
