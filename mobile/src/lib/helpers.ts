import * as Crypto from 'expo-crypto';
import type { Category, CloudConfig, Message, Project, StorageReport, TaskStatus } from './types';

export const VALID_STATUSES = new Set<string>([
  'pending',
  'working',
  'done',
  'due',
  'later',
  'not_happened',
  'note',
]);

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

export function uuid(): string {
  try {
    if (typeof Crypto.randomUUID === 'function') {
      return Crypto.randomUUID();
    }
  } catch {
    // fallback
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function localTodayDateStr(dateObj: Date = new Date()): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function safeJsonArray<T = any>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function computeProjectStats(
  projects: Project[] = [],
  messages: Message[] = [],
  todayStr: string = localTodayDateStr()
): Project[] {
  const byProject = new Map<string, Message[]>();
  for (const m of messages) {
    if (!byProject.has(m.project_id)) byProject.set(m.project_id, []);
    byProject.get(m.project_id)!.push(m);
  }

  return [...projects]
    .map((p) => {
      const list = byProject.get(p.id) || [];
      let totalTasks = 0;
      let doneCount = 0;
      let pendingCount = 0;
      let dueCount = 0;
      let voiceCount = 0;
      let lastMessage: Message | null = null;

      for (const m of list) {
        if (m.status !== 'note') totalTasks += 1;
        if (m.status === 'done') doneCount += 1;
        if (['pending', 'working', 'due', 'later'].includes(m.status)) pendingCount += 1;
        if (
          m.status === 'due' ||
          (['pending', 'working', 'later'].includes(m.status) && m.due_at && m.due_at <= todayStr)
        ) {
          dueCount += 1;
        }
        if (m.type === 'voice') voiceCount += 1;
        if (!lastMessage || String(m.created_at) > String(lastMessage.created_at)) {
          lastMessage = m;
        }
      }

      return {
        ...p,
        is_pinned: Boolean(p.is_pinned),
        is_archived: Boolean(p.is_archived),
        total_tasks: totalTasks,
        message_count: list.length,
        done_count: doneCount,
        pending_count: pendingCount,
        due_count: dueCount,
        voice_count: voiceCount,
        last_message: lastMessage
          ? {
              id: lastMessage.id,
              type: lastMessage.type,
              content: lastMessage.content,
              duration_ms: lastMessage.duration_ms || 0,
              status: lastMessage.status,
              attachment_name: lastMessage.attachment_name || null,
              created_at: lastMessage.created_at,
            }
          : null,
      };
    })
    .sort((a, b) => {
      if (Boolean(b.is_pinned) !== Boolean(a.is_pinned)) {
        return Number(b.is_pinned) - Number(a.is_pinned);
      }
      if ((a.sort_order || 0) !== (b.sort_order || 0)) {
        return (a.sort_order || 0) - (b.sort_order || 0);
      }
      return String(b.updated_at || '').localeCompare(String(a.updated_at || ''));
    });
}

export function filterProjectMessages(
  messages: Message[] = [],
  { status = 'all', type = '', pinned = false, starred = false, q = '' } = {}
): Message[] {
  const query = String(q || '').trim().toLowerCase();
  return messages
    .filter((m) => {
      if (status === 'active') {
        if (!['pending', 'working', 'due', 'later'].includes(m.status)) return false;
      } else if (status && status !== 'all' && VALID_STATUSES.has(status)) {
        if (m.status !== status) return false;
      }
      if (type && m.type !== type) return false;
      if (pinned && !m.is_pinned) return false;
      if (starred && !m.is_starred) return false;
      if (query) {
        const inContent = String(m.content || '').toLowerCase().includes(query);
        const inFile = String(m.attachment_name || '').toLowerCase().includes(query);
        const inReaction = (m.reactions || []).some((r) =>
          String(r.label || '').toLowerCase().includes(query)
        );
        if (!inContent && !inFile && !inReaction) return false;
      }
      return true;
    })
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
}

export function computeSmartViewMessages(
  view: string,
  projects: Project[] = [],
  messages: Message[] = [],
  q = ''
): Message[] {
  const activeProjMap = new Map(projects.filter((p) => !p.is_archived).map((p) => [p.id, p]));
  const query = String(q || '').trim().toLowerCase();

  const list = messages
    .filter((m) => activeProjMap.has(m.project_id))
    .filter((m) => {
      if (view === 'pending') {
        return ['pending', 'working', 'due', 'later'].includes(m.status);
      }
      if (view === 'reminders') {
        return Boolean(m.remind_at) && m.status !== 'done' && m.status !== 'not_happened';
      }
      if (view === 'starred') {
        return (
          Boolean(m.is_starred) ||
          (m.reactions || []).some((r) => r.id === 'important' || r.id === 'priority')
        );
      }
      if (view === 'voice') {
        return m.type === 'voice';
      }
      if (view === 'search') {
        if (!query) return false;
        const proj = activeProjMap.get(m.project_id);
        const inContent = String(m.content || '').toLowerCase().includes(query);
        const inFile = String(m.attachment_name || '').toLowerCase().includes(query);
        const inProj = String(proj?.name || '').toLowerCase().includes(query);
        const inReaction = (m.reactions || []).some((r) =>
          String(r.label || '').toLowerCase().includes(query)
        );
        return inContent || inFile || inProj || inReaction;
      }
      return true;
    })
    .map((m) => {
      const p = activeProjMap.get(m.project_id);
      return {
        ...m,
        project_name: p?.name || '',
        project_icon: p?.icon || '📁',
        project_color: p?.color || '#10b981',
      };
    });

  if (view === 'reminders') {
    list.sort((a, b) => String(a.remind_at).localeCompare(String(b.remind_at)));
  } else if (view === 'pending') {
    list.sort((a, b) => {
      const aDue = a.status === 'due' ? 0 : a.due_at ? 1 : 2;
      const bDue = b.status === 'due' ? 0 : b.due_at ? 1 : 2;
      if (aDue !== bDue) return aDue - bDue;
      if (a.due_at && b.due_at && a.due_at !== b.due_at) {
        return String(a.due_at).localeCompare(String(b.due_at));
      }
      return String(b.created_at).localeCompare(String(a.created_at));
    });
  } else {
    list.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  }

  return list.slice(0, 250);
}

export function findDueReminders(messages: Message[] = [], nowMs: number = Date.now()): Message[] {
  return messages
    .filter((m) => {
      if (!m.remind_at) return false;
      if (m.status === 'done' || m.status === 'not_happened') return false;
      const remindMs = new Date(m.remind_at).getTime();
      if (!Number.isFinite(remindMs) || remindMs > nowMs) return false;
      if (m.reminded_at) {
        const remindedMs = new Date(m.reminded_at).getTime();
        if (Number.isFinite(remindedMs) && remindedMs >= remindMs) return false;
      }
      return true;
    })
    .sort((a, b) => String(a.remind_at).localeCompare(String(b.remind_at)));
}

export function shouldShowDailyCloudPrompt({
  connected = false,
  seenWelcome = false,
  lastPromptDate = '',
  todayStr = localTodayDateStr(),
} = {}): 'welcome' | 'daily' | null {
  if (connected) return null;
  if (!seenWelcome) return 'welcome';
  if (lastPromptDate !== todayStr) return 'daily';
  return null;
}

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64_CHARS[b0 >> 2];
    out += B64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64_CHARS[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? B64_CHARS[b2 & 63] : '=';
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = String(b64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  const padLen = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const outLen = Math.max(0, Math.floor((clean.length * 3) / 4) - padLen);
  const out = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const e0 = B64_CHARS.indexOf(clean[i]);
    const e1 = B64_CHARS.indexOf(clean[i + 1]);
    const e2 = clean[i + 2] === '=' ? -1 : B64_CHARS.indexOf(clean[i + 2]);
    const e3 = clean[i + 3] === '=' ? -1 : B64_CHARS.indexOf(clean[i + 3]);
    if (p < outLen) out[p++] = (e0 << 2) | (e1 >> 4);
    if (e2 !== -1 && p < outLen) out[p++] = ((e1 & 15) << 4) | (e2 >> 2);
    if (e3 !== -1 && p < outLen) out[p++] = ((e2 & 3) << 6) | e3;
  }
  return out;
}

export function utf8Encode(str: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    } else {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(out);
}

export function utf8Decode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if (b0 < 0xe0) {
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (bytes[i++] & 0x3f));
    } else if (b0 < 0xf0) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      let cp =
        ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      cp -= 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

export function isValidSupabaseUrl(rawUrl: string): boolean {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:') return false;
    if (u.username || u.password || u.port) return false;
    if (u.pathname && u.pathname !== '/') return false;
    if (u.search || u.hash) return false;
    return /^[a-z0-9-]+\.supabase\.(co|in)$/i.test(u.hostname);
  } catch {
    return false;
  }
}

