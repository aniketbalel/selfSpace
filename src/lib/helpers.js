export const BUILTIN_STICKERS = [
  { id: 'priority', emoji: '🔥', label: 'Priority', color: '#ef4444', is_builtin: true },
  { id: 'important', emoji: '⭐', label: 'Important', color: '#f59e0b', is_builtin: true },
  { id: 'bug', emoji: '🐛', label: 'Bug', color: '#ec4899', is_builtin: true },
  { id: 'idea', emoji: '💡', label: 'Idea', color: '#eab308', is_builtin: true },
  { id: 'call', emoji: '📞', label: 'Follow-up', color: '#06b6d4', is_builtin: true },
  { id: 'review', emoji: '👀', label: 'Review', color: '#8b5cf6', is_builtin: true },
  { id: 'goal', emoji: '🎯', label: 'Goal', color: '#10b981', is_builtin: true },
  { id: 'thumbsup', emoji: '👍', label: 'Approved', color: '#3b82f6', is_builtin: true },
  { id: 'shipped', emoji: '🎉', label: 'Shipped', color: '#22c55e', is_builtin: true },
];

export const VALID_STATUSES = new Set([
  'pending',
  'working',
  'done',
  'due',
  'later',
  'not_happened',
  'note',
]);

export function localTodayDateStr(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function safeJsonArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function computeProjectStats(projects = [], messages = [], todayStr = localTodayDateStr()) {
  const byProject = new Map();
  for (const m of messages) {
    if (!byProject.has(m.project_id)) byProject.set(m.project_id, []);
    byProject.get(m.project_id).push(m);
  }

  return [...projects]
    .map((p) => {
      const list = byProject.get(p.id) || [];
      let totalTasks = 0;
      let doneCount = 0;
      let pendingCount = 0;
      let dueCount = 0;
      let voiceCount = 0;
      let lastMessage = null;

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
        if (
          !lastMessage ||
          String(m.created_at) > String(lastMessage.created_at)
        ) {
          lastMessage = m;
        }
      }

      return {
        ...p,
        is_pinned: Boolean(p.is_pinned),
        is_archived: Boolean(p.is_archived),
        total_tasks: totalTasks,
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
  messages = [],
  { status = 'all', type = '', pinned = false, starred = false, q = '' } = {}
) {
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

export function computeSmartViewMessages(view, projects = [], messages = [], q = '') {
  const activeProjMap = new Map(
    projects.filter((p) => !p.is_archived).map((p) => [p.id, p])
  );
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

export function findDueReminders(messages = [], nowMs = Date.now()) {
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
} = {}) {
  if (connected) return null;
  if (!seenWelcome) return 'welcome';
  if (lastPromptDate !== todayStr) return 'daily';
  return null;
}

function toBase64Utf8(str) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(str, 'utf8').toString('base64');
  }
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64Utf8(b64) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(b64, 'base64').toString('utf8');
  }
  const binary = atob(b64);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeConnectHash({ url, anonKey, bucket = 'taskchat-media' }) {
  const payload = JSON.stringify({
    url: String(url || '').trim().replace(/\/+$/, ''),
    anonKey: String(anonKey || '').trim(),
    bucket: String(bucket || 'taskchat-media').trim() || 'taskchat-media',
  });
  return `#connect=${encodeURIComponent(toBase64Utf8(payload))}`;
}

export function isValidSupabaseUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return host.endsWith('.supabase.co') || host.endsWith('.supabase.in');
  } catch {
    return false;
  }
}

export function decodeConnectHash(hash) {
  if (!hash || typeof hash !== 'string') return null;
  const prefix = '#connect=';
  const idx = hash.indexOf(prefix);
  if (idx === -1) return null;
  const raw = hash.slice(idx + prefix.length).split('&')[0];
  if (!raw) return null;
  try {
    const json = fromBase64Utf8(decodeURIComponent(raw));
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
    return {
      url: parsed.url.trim().replace(/\/+$/, ''),
      anonKey: parsed.anonKey.trim(),
      bucket: String(parsed.bucket || 'taskchat-media').trim() || 'taskchat-media',
    };
  } catch {
    return null;
  }
}

export function formatBytes(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function buildStorageReport(
  categories = [],
  projects = [],
  messages = [],
  sizeByKey = new Map()
) {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const projMap = new Map(projects.map((p) => [p.id, p]));

  const projBuckets = new Map();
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

  const catBuckets = new Map();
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
  const generalCat = {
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
  const items = [];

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
        ? catBuckets.get(proj.category_id)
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
      categoryId: proj?.category_id && catBuckets.has(proj.category_id) ? proj.category_id : '__general__',
      type: isVoice ? 'voice' : 'file',
      content: m.content || '',
      attachmentName: m.attachment_name || null,
      attachmentMime: m.attachment_mime || null,
      durationMs: m.duration_ms || 0,
      status: m.status || 'pending',
      createdAt: m.created_at,
      storageKey: audioKey || attachKey,
      sizeBytes: msgBytes,
      audioUrl: m.audio_url || null,
      attachmentUrl: m.attachment_url || null,
    });
  }

  const byProject = [...projBuckets.values()].sort(
    (a, b) => b.totalBytes - a.totalBytes || b.itemCount - a.itemCount
  );
  const byCategory = [...catBuckets.values(), ...(generalCat.projectCount > 0 || generalCat.itemCount > 0 ? [generalCat] : [])].sort(
    (a, b) => b.totalBytes - a.totalBytes || b.itemCount - a.itemCount
  );
  items.sort((a, b) => b.sizeBytes - a.sizeBytes || String(b.createdAt).localeCompare(String(a.createdAt)));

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

export function isOfflineOrNetworkError(err, isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true) {
  if (!isOnline) return true;
  if (!err) return false;
  const msg = String(err.message || err).toLowerCase();
  const name = String(err.name || '');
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

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024; // 25 MB

export function validateAttachmentFile(file, maxBytes = MAX_ATTACHMENT_BYTES) {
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

export function sanitizeSafeExt(filename, mime, fallbackExt = '.bin') {
  const rawName = String(filename || '');
  const dotIdx = rawName.lastIndexOf('.');
  if (dotIdx !== -1) {
    const candidate = rawName.slice(dotIdx).toLowerCase();
    if (/^\.[a-z0-9]{1,8}$/.test(candidate)) {
      return candidate;
    }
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

const UNSAFE_INLINE_MIMES = new Set([
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'text/javascript',
  'application/javascript',
  'application/x-javascript',
]);

const UNSAFE_INLINE_EXTS = new Set(['.svg', '.html', '.htm', '.xhtml', '.js', '.mjs']);

export function sanitizeUploadContentType(mime, ext = '') {
  const cleanMime = String(mime || '').split(';')[0].trim().toLowerCase();
  const cleanExt = String(ext || '').trim().toLowerCase();
  if (!cleanMime || UNSAFE_INLINE_MIMES.has(cleanMime) || UNSAFE_INLINE_EXTS.has(cleanExt)) {
    return 'application/octet-stream';
  }
  return cleanMime;
}

const DATE_LIKE_RE = /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}$|^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/;
const TOKEN_RE =
  /((?:https?:\/\/|www\.)[^\s<>"'`]+)|((?<![\w/.+-])(?:\+?\d[\d\s()-]{5,}\d)(?![\w/]))/gi;

function trimTrailingUrlPunct(raw) {
  let url = raw;
  let trail = '';
  while (url.length > 0) {
    const ch = url[url.length - 1];
    if (/[.,;:!?'"}\]]/.test(ch)) {
      trail = ch + trail;
      url = url.slice(0, -1);
    } else if (ch === ')') {
      const opens = (url.match(/\(/g) || []).length;
      const closes = (url.match(/\)/g) || []).length;
      if (closes > opens) {
        trail = ch + trail;
        url = url.slice(0, -1);
      } else {
        break;
      }
    } else {
      break;
    }
  }
  return { url, trail };
}

export function tokenizeTaskContent(text) {
  const input = String(text || '');
  if (!input) return [];

  const tokens = [];
  let lastIdx = 0;
  TOKEN_RE.lastIndex = 0;

  let match;
  while ((match = TOKEN_RE.exec(input)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ type: 'text', value: input.slice(lastIdx, match.index) });
    }

    const urlMatch = match[1];
    const phoneMatch = match[2];

    if (urlMatch) {
      const { url, trail } = trimTrailingUrlPunct(urlMatch);
      const candidateHref = /^www\./i.test(url) ? `https://${url}` : url;
      let validHref = '';
      try {
        const parsed = new URL(candidateHref);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          validHref = parsed.href;
        }
      } catch {
        validHref = '';
      }

      if (validHref && url) {
        tokens.push({ type: 'url', value: url, href: validHref });
        if (trail) tokens.push({ type: 'text', value: trail });
      } else {
        tokens.push({ type: 'text', value: urlMatch });
      }
    } else if (phoneMatch) {
      const trimmed = phoneMatch.trim();
      const digits = trimmed.replace(/\D/g, '');
      const isDateLike = DATE_LIKE_RE.test(trimmed);
      if (!isDateLike && digits.length >= 7 && digits.length <= 15) {
        const hasPlus = trimmed.startsWith('+');
        const waDigits = hasPlus
          ? digits
          : digits.length === 10
            ? `91${digits}`
            : digits.length === 11 && digits.startsWith('0')
              ? `91${digits.slice(1)}`
              : digits;
        tokens.push({
          type: 'phone',
          value: phoneMatch,
          href: `tel:${hasPlus ? '+' : ''}${digits}`,
          waHref: `https://wa.me/${waDigits}`,
        });
      } else {
        tokens.push({ type: 'text', value: phoneMatch });
      }
    }

    lastIdx = TOKEN_RE.lastIndex;
  }

  if (lastIdx < input.length) {
    tokens.push({ type: 'text', value: input.slice(lastIdx) });
  }
  return tokens;
}