export function encodeConnectHash({ url, anonKey, bucket = 'taskchat-media' }: CloudConfig): string {
  const payload = JSON.stringify({
    url: String(url || '').trim().replace(/\/+$/, ''),
    anonKey: String(anonKey || '').trim(),
    bucket: String(bucket || 'taskchat-media').trim() || 'taskchat-media',
  });
  return `#connect=${encodeURIComponent(bytesToBase64(utf8Encode(payload)))}`;
}

export function decodeConnectHash(hash: string): CloudConfig | null {
  if (!hash || typeof hash !== 'string') return null;
  const prefix = '#connect=';
  const idx = hash.indexOf(prefix);
  if (idx === -1) return null;
  const raw = hash.slice(idx + prefix.length).split('&')[0];
  if (!raw) return null;
  try {
    const json = utf8Decode(base64ToBytes(decodeURIComponent(raw)));
    const parsed = JSON.parse(json);
    if (
      !parsed ||
      typeof parsed.url !== 'string' ||
      !isValidSupabaseUrl(parsed.url) ||
      typeof parsed.anonKey !== 'string' ||
      !parsed.anonKey
    ) {
      return null;
    }
    const rawBucket = parsed.bucket == null ? '' : String(parsed.bucket).trim();
    const bucket = rawBucket || 'taskchat-media';
    if (!/^[a-z0-9._-]{1,64}$/i.test(bucket) || bucket.includes('..')) return null;
    return {
      url: parsed.url.trim().replace(/\/+$/, ''),
      anonKey: parsed.anonKey.trim(),
      bucket,
    };
  } catch {
    return null;
  }
}

export function formatBytes(bytes?: number | null): string {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function buildStorageReport(
  categories: Category[] = [],
  projects: Project[] = [],
  messages: Message[] = [],
  sizeByKey: Map<string, number> = new Map()
): StorageReport {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const projMap = new Map(projects.map((p) => [p.id, p]));

  const projBuckets = new Map<string, StorageReport['byProject'][number]>();
  for (const p of projects) {
    projBuckets.set(p.id, {
      id: p.id,
      name: p.name,
      icon: p.icon || '📁',
      color: p.color || '#10b981',
      category_id: p.category_id || null,
      totalBytes: 0,
      voiceBytes: 0,
      fileBytes: 0,
      itemCount: 0,
      doneMediaCount: 0,
    });
  }

  const catBuckets = new Map<string, StorageReport['byCategory'][number]>();
  for (const c of categories) {
    catBuckets.set(c.id, {
      id: c.id,
      name: c.name,
      icon: c.icon || '📂',
      color: c.color || '#10b981',
      totalBytes: 0,
      voiceBytes: 0,
      fileBytes: 0,
      itemCount: 0,
      projectCount: projects.filter((p) => p.category_id === c.id).length,
    });
  }
  const generalCat: StorageReport['byCategory'][number] = {
    id: '__general__',
    name: 'General (Uncategorized)',
    icon: '📥',
    color: '#64748b',
    totalBytes: 0,
    voiceBytes: 0,
    fileBytes: 0,
    itemCount: 0,
    projectCount: projects.filter((p) => !p.category_id || !catMap.has(p.category_id)).length,
  };

  let totalBytes = 0;
  let voiceBytes = 0;
  let fileBytes = 0;
  let voiceCount = 0;
  let fileCount = 0;
  const items: StorageReport['items'] = [];

  for (const m of messages) {
    const audioKey = m.audio_storage_key || null;
    const attachKey = m.attachment_storage_key || null;
    if (!audioKey && !attachKey) continue;

    const aSize = audioKey ? Number(sizeByKey.get(audioKey) || 0) : 0;
    const fSize = attachKey ? Number(sizeByKey.get(attachKey) || 0) : 0;
    const msgBytes = aSize + fSize;
    const isVoice = Boolean(audioKey);

    totalBytes += msgBytes;
    if (isVoice) {
      voiceBytes += msgBytes;
      voiceCount += 1;
    } else {
      fileBytes += msgBytes;
      fileCount += 1;
    }

    const proj = projMap.get(m.project_id);
    const pBucket = projBuckets.get(m.project_id);
    if (pBucket) {
      pBucket.totalBytes += msgBytes;
      if (isVoice) pBucket.voiceBytes += msgBytes;
      else pBucket.fileBytes += msgBytes;
      pBucket.itemCount += 1;
      if (m.status === 'done') pBucket.doneMediaCount += 1;
    }

    const cBucket =
      proj?.category_id && catBuckets.has(proj.category_id)
        ? catBuckets.get(proj.category_id)!
        : generalCat;
    cBucket.totalBytes += msgBytes;
    if (isVoice) cBucket.voiceBytes += msgBytes;
    else cBucket.fileBytes += msgBytes;
    cBucket.itemCount += 1;

    items.push({
      messageId: m.id,
      projectId: m.project_id,
      projectName: proj?.name || 'Project',
      projectIcon: proj?.icon || '📁',
      categoryId:
        proj?.category_id && catBuckets.has(proj.category_id) ? proj.category_id : '__general__',
      type: isVoice ? 'voice' : 'file',
      content: m.content || '',
      attachmentName: m.attachment_name || null,
      attachmentMime: m.attachment_mime || null,
      durationMs: m.duration_ms || 0,
      status: (m.status || 'pending') as TaskStatus,
      createdAt: m.created_at,
      storageKey: (audioKey || attachKey) as string,
      sizeBytes: msgBytes,
      audioUrl: m.audio_url || null,
      attachmentUrl: m.attachment_url || null,
    });
  }

  const byProject = [...projBuckets.values()].sort(
    (a, b) => b.totalBytes - a.totalBytes || b.itemCount - a.itemCount
  );
  const byCategory = [
    ...catBuckets.values(),
    ...(generalCat.projectCount > 0 || generalCat.itemCount > 0 ? [generalCat] : []),
  ].sort((a, b) => b.totalBytes - a.totalBytes || b.itemCount - a.itemCount);
  items.sort(
    (a, b) => b.sizeBytes - a.sizeBytes || String(b.createdAt).localeCompare(String(a.createdAt))
  );

  return {
    totalBytes,
    voiceBytes,
    fileBytes,
    voiceCount,
    fileCount,
    byCategory,
    byProject,
    items,
  };
}

export function isOfflineOrNetworkError(err: unknown): boolean {
  if (!err) return false;
  const msg = String((err as any).message || err).toLowerCase();
  const name = String((err as any).name || '');
  if (name === 'TypeError' || name === 'AbortError') {
    if (
      msg.includes('fetch') ||
      msg.includes('network') ||
      msg.includes('load failed') ||
      msg.includes('abort') ||
      msg.includes('timeout')
    ) {
      return true;
    }
  }
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('err_network') ||
    msg.includes('timed out') ||
    msg.includes('timeout')
  );
}

export function validateAttachmentFile(
  file: { name?: string; size?: number } | null | undefined,
  maxBytes: number = MAX_ATTACHMENT_BYTES
): { ok: boolean; error: string } {
  if (!file) return { ok: true, error: '' };
  const size = Number(file.size || 0);
  if (size > maxBytes) {
    return {
      ok: false,
      error: `File "${file.name || 'attachment'}" (${formatBytes(size)}) exceeds the ${formatBytes(maxBytes)} limit.`,
    };
  }
  return { ok: true, error: '' };
}

export function sanitizeSafeExt(filename?: string | null, mime?: string | null, fallbackExt = '.bin'): string {
  const rawName = String(filename || '');
  const dotIdx = rawName.lastIndexOf('.');
  if (dotIdx !== -1) {
    const candidate = rawName.slice(dotIdx).toLowerCase();
    if (/^\.[a-z0-9]{1,8}$/.test(candidate)) return candidate;
  }
  const map: Record<string, string> = {
    'audio/mp4': '.m4a',
    'audio/x-m4a': '.m4a',
    'audio/aac': '.aac',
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

const UNSAFE_INLINE_MIMES = new Set([
  'image/svg+xml',
  'image/svg',
  'text/html',
  'text/xml',
  'application/xml',
  'application/xhtml+xml',
  'text/javascript',
  'application/javascript',
  'application/x-javascript',
]);

const UNSAFE_INLINE_EXTS = new Set([
  '.svg',
  '.svgz',
  '.html',
  '.htm',
  '.xhtml',
  '.shtml',
  '.xml',
  '.xsl',
  '.xslt',
  '.mhtml',
  '.mht',
  '.js',
  '.mjs',
]);

export function sanitizeUploadContentType(mime?: string | null, ext = ''): string {
  const cleanMime = String(mime || '').split(';')[0].trim().toLowerCase();
  const cleanExt = String(ext || '').trim().toLowerCase();
  if (!cleanMime || UNSAFE_INLINE_MIMES.has(cleanMime) || UNSAFE_INLINE_EXTS.has(cleanExt)) {
    return 'application/octet-stream';
  }
  return cleanMime;
}

export function isImageAttachment(mime?: string | null, name?: string | null): boolean {
  const m = String(mime || '').toLowerCase();
  const n = String(name || '').toLowerCase();
  if (m.includes('svg') || n.endsWith('.svg')) return false;
  return m.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(n);
}

export function formatSharedText(payload?: { subject?: string; text?: string } | null): string {
  const subject = String(payload?.subject || '').trim();
  const text = String(payload?.text || '').trim();
  if (!subject && !text) return '';
  if (!subject) return text;
  if (!text) return subject;
  if (text.toLowerCase().includes(subject.toLowerCase())) return text;
  return `${subject}\n${text}`;
}

export function messageIdToNotificationId(messageId: string): number {
  const str = String(messageId || '');
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (Math.abs(h) % 2147483645) + 1;
}

export function formatFormatTimeFallback(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}

export function formatProjectSubtitle(p: Project): string {
  if (!p.last_message) return p.description || 'No tasks yet — tap to start';
  if (p.last_message.type === 'voice') {
    const s = Math.max(0, Math.round((p.last_message.duration_ms || 0) / 1000));
    const dur = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    return p.last_message.content
      ? `🎤 ${dur} · ${p.last_message.content}`
      : `🎤 Voice note (${dur})`;
  }
  if (p.last_message.type === 'file') {
    return `📎 ${p.last_message.attachment_name || 'Attachment'}${
      p.last_message.content ? ` · ${p.last_message.content}` : ''
    }`;
  }
  return p.last_message.content;
}

export function withTimeout<T>(promise: Promise<T>, ms = 9000, message = 'Request timed out'): Promise<T> {
  if (!Number.isFinite(ms) || ms <= 0) return promise;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    Promise.resolve(promise).then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export function extractSupabaseDashboardLinks(config: CloudConfig | null) {
  if (!config?.url) return null;
  const m = config.url.match(/^https:\/\/([a-z0-9-]+)\.supabase\.(co|in)/i);
  const ref = m ? m[1] : '';
  const tld = m ? m[2] : 'co';
  const bucket = config.bucket || 'taskchat-media';
  return {
    sqlEditor: ref ? `https://supabase.com/dashboard/project/${ref}/sql/new` : 'https://supabase.com/dashboard',
    apiKeys: ref ? `https://supabase.com/dashboard/project/${ref}/settings/api` : 'https://supabase.com/dashboard',
    storage: ref
      ? `https://supabase.com/dashboard/project/${ref}/storage/buckets/${bucket}`
      : 'https://supabase.com/dashboard',
    tableEditor: ref
      ? `https://supabase.com/dashboard/project/${ref}/editor`
      : 'https://supabase.com/dashboard',
    projectHost: ref ? `https://${ref}.supabase.${tld}` : config.url,
  };
}
