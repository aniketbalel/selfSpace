import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  BUILTIN_STICKERS,
  MAX_ATTACHMENT_BYTES,
  buildStorageReport,
  computeProjectStats,
  computeSmartViewMessages,
  decodeConnectHash,
  encodeConnectHash,
  filterProjectMessages,
  findDueReminders,
  formatBytes,
  isOfflineOrNetworkError,
  isValidSupabaseUrl,
  sanitizeSafeExt,
  sanitizeUploadContentType,
  shouldShowDailyCloudPrompt,
  validateAttachmentFile,
} from '../src/lib/helpers.js';
import {
  APP_PREFS_ID,
  computeWallpaperLayers,
  isSafeWallpaperStorageKey,
  isSafeWallpaperUrl,
  normalizeWallpaperPrefs,
  parseAppPrefsRow,
  serializeAppPrefsRow,
} from '../src/lib/wallpapers.js';
import { formatSharedText } from '../src/lib/shareTarget.js';
import { sanitizeSnapshotForCache } from '../src/lib/cloudCache.js';
import {
  computeSessionFingerprint,
  decryptBlobRecord,
  decryptJsonValue,
  deriveEncryptionKey,
  deriveFallbackHash,
  encryptBlobRecord,
  encryptJsonValue,
  generateHexSalt,
  hashPassword,
  verifyPassword,
} from '../src/lib/passwordCrypto.js';
import { PERSONAL_SUPABASE_SQL } from '../src/lib/supabaseSchema.js';
import { DICTATION_LANGS, transliterateToRoman } from '../src/lib/transliterate.js';
import { isCompressibleImage, isHeicFile, replaceFileExt } from '../src/lib/imageCompress.js';
import {
  buildNativeReminderPlan,
  isNativeApp,
  messageIdToNotificationId,
} from '../src/lib/reminders.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('1. Personal Supabase SQL matches schema file and defines all 5 tables + voice bucket', () => {
  const sqlFile = fs.readFileSync(
    path.resolve(__dirname, '..', 'supabase', 'personal-schema.sql'),
    'utf8'
  );
  assert.equal(PERSONAL_SUPABASE_SQL.trim(), sqlFile.trim());
  for (const table of [
    'app_auth',
    'categories',
    'projects',
    'stickers',
    'messages',
    'message_reactions',
  ]) {
    assert.ok(PERSONAL_SUPABASE_SQL.includes(`CREATE TABLE IF NOT EXISTS ${table}`));
  }
  assert.ok(PERSONAL_SUPABASE_SQL.includes("'taskchat-media'"));
  assert.ok(PERSONAL_SUPABASE_SQL.includes('taskchat_media_all'));
  assert.equal(BUILTIN_STICKERS.length, 9);
});

test('2. computeProjectStats aggregates active, done, due, voice counts and last_message', () => {
  const projects = [
    { id: 'p1', name: 'Project A', is_pinned: false, sort_order: 1, updated_at: '2026-12-14T10:00:00Z' },
    { id: 'p2', name: 'Quick Inbox', is_pinned: true, sort_order: 0, updated_at: '2026-12-14T09:00:00Z' },
  ];
  const messages = [
    { id: 'm1', project_id: 'p1', type: 'text', content: 'Task 1', status: 'done', created_at: '2026-12-14T08:00:00Z' },
    { id: 'm2', project_id: 'p1', type: 'voice', content: 'Voice 1', duration_ms: 3500, status: 'due', created_at: '2026-12-14T09:00:00Z' },
    { id: 'm3', project_id: 'p1', type: 'text', content: 'Just a note', status: 'note', created_at: '2026-12-14T09:30:00Z' },
  ];

  const stats = computeProjectStats(projects, messages, '2026-12-14');
  // Pinned project comes first
  assert.equal(stats[0].id, 'p2');
  const p1 = stats.find((p) => p.id === 'p1');
  assert.equal(p1.total_tasks, 2); // note excluded
  assert.equal(p1.done_count, 1);
  assert.equal(p1.pending_count, 1);
  assert.equal(p1.due_count, 1);
  assert.equal(p1.voice_count, 1);
  assert.equal(p1.last_message.id, 'm3');
});

test('3. filterProjectMessages & computeSmartViewMessages handle status, voice, reminders, and search', () => {
  const projects = [
    { id: 'p1', name: 'Alpha', icon: '🚀', is_archived: false },
    { id: 'p2', name: 'Old', icon: '📁', is_archived: true },
  ];
  const messages = [
    {
      id: 'm1',
      project_id: 'p1',
      type: 'text',
      content: 'Call supplier',
      status: 'pending',
      remind_at: '2026-12-15T09:00:00.000Z',
      reactions: [{ id: 'priority', label: 'Priority' }],
      created_at: '2026-12-14T08:00:00Z',
    },
    {
      id: 'm2',
      project_id: 'p1',
      type: 'voice',
      content: 'Design review',
      status: 'done',
      is_pinned: true,
      reactions: [],
      created_at: '2026-12-14T09:00:00Z',
    },
    {
      id: 'm3',
      project_id: 'p2',
      type: 'text',
      content: 'Archived item',
      status: 'pending',
      remind_at: '2026-12-15T09:00:00.000Z',
      created_at: '2026-12-14T10:00:00Z',
    },
  ];

  assert.equal(filterProjectMessages(messages, { status: 'active' }).length, 2);
  assert.equal(filterProjectMessages(messages, { type: 'voice' }).length, 1);
  assert.equal(filterProjectMessages(messages, { q: 'priority' }).length, 1);

  const smartPending = computeSmartViewMessages('pending', projects, messages);
  assert.equal(smartPending.length, 1);
  assert.equal(smartPending[0].id, 'm1');

  const smartReminders = computeSmartViewMessages('reminders', projects, messages);
  assert.equal(smartReminders.length, 1);
  assert.equal(smartReminders[0].id, 'm1');

  const smartVoice = computeSmartViewMessages('voice', projects, messages);
  assert.equal(smartVoice.length, 1);
  assert.equal(smartVoice[0].id, 'm2');

  const smartSearch = computeSmartViewMessages('search', projects, messages, 'supplier');
  assert.equal(smartSearch.length, 1);
});

test('4. QR pairing hash encodes and decodes safely and rejects invalid hashes', () => {
  const hash = encodeConnectHash({
    url: 'https://abcdefg.supabase.co/',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
    bucket: 'taskchat-media',
  });
  assert.ok(hash.startsWith('#connect='));
  const decoded = decodeConnectHash(hash);
  assert.deepEqual(decoded, {
    url: 'https://abcdefg.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
    bucket: 'taskchat-media',
  });

  assert.equal(decodeConnectHash('#connect=not-valid'), null);
  assert.equal(decodeConnectHash('#other=123'), null);
});

test('5. First-time & daily cloud prompt logic behaves accurately', () => {
  assert.equal(
    shouldShowDailyCloudPrompt({ connected: false, seenWelcome: false, lastPromptDate: '', todayStr: '2026-12-14' }),
    'welcome'
  );
  assert.equal(
    shouldShowDailyCloudPrompt({ connected: false, seenWelcome: true, lastPromptDate: '2026-12-14', todayStr: '2026-12-14' }),
    null
  );
  assert.equal(
    shouldShowDailyCloudPrompt({ connected: false, seenWelcome: true, lastPromptDate: '2026-12-13', todayStr: '2026-12-14' }),
    'daily'
  );
  assert.equal(
    shouldShowDailyCloudPrompt({ connected: true, seenWelcome: false, lastPromptDate: '', todayStr: '2026-12-14' }),
    null
  );
});

test('6. findDueReminders triggers only active, un-dismissed due reminders', () => {
  const now = new Date('2026-12-14T18:00:00.000Z').getTime();
  const list = [
    { id: 'due1', status: 'pending', remind_at: '2026-12-14T17:55:00.000Z', reminded_at: null },
    { id: 'done1', status: 'done', remind_at: '2026-12-14T17:50:00.000Z', reminded_at: null },
    { id: 'dismissed1', status: 'pending', remind_at: '2026-12-14T17:50:00.000Z', reminded_at: '2026-12-14T17:52:00.000Z' },
    { id: 'future1', status: 'pending', remind_at: '2026-12-14T19:00:00.000Z', reminded_at: null },
  ];
  const due = findDueReminders(list, now);
  assert.equal(due.length, 1);
  assert.equal(due[0].id, 'due1');
});

test('7. Prisma base schema defines all 6 PostgreSQL models mapped to exact tables', () => {
  const prismaPath = path.resolve(__dirname, '..', 'prisma', 'schema.prisma');
  const prismaSchema = fs.readFileSync(prismaPath, 'utf8');

  for (const [model, table] of [
    ['AppAuth', 'app_auth'],
    ['Category', 'categories'],
    ['Project', 'projects'],
    ['Sticker', 'stickers'],
    ['Message', 'messages'],
    ['MessageReaction', 'message_reactions'],
  ]) {
    assert.ok(prismaSchema.includes(`model ${model}`), `Missing model ${model}`);
    assert.ok(prismaSchema.includes(`@@map("${table}")`), `Missing @@map("${table}")`);
  }
});

test('8. Password hashing & verification (PBKDF2-SHA256 and pure-JS fallback) work securely', async () => {
  const hash1 = await hashPassword('OldPass123');
  const hash2 = await hashPassword('OldPass123');
  assert.ok(hash1.startsWith('pbkdf2_sha256$120000$'));
  assert.notEqual(hash1, hash2); // unique random salt per hash

  assert.equal(await verifyPassword('OldPass123', hash1), true);
  assert.equal(await verifyPassword('WrongPass', hash1), false);
  assert.equal(await verifyPassword('OldPass123', 'malformed'), false);

  // Pure-JS fallback path for non-HTTPS LAN browsers
  const fb = deriveFallbackHash('MySecret', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), 500);
  assert.ok(fb.startsWith('sha256_iter$500$'));
  assert.equal(await verifyPassword('MySecret', fb), true);
  assert.equal(await verifyPassword('Other', fb), false);

  // Changing password changes session fingerprint
  const fp1 = await computeSessionFingerprint(hash1);
  const fp2 = await computeSessionFingerprint(hash2);
  assert.notEqual(fp1, fp2);
});

test('9. transliterateToRoman converts Hindi (Devanagari) & Bengali to readable English letters', () => {
  const hi = transliterateToRoman('कल काम करना है 10 बजे');
  assert.equal(hi, 'kal kaam karanaa hai 10 baje');

  const bn = transliterateToRoman('আমি কাল কাজ করব');
  assert.ok(/^[a-z\s]+$/i.test(bn), `Expected pure Latin letters, got: ${bn}`);

  // Preserves English text untouched
  assert.equal(transliterateToRoman('Call client at 5 PM'), 'Call client at 5 PM');
});

test('10. AES-256-GCM local encryption protects records and blobs with password key', async () => {
  const salt = generateHexSalt(16);
  const key = await deriveEncryptionKey('SecretPass123', salt);
  const wrongKey = await deriveEncryptionKey('WrongPass999', salt);

  const plainTask = { id: 'm1', content: 'Private salary note', status: 'pending' };
  const sealed = await encryptJsonValue(key, plainTask);
  assert.equal(sealed.__enc, true);
  assert.equal(sealed.id, 'm1');
  assert.equal(sealed.content, undefined);

  const decrypted = await decryptJsonValue(key, sealed);
  assert.deepEqual(decrypted, plainTask);

  await assert.rejects(() => decryptJsonValue(wrongKey, sealed));

  const blobRec = { id: 'audio/1', mime: 'audio/webm', blob: new Blob(['hello-audio'], { type: 'audio/webm' }) };
  const sealedBlob = await encryptBlobRecord(key, blobRec);
  assert.equal(sealedBlob.__enc, true);
  const decBlob = await decryptBlobRecord(key, sealedBlob);
  assert.equal(await decBlob.blob.text(), 'hello-audio');
  await assert.rejects(() => decryptBlobRecord(wrongKey, sealedBlob));
});

test('11. formatBytes and buildStorageReport group media by category, project, and size', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.00 MB');

  const categories = [
    { id: 'c1', name: 'Work', icon: '💼', color: '#10b981' },
    { id: 'c2', name: 'Personal', icon: '🏠', color: '#38bdf8' },
  ];
  const projects = [
    { id: 'p1', name: 'Alpha', icon: '🚀', color: '#10b981', category_id: 'c1' },
    { id: 'p2', name: 'Home', icon: '🏡', color: '#38bdf8', category_id: 'c2' },
  ];
  const messages = [
    {
      id: 'm1',
      project_id: 'p1',
      type: 'voice',
      content: 'Voice 1',
      audio_storage_key: 'audio/p1/1.webm',
      duration_ms: 4000,
      status: 'done',
      created_at: '2026-01-01T10:00:00Z',
    },
    {
      id: 'm2',
      project_id: 'p1',
      type: 'file',
      content: 'Spec PDF',
      attachment_storage_key: 'files/p1/spec.pdf',
      attachment_name: 'spec.pdf',
      attachment_mime: 'application/pdf',
      status: 'pending',
      created_at: '2026-01-01T11:00:00Z',
    },
    {
      id: 'm3',
      project_id: 'p2',
      type: 'voice',
      content: 'Groceries',
      audio_storage_key: 'audio/p2/2.webm',
      duration_ms: 2000,
      status: 'done',
      created_at: '2026-01-01T12:00:00Z',
    },
    {
      id: 'm4',
      project_id: 'p2',
      type: 'text',
      content: 'Text only task (ignored in media report)',
      status: 'pending',
      created_at: '2026-01-01T13:00:00Z',
    },
  ];
  const sizeByKey = new Map([
    ['audio/p1/1.webm', 12000],
    ['files/p1/spec.pdf', 50000],
    ['audio/p2/2.webm', 5000],
  ]);

  const report = buildStorageReport(categories, projects, messages, sizeByKey);
  assert.equal(report.totalBytes, 67000);
  assert.equal(report.voiceBytes, 17000);
  assert.equal(report.fileBytes, 50000);
  assert.equal(report.voiceCount, 2);
  assert.equal(report.fileCount, 1);

  assert.equal(report.items.length, 3);
  assert.equal(report.items[0].messageId, 'm2');
  assert.equal(report.items[1].messageId, 'm1');
  assert.equal(report.items[2].messageId, 'm3');

  assert.equal(report.byProject[0].id, 'p1');
  assert.equal(report.byProject[0].totalBytes, 62000);
  assert.equal(report.byProject[0].doneMediaCount, 1);
  assert.equal(report.byCategory[0].id, 'c1');
  assert.equal(report.byCategory[0].totalBytes, 62000);
});

test('12. isOfflineOrNetworkError detects offline/network failures without catching auth errors', () => {
  assert.equal(isOfflineOrNetworkError(null, false), true);
  assert.equal(isOfflineOrNetworkError(new TypeError('Failed to fetch'), true), true);
  assert.equal(isOfflineOrNetworkError(new Error('NetworkError when attempting to fetch resource'), true), true);
  assert.equal(isOfflineOrNetworkError(new Error('Request timed out'), true), true);
  assert.equal(isOfflineOrNetworkError(new Error('401 Unauthorized: Invalid API key'), true), false);
  assert.equal(isOfflineOrNetworkError(new Error('new row violates row-level security policy'), true), false);
});

test('13. Upload sanitization blocks executable SVG/HTML/XML MIME types and oversized files', () => {
  assert.equal(sanitizeSafeExt('bad/path/logo.svg', 'image/svg+xml', '.bin'), '.svg');
  assert.equal(sanitizeSafeExt('weird.ext<>?', 'application/pdf', '.bin'), '.pdf');
  assert.equal(sanitizeSafeExt('weird.ext<>?', 'application/octet-stream', '.bin'), '.bin');
  assert.equal(sanitizeUploadContentType('image/svg+xml', '.svg'), 'application/octet-stream');
  assert.equal(sanitizeUploadContentType('image/svg', '.svgz'), 'application/octet-stream');
  assert.equal(sanitizeUploadContentType('text/html', '.html'), 'application/octet-stream');
  assert.equal(sanitizeUploadContentType('text/xml', '.xml'), 'application/octet-stream');
  assert.equal(sanitizeUploadContentType('application/xml', '.xml'), 'application/octet-stream');
  assert.equal(sanitizeUploadContentType('application/octet-stream', '.svgz'), 'application/octet-stream');
  assert.equal(sanitizeUploadContentType('text/plain', '.xml'), 'application/octet-stream');
  assert.equal(sanitizeUploadContentType('text/plain', '.xsl'), 'application/octet-stream');
  assert.equal(sanitizeUploadContentType('text/plain', '.xslt'), 'application/octet-stream');
  assert.equal(sanitizeUploadContentType('text/plain', '.mhtml'), 'application/octet-stream');
  assert.equal(sanitizeUploadContentType('text/plain', '.mht'), 'application/octet-stream');
  assert.equal(sanitizeUploadContentType('text/plain', '.shtml'), 'application/octet-stream');
  assert.equal(sanitizeUploadContentType('image/png', '.png'), 'image/png');

  assert.equal(validateAttachmentFile({ name: 'small.pdf', size: 1024 }).ok, true);
  const big = validateAttachmentFile({ name: 'huge.zip', size: MAX_ATTACHMENT_BYTES + 1 });
  assert.equal(big.ok, false);
});

test('14. Supabase URL and pairing hash enforce strict host/path and bucket validation', () => {
  assert.equal(isValidSupabaseUrl('https://abc123.supabase.co'), true);
  assert.equal(isValidSupabaseUrl('https://abc-123.supabase.in/'), true);
  assert.equal(isValidSupabaseUrl('http://abc123.supabase.co'), false);
  assert.equal(isValidSupabaseUrl('https://evil.example.com'), false);
  assert.equal(isValidSupabaseUrl('https://user:pass@abc123.supabase.co'), false);
  assert.equal(isValidSupabaseUrl('https://abc123.supabase.co:8443'), false);
  assert.equal(isValidSupabaseUrl('https://abc123.supabase.co/rest/v1'), false);
  assert.equal(isValidSupabaseUrl('https://abc123.supabase.co/?x=1'), false);
  assert.equal(isValidSupabaseUrl('https://abc123.supabase.co/#frag'), false);
  assert.equal(isValidSupabaseUrl('https://nested.sub.supabase.co'), false);

  const evilHash = encodeConnectHash({
    url: 'https://evil.example.com',
    anonKey: 'fake-key',
    bucket: 'taskchat-media',
  });
  assert.equal(decodeConnectHash(evilHash), null);

  const validBucketHash = encodeConnectHash({
    url: 'https://abc123.supabase.co',
    anonKey: 'valid-anon-key',
    bucket: 'custom_bucket-1.0',
  });
  assert.equal(decodeConnectHash(validBucketHash)?.bucket, 'custom_bucket-1.0');

  const emptyBucketHash = encodeConnectHash({
    url: 'https://abc123.supabase.co',
    anonKey: 'valid-anon-key',
    bucket: '',
  });
  assert.equal(decodeConnectHash(emptyBucketHash)?.bucket, 'taskchat-media');

  for (const badBucket of ['../secret', 'bad/bucket', 'has space', 'bad?query', 'a'.repeat(65)]) {
    const badHash = encodeConnectHash({
      url: 'https://abc123.supabase.co',
      anonKey: 'valid-anon-key',
      bucket: badBucket,
    });
    assert.equal(decodeConnectHash(badHash), null, `Expected bucket "${badBucket}" to be rejected`);
  }
});

test('15. DICTATION_LANGS defaults to en-IN and supports English, Hindi & Bengali only', () => {
  assert.equal(DICTATION_LANGS[0]?.id, 'en-IN');
  assert.ok(DICTATION_LANGS.some((l) => l.id === 'hi-roman' && l.romanize));
  assert.ok(DICTATION_LANGS.some((l) => l.id === 'bn-roman' && l.romanize));
  assert.equal(DICTATION_LANGS.some((l) => l.id.startsWith('or-')), false);
});

test('16. imageCompress detects HEIC/HEIF, compressible images, and skips SVG/GIF/PDF', () => {
  assert.equal(isHeicFile('20261215_160317.heic', ''), true);
  assert.equal(isHeicFile('photo.jpg', 'image/heif'), true);
  assert.equal(isHeicFile('photo.jpg', 'image/jpeg'), false);

  assert.equal(isCompressibleImage({ name: '20261215_160317.heic', type: '' }), true);
  assert.equal(isCompressibleImage({ name: 'pic.png', type: 'image/png' }), true);
  assert.equal(isCompressibleImage({ name: 'anim.gif', type: 'image/gif' }), false);
  assert.equal(isCompressibleImage({ name: 'icon.svg', type: 'image/svg+xml' }), false);
  assert.equal(isCompressibleImage({ name: 'doc.pdf', type: 'application/pdf' }), false);

  assert.equal(replaceFileExt('20261215_160317.heic', '.webp'), '20261215_160317.webp');
  assert.equal(replaceFileExt('photo', '.jpg'), 'photo.jpg');
});

test('17. Native reminder planning & ID hashing work cleanly outside native Android', () => {
  assert.equal(isNativeApp(), false);

  const id1 = messageIdToNotificationId('msg-alpha');
  const id2 = messageIdToNotificationId('msg-beta');
  assert.equal(id1, messageIdToNotificationId('msg-alpha'));
  assert.ok(Number.isInteger(id1) && id1 >= 1 && id1 <= 2147483646);
  assert.notEqual(id1, id2);

  const now = Date.parse('2026-12-16T10:00:00.000Z');
  const msgs = [
    {
      id: 'm1',
      project_id: 'p1',
      project_name: 'Office',
      content: 'Call client',
      status: 'pending',
      remind_at: '2026-12-16T10:15:00.000Z',
    },
    {
      id: 'm2',
      project_id: 'p1',
      content: 'Already done',
      status: 'done',
      remind_at: '2026-12-16T10:20:00.000Z',
    },
    {
      id: 'm3',
      project_id: 'p1',
      content: 'Already dismissed',
      status: 'pending',
      remind_at: '2026-12-16T10:25:00.000Z',
      reminded_at: '2026-12-16T10:00:00.000Z',
    },
    {
      id: 'm4',
      project_id: 'p1',
      content: 'Past reminder',
      status: 'pending',
      remind_at: '2026-12-16T09:50:00.000Z',
    },
    {
      id: 'm5',
      project_id: 'p1',
      project_name: 'Office',
      content: 'Quiet in-app reminder',
      status: 'pending',
      remind_at: '2026-12-16T10:30:00.000Z',
    },
  ];

  const notifyPlan = buildNativeReminderPlan(msgs, now, { m1: 'notification', m5: 'in_app' });
  assert.equal(notifyPlan.length, 1);
  assert.equal(notifyPlan[0].messageId, 'm1');
  assert.equal(notifyPlan[0].remindType, 'notification');
  assert.equal(notifyPlan[0].title, 'SelfSpace Reminder — Office');
  assert.equal(notifyPlan[0].body, 'Call client');

  const alarmPlan = buildNativeReminderPlan(msgs, now, { m1: 'alarm', m5: 'in_app' });
  assert.equal(alarmPlan.length, 1);
  assert.equal(alarmPlan[0].remindType, 'alarm');
  assert.equal(alarmPlan[0].title, 'SelfSpace Alarm — Office');
});

test('18. Wallpaper preferences serialize/parse safely and compute darken/lighten scrims', () => {
  const row = serializeAppPrefsRow({
    theme: 'light',
    kind: 'custom',
    storageKey: 'wallpapers/w1.webp',
    customUrl: 'blob:local-only',
    dim: -0.45,
  });
  assert.equal(row.id, APP_PREFS_ID);
  const parsed = parseAppPrefsRow(row);
  assert.equal(parsed.theme, 'light');
  assert.equal(parsed.kind, 'custom');
  assert.equal(parsed.storageKey, 'wallpapers/w1.webp');
  assert.equal(parsed.customUrl, null);
  assert.equal(parsed.dim, -0.45);

  const validSupabaseBg =
    'https://abc123.supabase.co/storage/v1/object/public/taskchat-media/wallpapers/w1.webp';
  const customLayers = computeWallpaperLayers({ ...parsed, customUrl: validSupabaseBg }, 'light');
  assert.equal(customLayers.useDefaultPattern, false);
  assert.ok(customLayers.backgroundStyle.backgroundImage.includes(validSupabaseBg));
  assert.equal(customLayers.scrimStyle.backgroundColor, 'rgba(11, 20, 26, 0.45)');

  const blobLayers = computeWallpaperLayers(
    { kind: 'custom', storageKey: 'wallpapers/w2.webp', customUrl: 'blob:https://app.local/1234' },
    'dark'
  );
  assert.equal(blobLayers.useDefaultPattern, false);
  assert.ok(blobLayers.backgroundStyle.backgroundImage.includes('blob:https://app.local/1234'));

  const lightLayers = computeWallpaperLayers({ kind: 'preset', presetId: 'deep-forest', dim: 0.4 }, 'dark');
  assert.equal(lightLayers.useDefaultPattern, false);
  assert.equal(lightLayers.scrimStyle.backgroundColor, 'rgba(248, 250, 252, 0.4)');

  assert.equal(normalizeWallpaperPrefs({ dim: 9 }).dim, 0.75);
  assert.equal(normalizeWallpaperPrefs({ dim: -9 }).dim, -0.75);
});

test('22. hiddenCategoryIds persists, deduplicates, and round-trips inside app_prefs', () => {
  const row = serializeAppPrefsRow({
    theme: 'dark',
    hiddenCategoryIds: ['cat-private', 'cat-private', '  cat-office  ', '', null],
  });
  const parsed = parseAppPrefsRow(row);
  assert.deepEqual(parsed.hiddenCategoryIds, ['cat-private', 'cat-office']);
});

test('20. formatSharedText combines subject and URL without duplicating titles', () => {
  assert.equal(formatSharedText({ subject: '', text: 'https://youtu.be/abc' }), 'https://youtu.be/abc');
  assert.equal(
    formatSharedText({ subject: 'Cool Tutorial', text: 'https://youtu.be/abc' }),
    'Cool Tutorial\nhttps://youtu.be/abc'
  );
  assert.equal(
    formatSharedText({
      subject: 'Cool Tutorial',
      text: 'Cool Tutorial - https://youtu.be/abc',
    }),
    'Cool Tutorial - https://youtu.be/abc'
  );
});

test('21. sanitizeSnapshotForCache normalizes workspace arrays for instant offline boot', () => {
  assert.equal(sanitizeSnapshotForCache(null), null);
  const snap = sanitizeSnapshotForCache({
    categories: [{ id: 'c1', name: 'Work' }],
    projects: [{ id: 'p1', name: 'Inbox' }],
    stickers: [],
    allMessages: [{ id: 'm1', content: 'Offline task' }],
  });
  assert.equal(snap.id, 'workspace');
  assert.equal(snap.categories.length, 1);
  assert.equal(snap.projects.length, 1);
  assert.equal(snap.allMessages.length, 1);
  assert.ok(snap.savedAt);
});

test('19. Wallpaper storageKey and customUrl block traversal and CSS/URL injection', () => {
  assert.equal(isSafeWallpaperStorageKey('wallpapers/abc_123-test.webp'), true);
  for (const badKey of [
    '../wallpapers/a.webp',
    'wallpapers/../secret.webp',
    'wallpapers/sub/dir.webp',
    'audio/voice.webm',
    'wallpapers/a b.webp',
    'wallpapers/a"b.webp',
  ]) {
    assert.equal(isSafeWallpaperStorageKey(badKey), false, `Expected key "${badKey}" rejected`);
    const norm = normalizeWallpaperPrefs({ kind: 'custom', storageKey: badKey });
    assert.equal(norm.storageKey, null);
    assert.equal(norm.kind, 'default');
  }

  for (const badUrl of [
    'https://cdn.example/w1.webp',
    'http://abc123.supabase.co/storage/v1/object/public/taskchat-media/wallpapers/w1.webp',
    'https://abc123.supabase.co/w1.webp");background:url("https://evil.com',
    "https://abc123.supabase.co/w1.webp')",
    'https://abc123.supabase.co/w1.webp\\n',
    'https://abc123.supabase.co/w1.webp\nbackground:red',
    'https://abc123.supabase.co/w1.webp?a=1 b=2',
    'https://user:pass@abc123.supabase.co/w1.webp',
    'https://abc123.supabase.co:8443/w1.webp',
    'javascript:alert(1)',
    'data:image/svg+xml,<svg/>',
  ]) {
    assert.equal(isSafeWallpaperUrl(badUrl), false, `Expected URL "${badUrl}" rejected`);
    const layers = computeWallpaperLayers({ kind: 'custom', customUrl: badUrl }, 'dark');
    assert.equal(layers.useDefaultPattern, true);
    assert.equal(layers.backgroundStyle.backgroundImage, undefined);
  }
});

test('23. superFeatures classify links, parse expenses, and normalize bookmark tags', async () => {
  const {
    classifyUrl,
    extractFirstUrl,
    extractYouTubeId,
    parseExpenseFromText,
    normalizeLinkMetaMap,
  } = await import('../src/lib/superFeatures.js');

  assert.equal(extractFirstUrl('Check this https://youtu.be/dQw4w9WgXcQ!'), 'https://youtu.be/dQw4w9WgXcQ');
  assert.equal(extractYouTubeId('https://www.youtube.com/shorts/qTwG-2Xf123'), 'qTwG-2Xf123');
  const yt = classifyUrl('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(yt.site, 'youtube');
  assert.equal(yt.thumbnailUrl, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  assert.equal(classifyUrl('https://www.instagram.com/reel/Cx123/').label, 'IG Reel');
  assert.equal(classifyUrl('https://www.amazon.in/dp/B09G9FPHY6').site, 'amazon');
  assert.equal(classifyUrl('https://www.flipkart.com/item/p/123').site, 'flipkart');

  const exp = parseExpenseFromText('₹450 lunch');
  assert.equal(exp.amount, 450);
  assert.equal(exp.currency, '₹');
  assert.equal(exp.category, 'food');
  assert.equal(parseExpenseFromText('1200/- petrol').category, 'travel');
  assert.equal(parseExpenseFromText('just a normal task'), null);

  const meta = normalizeLinkMetaMap({
    m1: { tag: 'to_buy', price: '₹1,299' },
    m2: { tag: 'invalid_tag' },
  });
  assert.deepEqual(meta, { m1: { tag: 'to_buy', price: '₹1,299' } });

  const {
    computeAccountBalances,
    normalizeAccountGroups,
    resolveAccountGroupId,
    groupMoneyAccounts,
  } = await import('../src/lib/superFeatures.js');
  const bals = computeAccountBalances(
    [
      { id: 'bank', openingBalance: 1000 },
      { id: 'cash', openingBalance: 200 },
    ],
    [
      { type: 'income', amount: 500, accountId: 'bank' },
      { type: 'expense', amount: 300, accountId: 'bank' },
      { type: 'transfer', amount: 400, accountId: 'bank', toAccountId: 'cash' },
    ]
  );
  assert.equal(bals.bank, 800);
  assert.equal(bals.cash, 600);

  const customGroups = normalizeAccountGroups([
    { id: 'bank', name: 'Ignored default clash' },
    { id: 'grp_inv', name: 'Investments', icon: '📈', color: '#10b981' },
    { id: 'grp_inv', name: 'Duplicate id ignored' },
  ]);
  assert.equal(customGroups.length, 1);
  assert.equal(customGroups[0].id, 'grp_inv');

  const testAccounts = [
    { id: 'a1', name: 'HDFC', type: 'bank', openingBalance: 5000 },
    { id: 'a2', name: 'ICICI Coral', type: 'card', openingBalance: -1200 },
    { id: 'a3', name: 'Zerodha', type: 'bank', groupId: 'grp_inv', openingBalance: 15000 },
    { id: 'a4', name: 'Old Custom', type: 'bank', groupId: 'deleted_group', openingBalance: 200 },
  ];
  assert.equal(resolveAccountGroupId(testAccounts[0], customGroups), 'bank');
  assert.equal(resolveAccountGroupId(testAccounts[1], customGroups), 'card');
  assert.equal(resolveAccountGroupId(testAccounts[2], customGroups), 'grp_inv');
  assert.equal(resolveAccountGroupId(testAccounts[3], customGroups), 'bank');

  const grouped = groupMoneyAccounts(testAccounts, customGroups, {
    a1: 5000,
    a2: -1200,
    a3: 15000,
    a4: 200,
  });
  const bankBucket = grouped.find((b) => b.group.id === 'bank');
  const invBucket = grouped.find((b) => b.group.id === 'grp_inv');
  assert.equal(bankBucket.accounts.length, 2);
  assert.equal(bankBucket.totalBalance, 5200);
  assert.equal(invBucket.accounts.length, 1);
  assert.equal(invBucket.totalBalance, 15000);

  const prefsRow = serializeAppPrefsRow({
    theme: 'dark',
    moneyAccountGroups: customGroups,
    moneyAccounts: testAccounts,
  });
  const parsedPrefs = parseAppPrefsRow(prefsRow);
  assert.equal(parsedPrefs.moneyAccountGroups.length, 1);
  assert.equal(parsedPrefs.moneyAccountGroups[0].name, 'Investments');
  assert.equal(parsedPrefs.moneyAccounts.find((a) => a.id === 'a3').groupId, 'grp_inv');

  const {
    evaluateCalcExpression,
    shiftMonthKey,
    formatMonthLabel,
    formatDateGroupLabel,
    normalizeMoneySubcategories,
    formatDisplayTime12h,
  } = await import('../src/lib/superFeatures.js');
  assert.equal(evaluateCalcExpression('100 + 250'), 350);
  assert.equal(evaluateCalcExpression('500 - 120.5'), 379.5);
  assert.equal(evaluateCalcExpression('10 + 5 × 2'), 20);
  assert.equal(evaluateCalcExpression('100 + 18%'), 118);
  assert.equal(evaluateCalcExpression('10 ÷ 0'), null);
  assert.equal(evaluateCalcExpression('250+'), 250);
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
  assert.equal(shiftMonthKey('2026-01', -1), '2025-12');
  assert.equal(formatMonthLabel('2026-12'), 'December 2026');
  assert.equal(formatDateGroupLabel('2026-12-25', '2026-12-25'), 'Today · 25 Dec');
  assert.equal(formatDateGroupLabel('2026-12-24', '2026-12-25'), 'Yesterday · 24 Dec');

  const subs = normalizeMoneySubcategories({
    food: ['Dining Out', 'dining out', '  Groceries ', ''],
    empty: ['   '],
  });
  assert.deepEqual(subs, { food: ['Dining Out', 'Groceries'] });
  assert.equal(formatDisplayTime12h('16:05'), '4:05 PM');
  assert.equal(formatDisplayTime12h('00:30'), '12:30 AM');

  const subRow = serializeAppPrefsRow({
    theme: 'dark',
    moneySubcategories: subs,
    expenses: [
      { id: 'e1', type: 'expense', title: 'Lunch', amount: 250, currency: '₹', category: 'food', subcategory: 'Dining Out', date: '2026-12-25', time: '13:15' },
    ],
  });
  const parsedSub = parseAppPrefsRow(subRow);
  assert.deepEqual(parsedSub.moneySubcategories, { food: ['Dining Out', 'Groceries'] });
  assert.equal(parsedSub.expenses[0].subcategory, 'Dining Out');
  assert.equal(parsedSub.expenses[0].time, '13:15');
});

test('24. AboutMoney receipt parser, EMI stats/balances, liquid balance, tags, and new account types', async () => {
  const {
    ACCOUNT_TYPES,
    DEFAULT_ACCOUNT_GROUPS,
    computeAccountBalances,
    computeEmiStats,
    computeLiquidBalance,
    getEffectiveEntryTags,
    normalizeMoneyAccounts,
    normalizeMoneyTags,
    parsePaymentReceipt,
  } = await import('../src/lib/superFeatures.js');

  // Expanded account types & groups
  const typeIds = ACCOUNT_TYPES.map((t) => t.id);
  for (const required of ['bank', 'wallet', 'debit_card', 'card', 'cash', 'emi', 'investment', 'other']) {
    assert.ok(typeIds.includes(required), `Missing account type ${required}`);
  }
  const groupIds = DEFAULT_ACCOUNT_GROUPS.map((g) => g.id);
  assert.ok(groupIds.includes('emi'));
  assert.ok(groupIds.includes('investment'));

  const accounts = normalizeMoneyAccounts([
    { id: 'acc_slice', name: 'Slice', type: 'wallet', openingBalance: 1000 },
    { id: 'acc_hdfc', name: 'HDFC Bank', type: 'bank', openingBalance: 50000 },
    { id: 'acc_dc', name: 'Axis Debit', type: 'debit_card', openingBalance: 8000 },
    { id: 'acc_inv', name: 'Mutual Funds', type: 'investment', openingBalance: 25000 },
    {
      id: 'acc_emi',
      name: 'iPhone 16 EMI',
      type: 'emi',
      openingBalance: -50000,
      emi: {
        totalAmount: 60000,
        monthlyEmi: 5000,
        tenureMonths: 12,
        initialPaidMonths: 2,
        dueDay: 5,
      },
    },
  ]);
  assert.equal(accounts.length, 5);
  assert.equal(accounts.find((a) => a.id === 'acc_dc').type, 'debit_card');
  assert.equal(accounts.find((a) => a.id === 'acc_inv').type, 'investment');
  assert.equal(accounts.find((a) => a.id === 'acc_emi').emi.monthlyEmi, 5000);

  // Slice receipt parsing
  const sliceParsed = parsePaymentReceipt('₹14\nTo Raghunathan\nFrom slice\nToday 8:51 am', {
    defaultCurrency: '₹',
    accounts,
  });
  assert.equal(sliceParsed.isPaymentReceipt, true);
  assert.equal(sliceParsed.type, 'expense');
  assert.equal(sliceParsed.amount, 14);
  assert.equal(sliceParsed.currency, '₹');
  assert.equal(sliceParsed.title, 'Raghunathan');
  assert.equal(sliceParsed.time, '08:51');
  assert.equal(sliceParsed.matchedAccountId, 'acc_slice');

  // GPay receipt parsing
  const gpayParsed = parsePaymentReceipt(
    'Paid to Zomato\n₹349.50\nUPI transaction ID 123456789012\nCompleted on 01 Jan 2027, 1:25 pm',
    { accounts }
  );
  assert.equal(gpayParsed.isPaymentReceipt, true);
  assert.equal(gpayParsed.type, 'expense');
  assert.equal(gpayParsed.amount, 349.5);
  assert.equal(gpayParsed.title, 'Zomato');
  assert.equal(gpayParsed.category, 'food');
  assert.equal(gpayParsed.date, '2027-01-01');
  assert.equal(gpayParsed.time, '13:25');

  // PhonePe receipt parsing
  const phonePeParsed = parsePaymentReceipt(
    'Transaction Successful\nPaid to Uber India\n₹220\nDebited from HDFC Bank',
    { accounts }
  );
  assert.equal(phonePeParsed.isPaymentReceipt, true);
  assert.equal(phonePeParsed.amount, 220);
  assert.equal(phonePeParsed.category, 'travel');
  assert.equal(phonePeParsed.matchedAccountId, 'acc_hdfc');

  // Bank UPI debit SMS
  const debitSms = parsePaymentReceipt(
    'Rs. 1,250.00 debited from A/c XX4321 on 01-01-2027 to Swiggy. UPI Ref 987654321.',
    { accounts }
  );
  assert.equal(debitSms.isPaymentReceipt, true);
  assert.equal(debitSms.type, 'expense');
  assert.equal(debitSms.amount, 1250);
  assert.equal(debitSms.category, 'food');

  // Bank credit / income SMS
  const creditSms = parsePaymentReceipt(
    'INR 25,000 credited to A/c XX4321 on 01-01-2027. Received from Acme Corp.',
    { accounts }
  );
  assert.equal(creditSms.isPaymentReceipt, true);
  assert.equal(creditSms.type, 'income');
  assert.equal(creditSms.amount, 25000);
  assert.equal(creditSms.title, 'Acme Corp');

  // Plain URLs must NEVER trigger payment receipt mode
  const ytParsed = parsePaymentReceipt('https://www.youtube.com/watch?v=dQw4w9WgXcQ', { accounts });
  assert.equal(ytParsed.isPaymentReceipt, false);
  const amzParsed = parsePaymentReceipt('Check this deal https://www.amazon.in/dp/B09G9FPHY6 ₹1,499', { accounts });
  assert.equal(amzParsed.isPaymentReceipt, false);

  // EMI accounting: expense with emiAccountId + transfer with toAccountId
  const emiEntries = [
    { id: 'tx1', type: 'expense', amount: 5000, category: 'emi', accountId: 'acc_hdfc', emiAccountId: 'acc_emi', date: '2027-01-05' },
    { id: 'tx2', type: 'transfer', amount: 5000, accountId: 'acc_hdfc', toAccountId: 'acc_emi', date: '2027-02-05' },
  ];
  const bals = computeAccountBalances(accounts, emiEntries);
  assert.equal(bals.acc_hdfc, 40000);
  assert.equal(bals.acc_emi, -40000);

  // Liquid balance excludes EMI debt accounts
  const liquid = computeLiquidBalance(accounts, bals);
  assert.equal(liquid, 1000 + 40000 + 8000 + 25000);

  const emiStats = computeEmiStats(accounts.find((a) => a.id === 'acc_emi'), emiEntries, '2027-01');
  assert.equal(emiStats.totalAmount, 60000);
  assert.equal(emiStats.paidAmount, 20000); // 2 initial (10000) + 2 recorded (10000)
  assert.equal(emiStats.remainingDue, 40000);
  assert.equal(emiStats.paidInstallments, 4);
  assert.equal(emiStats.remainingInstallments, 8);
  assert.equal(emiStats.paidThisMonth, true);
  assert.equal(emiStats.progressPct, 33);

  // Tags normalization & legacy subcategory fallback
  assert.deepEqual(normalizeMoneyTags(['#Coffee', 'coffee', '  Work  ', '']), ['Coffee', 'Work']);
  assert.deepEqual(getEffectiveEntryTags({ tags: ['Chai', 'Office'], subcategory: 'Legacy' }), ['Chai', 'Office']);
  assert.deepEqual(getEffectiveEntryTags({ subcategory: 'Dining Out' }), ['Dining Out']);
  assert.deepEqual(getEffectiveEntryTags({}), []);

  // app_prefs round-trip for moneyTags, emi, tags, note, new account types
  const row = serializeAppPrefsRow({
    theme: 'dark',
    moneyAccounts: accounts,
    moneyTags: ['#Office', 'office', 'Weekend'],
    expenses: [
      {
        id: 'e_about',
        type: 'expense',
        title: 'Raghunathan',
        amount: 14,
        currency: '₹',
        category: 'other',
        tags: ['Tea', 'Morning'],
        note: 'Paid via Slice QR',
        accountId: 'acc_slice',
        emiAccountId: 'acc_emi',
        date: '2027-01-01',
        time: '08:51',
      },
    ],
  });
  const parsed = parseAppPrefsRow(row);
  assert.deepEqual(parsed.moneyTags, ['Office', 'Weekend']);
  assert.equal(parsed.moneyAccounts.find((a) => a.id === 'acc_dc').type, 'debit_card');
  assert.equal(parsed.moneyAccounts.find((a) => a.id === 'acc_inv').type, 'investment');
  assert.deepEqual(parsed.moneyAccounts.find((a) => a.id === 'acc_emi').emi, {
    totalAmount: 60000,
    monthlyEmi: 5000,
    tenureMonths: 12,
    initialPaidMonths: 2,
    dueDay: 5,
  });
  assert.deepEqual(parsed.expenses[0].tags, ['Tea', 'Morning']);
  assert.equal(parsed.expenses[0].note, 'Paid via Slice QR');
  assert.equal(parsed.expenses[0].emiAccountId, 'acc_emi');
});

test('25. Notes rename, movable hubTabOrder, startup defaultHubTab, and app_prefs round-trip', async () => {
  const {
    HUB_TABS_META,
    moveHubTabInOrder,
    normalizeDefaultHubTab,
    normalizeHubTabOrder,
    reorderHubTabs,
    resolveStartupHubTab,
  } = await import('../src/lib/superFeatures.js');

  assert.equal(HUB_TABS_META.chats.label, 'Notes');
  assert.equal(HUB_TABS_META.saves.label, 'Saves');
  assert.equal(HUB_TABS_META.spend.label, 'Spend');

  assert.deepEqual(normalizeHubTabOrder(['spend', 'chats', 'saves']), ['spend', 'chats', 'saves']);
  assert.deepEqual(normalizeHubTabOrder(['spend', 'spend', 'bad_id']), ['spend', 'chats', 'saves']);
  assert.deepEqual(normalizeHubTabOrder(null), ['chats', 'saves', 'spend']);

  assert.deepEqual(moveHubTabInOrder(['chats', 'saves', 'spend'], 'spend', -1), ['chats', 'spend', 'saves']);
  assert.deepEqual(moveHubTabInOrder(['chats', 'saves', 'spend'], 'chats', -1), ['chats', 'saves', 'spend']);
  assert.deepEqual(moveHubTabInOrder(['chats', 'saves', 'spend'], 'spend', 1), ['chats', 'saves', 'spend']);

  assert.deepEqual(reorderHubTabs(['chats', 'saves', 'spend'], 'spend', 'chats'), ['spend', 'chats', 'saves']);
  assert.deepEqual(reorderHubTabs(['spend', 'chats', 'saves'], 'saves', 'chats'), ['spend', 'saves', 'chats']);
  assert.deepEqual(reorderHubTabs(['chats', 'saves', 'spend'], 'unknown', 'chats'), ['chats', 'saves', 'spend']);

  assert.equal(normalizeDefaultHubTab('auto'), 'auto');
  assert.equal(normalizeDefaultHubTab('spend'), 'spend');
  assert.equal(normalizeDefaultHubTab('invalid'), 'auto');

  assert.equal(resolveStartupHubTab(['spend', 'chats', 'saves'], 'auto'), 'spend');
  assert.equal(resolveStartupHubTab(['spend', 'chats', 'saves'], 'saves'), 'saves');
  assert.equal(resolveStartupHubTab(['saves', 'spend', 'chats'], 'auto'), 'saves');

  const rowCustom = serializeAppPrefsRow({
    theme: 'dark',
    hubTabOrder: ['spend', 'chats', 'saves'],
    defaultHubTab: 'spend',
  });
  const parsedCustom = parseAppPrefsRow(rowCustom);
  assert.deepEqual(parsedCustom.hubTabOrder, ['spend', 'chats', 'saves']);
  assert.equal(parsedCustom.defaultHubTab, 'spend');

  const rowAuto = serializeAppPrefsRow({
    theme: 'dark',
    hubTabOrder: ['saves', 'spend', 'chats'],
    defaultHubTab: 'auto',
  });
  const parsedAuto = parseAppPrefsRow(rowAuto);
  assert.deepEqual(parsedAuto.hubTabOrder, ['saves', 'spend', 'chats']);
  assert.equal(parsedAuto.defaultHubTab, 'auto');

  // Customizable hub section colors (Saves defaults to purple!)
  const {
    DEFAULT_HUB_TAB_COLORS,
    getHubTabAccent,
    normalizeHubTabColors,
  } = await import('../src/lib/superFeatures.js');
  assert.deepEqual(DEFAULT_HUB_TAB_COLORS, { chats: 'emerald', saves: 'purple', spend: 'amber' });
  assert.deepEqual(normalizeHubTabColors({ saves: 'invalid', chats: 'rose' }), {
    chats: 'rose',
    saves: 'purple',
    spend: 'amber',
  });
  assert.equal(getHubTabAccent('saves', undefined, false).id, 'purple');
  assert.equal(getHubTabAccent('saves', { saves: 'teal' }, false).id, 'teal');

  const rowColors = serializeAppPrefsRow({
    theme: 'dark',
    hubTabColors: { chats: 'sky', saves: 'purple', spend: 'rose' },
  });
  const parsedColors = parseAppPrefsRow(rowColors);
  assert.deepEqual(parsedColors.hubTabColors, { chats: 'sky', saves: 'purple', spend: 'rose' });
});

test('26. Money Manager Excel importer, Spend stats, CSV export, and direct PhonePe/GPay text shares', async () => {
  const {
    buildMoneyCsvExport,
    buildMoneyImportPlan,
    computeSpendStats,
    guessAccountTypeFromName,
    parseExcelSerialDate,
    parseMoneyManagerDate,
  } = await import('../src/lib/moneyImport.js');
  const { parsePaymentReceipt } = await import('../src/lib/superFeatures.js');

  // Dates (DD/MM/YYYY HH:MM:SS and Excel serial)
  assert.deepEqual(parseMoneyManagerDate('01/01/2027 12:54:33'), { date: '2027-01-01', time: '12:54' });
  assert.deepEqual(parseMoneyManagerDate('25/12/2026 09:05:00'), { date: '2026-12-25', time: '09:05' });
  const serial = parseExcelSerialDate(46388.5);
  assert.equal(serial.date, '2027-01-01');
  assert.equal(serial.time, '12:00');

  // Account type guessing
  assert.equal(guessAccountTypeFromName('Slice rupay cc').type, 'card');
  assert.equal(guessAccountTypeFromName('SBI').type, 'bank');
  assert.equal(guessAccountTypeFromName('Cash').type, 'cash');
  assert.equal(guessAccountTypeFromName('PhonePe Wallet').type, 'wallet');
  assert.equal(guessAccountTypeFromName('iPhone EMI').type, 'emi');
  assert.equal(guessAccountTypeFromName('Zerodha Mutual Fund').type, 'investment');

  // Exact Money Manager workbook layout (including duplicate "Account" column at B and L)
  const rows = [
    ['Date', 'Account', 'Category', 'Subcategory', 'Note', 'INR', 'Income/Expense', 'Tag', 'Description', 'Amount', 'Currency', 'Account'],
    ['01/01/2027 12:54:33', 'Slice rupay cc', 'Mix expenses', 'IgnoredSub', '', 42, 'Expense', 'Chai, Office', '', 42.0, 'INR', 42],
    ['01/01/2027 12:02:21', 'SBI', 'Personal', '', 'Hair cut', 180, 'Expense', '', '', 180.0, 'INR', 180],
    ['01/01/2027 10:00:00', 'SBI', 'Slice rupay cc', '', 'Bill pay', 500, 'Transfer-Out', '', '', 500.0, 'INR', 500],
    ['01/01/2027 10:00:00', 'Slice rupay cc', 'SBI', '', 'Bill pay', 500, 'Transfer-In', '', '', 500.0, 'INR', 500],
    ['01/01/2027 09:00:00', 'SBI', 'Salary', '', 'Freelance', 5000, 'Income', 'ClientA', '', 5000.0, 'INR', 5000],
  ];

  const plan = buildMoneyImportPlan(rows, { defaultCurrency: '₹' });
  assert.equal(plan.entries.length, 4); // 2 expenses + 1 transfer-out + 1 income (transfer-in skipped)
  assert.equal(plan.counts.expense, 2);
  assert.equal(plan.counts.transfer, 1);
  assert.equal(plan.counts.income, 1);
  assert.equal(plan.skippedTransfersIn, 1);
  assert.equal(plan.ignoredSubcategoryCount, 1);

  // Verify accounts created with smart types
  assert.equal(plan.newAccounts.length, 2);
  assert.equal(plan.newAccounts.find((a) => a.name === 'Slice rupay cc').type, 'card');
  assert.equal(plan.newAccounts.find((a) => a.name === 'SBI').type, 'bank');

  // Verify Subcategory was NOT imported as subcategory, and Tag WAS imported
  const firstExp = plan.entries.find((e) => e.amount === 42);
  assert.equal(firstExp.subcategory, undefined);
  assert.deepEqual(firstExp.tags, ['Chai', 'Office']);
  assert.deepEqual(plan.newTags, ['Chai', 'Office', 'ClientA']);

  const secondExp = plan.entries.find((e) => e.amount === 180);
  assert.equal(secondExp.title, 'Hair cut');

  // Re-importing the exact same rows skips all as duplicates
  const dupPlan = buildMoneyImportPlan(rows, {
    existingExpenses: plan.entries,
    existingAccounts: plan.newAccounts,
    existingCustomCategories: plan.newCategories,
    existingTags: plan.newTags,
    defaultCurrency: '₹',
  });
  assert.equal(dupPlan.entries.length, 0);
  assert.equal(dupPlan.skippedDuplicates, 4);

  // Spend Statistics
  const stats = computeSpendStats(plan.entries, plan.newCategories, 'expense');
  assert.equal(stats.total, 222);
  assert.equal(stats.count, 2);
  assert.equal(stats.byCategory[0].label, 'Personal');
  assert.equal(stats.byCategory[0].amount, 180);
  assert.equal(stats.byTag.length, 2);
  assert.equal(stats.byTag[0].amount, 42);

  // CSV Export omits Subcategory column
  const csv = buildMoneyCsvExport(plan.entries, plan.newAccounts, plan.newCategories, '₹');
  const headerLine = csv.split('\n')[0];
  assert.equal(headerLine.includes('Subcategory'), false);
  assert.equal(headerLine.includes('Tag'), true);

  // Direct PhonePe / GPay / Paytm text share parsing (no screenshot) & fuzzy account matching
  const phonePeDirect = parsePaymentReceipt('Paid ₹10 to Chai Point via PhonePe', {
    accounts: plan.newAccounts,
  });
  assert.equal(phonePeDirect.isPaymentReceipt, true);
  assert.equal(phonePeDirect.type, 'expense');
  assert.equal(phonePeDirect.amount, 10);
  assert.equal(phonePeDirect.title, 'Chai Point');
  assert.equal(phonePeDirect.category, 'food');

  const fuzzySlice = parsePaymentReceipt('Sent ₹42 to Ramesh from slice', {
    accounts: plan.newAccounts,
  });
  assert.equal(fuzzySlice.isPaymentReceipt, true);
  assert.equal(fuzzySlice.amount, 42);
  assert.equal(fuzzySlice.title, 'Ramesh');
  assert.equal(fuzzySlice.matchedAccountId, plan.newAccounts.find((a) => a.name === 'Slice rupay cc').id);

  const incomeDirect = parsePaymentReceipt('Received ₹500 from Rahul via PhonePe', {
    accounts: plan.newAccounts,
  });
  assert.equal(incomeDirect.isPaymentReceipt, true);
  assert.equal(incomeDirect.type, 'income');
  assert.equal(incomeDirect.amount, 500);
  assert.equal(incomeDirect.title, 'Rahul');

  // Auto-created category suggestion when no existing category matches
  const salonTx = parsePaymentReceipt('Paid ₹180 to Urban Salon via PhonePe', {
    accounts: plan.newAccounts,
  });
  assert.equal(salonTx.suggestedCategory?.label, 'Personal Care');
  assert.equal(salonTx.suggestedCategory?.kind, 'expense');

  const freelanceTx = parsePaymentReceipt('Received ₹3500 from Freelance Client via PhonePe', {
    accounts: plan.newAccounts,
  });
  assert.equal(freelanceTx.suggestedCategory?.label, 'Freelance');
  assert.equal(freelanceTx.suggestedCategory?.kind, 'income');
});

test('27. Credit card billing cycles, 28/29/30/31-day clamping, card-linked EMIs, startMonth, and prefs round-trip', async () => {
  const {
    buildClampedDateKey,
    clampDayToMonth,
    computeCardStatementStats,
    computeEmiStats,
    daysInMonth,
    normalizeMoneyAccounts,
  } = await import('../src/lib/superFeatures.js');

  // Calendar-aware month lengths (non-leap & leap Feb, 30-day Apr/Jun/Sep/Nov, 31-day Jan/Mar/May)
  assert.equal(daysInMonth(2027, 1), 31);
  assert.equal(daysInMonth(2027, 2), 28);
  assert.equal(daysInMonth(2028, 2), 29);
  assert.equal(daysInMonth(2027, 3), 31);
  assert.equal(daysInMonth(2027, 4), 30);
  assert.equal(clampDayToMonth(2027, 2, 31), 28);
  assert.equal(clampDayToMonth(2028, 2, 31), 29);
  assert.equal(clampDayToMonth(2027, 4, 31), 30);
  assert.equal(buildClampedDateKey(2027, 1, 31), '2027-01-31');
  assert.equal(buildClampedDateKey(2027, 2, 31), '2027-02-28');
  assert.equal(buildClampedDateKey(2028, 2, 31), '2028-02-29');
  assert.equal(buildClampedDateKey(2027, 4, 31), '2027-04-30');
  assert.equal(buildClampedDateKey(2027, 3, 31), '2027-03-31');

  // Credit card with statementDay 15, dueDay 5 (rolls into next month)
  const card = {
    id: 'cc_main',
    name: 'Slice RuPay CC',
    icon: '💳',
    color: '#f59e0b',
    type: 'card',
    groupId: 'card',
    openingBalance: 0,
    creditLimit: 50000,
    cardBilling: { statementDay: 15, dueDay: 5 },
  };
  const cardNoBilling = {
    id: 'cc_simple',
    name: 'Simple Card',
    icon: '💳',
    color: '#f59e0b',
    type: 'card',
    groupId: 'card',
    openingBalance: 0,
  };
  const cardEmi = {
    id: 'emi_phone',
    name: 'Phone No-Cost EMI',
    icon: '📅',
    color: '#f43f5e',
    type: 'emi',
    groupId: 'emi',
    openingBalance: -30000,
    emi: {
      totalAmount: 30000,
      monthlyEmi: 5000,
      tenureMonths: 6,
      dueDay: 31,
      startMonth: '2027-01',
      linkedAccountId: 'cc_main',
    },
  };
  const allAccounts = [card, cardNoBilling, cardEmi];

  // Blank billing cycle falls back gracefully (optional feature!)
  const simpleStats = computeCardStatementStats(cardNoBilling, allAccounts, [], '2027-01-10');
  assert.equal(simpleStats.hasBillingCycle, false);
  assert.equal(simpleStats.dueBucket, 'clear');

  // Billed vs unbilled + linked EMI rollup
  const entries = [
    { id: 'tx1', type: 'expense', amount: 1200, accountId: 'cc_main', date: '2026-12-10', createdAt: '2026-12-10T10:00:00Z' },
    { id: 'tx2', type: 'expense', amount: 800, accountId: 'cc_main', date: '2026-12-20', createdAt: '2026-12-20T10:00:00Z' },
  ];
  const stUnpaid = computeCardStatementStats(card, allAccounts, entries, '2027-01-01');
  assert.equal(stUnpaid.hasBillingCycle, true);
  assert.equal(stUnpaid.statementDate, '2026-12-15');
  assert.equal(stUnpaid.dueDate, '2027-01-05');
  assert.equal(stUnpaid.linkedEmiMonthlyTotal, 5000);
  assert.equal(stUnpaid.billedAmount, 6200); // 1200 billed spend + 5000 linked EMI
  assert.equal(stUnpaid.unbilledAmount, 800);
  assert.equal(stUnpaid.remainingStatementDue, 6200);
  assert.equal(stUnpaid.dueBucket, 'this_month');
  assert.equal(stUnpaid.utilizationPct, 4); // 2000 / 50000

  // Paying full statement clears due this month; unbilled moves bucket to next_month
  const paidEntries = [
    ...entries,
    { id: 'pay1', type: 'transfer', amount: 6200, accountId: 'bank_1', toAccountId: 'cc_main', date: '2026-12-25', createdAt: '2026-12-25T10:00:00Z' },
  ];
  const stPaidWithUnbilled = computeCardStatementStats(card, allAccounts, paidEntries, '2027-01-01');
  assert.equal(stPaidWithUnbilled.remainingStatementDue, 0);
  assert.equal(stPaidWithUnbilled.unbilledAmount, 800);
  assert.equal(stPaidWithUnbilled.dueBucket, 'next_month');

  // Paying full statement with no unbilled spend = Clear ✓
  const stAllClear = computeCardStatementStats(
    card,
    allAccounts,
    [entries[0], paidEntries[2]],
    '2027-01-01'
  );
  assert.equal(stAllClear.remainingStatementDue, 0);
  assert.equal(stAllClear.unbilledAmount, 0);
  assert.equal(stAllClear.dueBucket, 'clear');

  // dueDay: 31 clamping across Feb 2027 (28), Feb 2028 (29 leap), Apr 2027 (30)
  const card31 = {
    id: 'cc_31',
    name: 'Month-End Card',
    type: 'card',
    openingBalance: 0,
    cardBilling: { statementDay: 20, dueDay: 31 },
  };
  assert.equal(computeCardStatementStats(card31, [card31], [], '2027-03-05').dueDate, '2027-02-28');
  assert.equal(computeCardStatementStats(card31, [card31], [], '2027-03-05').effectiveDueDay, 28);
  assert.equal(computeCardStatementStats(card31, [card31], [], '2028-03-05').dueDate, '2028-02-29');
  assert.equal(computeCardStatementStats(card31, [card31], [], '2028-03-05').effectiveDueDay, 29);
  assert.equal(computeCardStatementStats(card31, [card31], [], '2027-04-25').dueDate, '2027-04-30');
  assert.equal(computeCardStatementStats(card31, [card31], [], '2027-04-25').effectiveDueDay, 30);

  // EMI startMonth, clamped effectiveDueDay, paid, and completed states
  const emiBeforeStart = computeEmiStats(cardEmi, [], '2026-12', allAccounts);
  assert.equal(emiBeforeStart.notStarted, true);
  assert.equal(emiBeforeStart.dueThisMonth, 0);
  assert.equal(emiBeforeStart.monthlyStatus, 'not_started');

  const emiFeb27 = computeEmiStats(cardEmi, [], '2027-02', allAccounts);
  assert.equal(emiFeb27.effectiveDueDay, 28);
  assert.equal(emiFeb27.dueDate, '2027-02-28');
  assert.equal(emiFeb27.dueThisMonth, 5000);
  assert.equal(emiFeb27.monthlyStatus, 'due_this_month');
  assert.equal(emiFeb27.linkedCard?.id, 'cc_main');

  const emiFeb28 = computeEmiStats(cardEmi, [], '2028-02', allAccounts);
  assert.equal(emiFeb28.effectiveDueDay, 29);
  assert.equal(emiFeb28.dueDate, '2028-02-29');

  const emiPaidFeb = computeEmiStats(
    cardEmi,
    [{ id: 'ep1', type: 'expense', amount: 5000, emiAccountId: 'emi_phone', date: '2027-02-20' }],
    '2027-02',
    allAccounts
  );
  assert.equal(emiPaidFeb.monthlyStatus, 'paid');
  assert.equal(emiPaidFeb.dueThisMonth, 0);

  // normalizeMoneyAccounts & app_prefs round-trip for cardBilling + emi.startMonth
  const normalized = normalizeMoneyAccounts(allAccounts);
  assert.deepEqual(normalized.find((a) => a.id === 'cc_main').cardBilling, { statementDay: 15, dueDay: 5 });
  assert.equal(normalized.find((a) => a.id === 'emi_phone').emi.startMonth, '2027-01');
  const row = serializeAppPrefsRow({ theme: 'dark', moneyAccounts: allAccounts });
  const parsed = parseAppPrefsRow(row);
  assert.deepEqual(parsed.moneyAccounts.find((a) => a.id === 'cc_main').cardBilling, { statementDay: 15, dueDay: 5 });
  assert.equal(parsed.moneyAccounts.find((a) => a.id === 'cc_main').creditLimit, 50000);
  assert.equal(parsed.moneyAccounts.find((a) => a.id === 'emi_phone').emi.startMonth, '2027-01');
  assert.equal(parsed.moneyAccounts.find((a) => a.id === 'emi_phone').emi.linkedAccountId, 'cc_main');
});

test('28. Separate Notes/Saves/Spend JSON backups, validation, legacy compat, and weekly due check', async () => {
  const {
    BACKUP_APP_NAME,
    BACKUP_FORMAT_VERSION,
    buildScopedBackup,
    formatBackupStatusText,
    getBackupFilename,
    isWeeklyBackupDue,
    parseBackupPayload,
  } = await import('../src/lib/backup.js');

  const now = new Date('2027-01-02T10:00:00.000Z');
  const sampleState = {
    categories: [{ id: 'cat_work', name: 'Work' }],
    projects: [
      { id: 'p_note', name: 'Daily Notes' },
      { id: 'p_save', name: 'Watch Later' },
    ],
    messages: [
      { id: 'm_note', project_id: 'p_note', content: 'Call mom' },
      { id: 'm_save', project_id: 'p_save', content: 'https://youtube.com/watch?v=1' },
    ],
    folderProjectIds: ['p_save'],
    linkMeta: { m_save: { tag: 'to_watch' } },
    expenses: [{ id: 'e_1', type: 'expense', title: 'Chai', amount: 20, currency: '₹', category: 'food', date: '2027-01-02' }],
    moneyAccounts: [{ id: 'a_1', name: 'SBI', type: 'bank', openingBalance: 1000 }],
    moneyAccountGroups: [],
    customMoneyCategories: [],
    moneySubcategories: {},
    moneyTags: ['Office'],
    defaultCurrency: '₹',
  };

  assert.equal(getBackupFilename('notes', now), 'selfspace-notes-2027-01-02.json');
  assert.equal(getBackupFilename('saves', now), 'selfspace-saves-2027-01-02.json');
  assert.equal(getBackupFilename('spend', now), 'selfspace-spend-2027-01-02.json');

  const notesBak = buildScopedBackup('notes', sampleState, now);
  assert.equal(notesBak.app, BACKUP_APP_NAME);
  assert.equal(notesBak.formatVersion, BACKUP_FORMAT_VERSION);
  assert.equal(notesBak.scope, 'notes');
  assert.equal(notesBak.data.notes.projects.length, 1);
  assert.equal(notesBak.data.notes.messages[0].id, 'm_note');
  assert.equal(notesBak.data.saves, undefined);
  assert.equal(notesBak.data.spend, undefined);

  const savesBak = buildScopedBackup('saves', sampleState, now);
  assert.equal(savesBak.scope, 'saves');
  assert.equal(savesBak.data.saves.folders.length, 1);
  assert.equal(savesBak.data.saves.messages[0].id, 'm_save');
  assert.equal(savesBak.data.saves.linkMeta.m_save.tag, 'to_watch');
  assert.equal(savesBak.data.notes, undefined);
  assert.equal(savesBak.data.spend, undefined);

  const spendBak = buildScopedBackup('spend', sampleState, now);
  assert.equal(spendBak.scope, 'spend');
  assert.equal(spendBak.data.spend.expenses.length, 1);
  assert.equal(spendBak.data.spend.moneyAccounts.length, 1);
  assert.deepEqual(spendBak.data.spend.moneyTags, ['Office']);
  assert.equal(spendBak.data.notes, undefined);
  assert.equal(spendBak.data.saves, undefined);

  // parseBackupPayload validates modern & legacy formats, rejects invalid
  const parsedSpend = parseBackupPayload(JSON.stringify(spendBak));
  assert.equal(parsedSpend.isLegacy, false);
  assert.equal(parsedSpend.scope, 'spend');
  assert.equal(parsedSpend.data.spend.expenses[0].amount, 20);

  const parsedLegacy = parseBackupPayload({ categories: [], projects: [{ id: 'p1' }], messages: [] });
  assert.equal(parsedLegacy.isLegacy, true);
  assert.equal(parsedLegacy.scope, 'all');

  assert.throws(() => parseBackupPayload('not json'));
  assert.throws(() => parseBackupPayload({ random: true }));

  // Weekly auto-backup due check
  const nowMs = now.getTime();
  assert.equal(isWeeklyBackupDue(null, nowMs), true);
  assert.equal(isWeeklyBackupDue(new Date(nowMs - 3 * 86400000).toISOString(), nowMs), false);
  assert.equal(isWeeklyBackupDue(new Date(nowMs - 7 * 86400000).toISOString(), nowMs), true);
  assert.equal(isWeeklyBackupDue(new Date(nowMs - 10 * 86400000).toISOString(), nowMs), true);
  assert.match(formatBackupStatusText(new Date(nowMs - 2 * 86400000).toISOString(), true, nowMs), /Next in 5d/);
});

test('29. Spend calendar weeks, day headers, compact amounts, daily notes sync & backup', async () => {
  const {
    buildMonthCalendarWeeks,
    formatCompactCalendarAmount,
    formatDayHeaderParts,
    normalizeSpendDailyNotes,
  } = await import('../src/lib/superFeatures.js');
  const { buildScopedBackup } = await import('../src/lib/backup.js');

  // Jan 2027 starts on Friday (index 5) and has 31 days -> 6 weeks (42 cells)
  const weeks = buildMonthCalendarWeeks('2027-01', '2027-01-02');
  assert.equal(weeks.length, 6);
  assert.ok(weeks.every((w) => w.length === 7));
  assert.equal(weeks[0][0].inMonth, false);
  assert.equal(weeks[0][0].day, 27); // Sun 27 Dec 2026
  assert.equal(weeks[0][5].dateKey, '2027-01-01');
  assert.equal(weeks[0][5].inMonth, true);
  assert.equal(weeks[0][6].dateKey, '2027-01-02');
  assert.equal(weeks[0][6].isToday, true);
  assert.equal(weeks[0][6].isSaturday, true);
  assert.equal(weeks[1][0].isSunday, true);

  // Day header formatting
  const sat = formatDayHeaderParts('2027-01-02');
  assert.equal(sat.dayStr, '02');
  assert.equal(sat.weekday, 'Sat');
  assert.equal(sat.monthYear, '01.2027');
  assert.equal(sat.isSaturday, true);
  assert.equal(sat.isSunday, false);

  const sun = formatDayHeaderParts('2027-01-03');
  assert.equal(sun.isSunday, true);

  // Compact calendar amounts
  assert.equal(formatCompactCalendarAmount(0), '');
  assert.equal(formatCompactCalendarAmount(8987), '8,987');
  assert.equal(formatCompactCalendarAmount(38031), '38k');
  assert.equal(formatCompactCalendarAmount(150000), '1.5L');

  // Daily notes normalization, dedupe, pin + date sort
  const notes = normalizeSpendDailyNotes([
    { id: 'n1', date: '2027-01-01', title: 'Salary Day', body: 'Received bonus', color: 'emerald', pinned: false },
    { id: 'n2', date: '2027-01-02', title: '', body: 'Paid CC bills', color: 'sky', pinned: false },
    { id: 'n3', date: '2027-01-02', title: 'Pinned memo', body: 'Check slice', color: 'amber', pinned: true },
    { id: 'n3', date: '2027-01-02', title: 'Duplicate', body: 'Should skip' },
    { id: 'bad_date', date: 'not-a-date', title: 'Bad', body: 'Skip' },
    { id: 'empty', date: '2027-01-02', title: '   ', body: '   ' },
  ]);
  assert.equal(notes.length, 3);
  assert.equal(notes[0].id, 'n3'); // newest date + pinned first
  assert.equal(notes[1].id, 'n2');
  assert.equal(notes[2].id, 'n1');

  // Round-trip through app_prefs
  const row = serializeAppPrefsRow({ theme: 'dark', spendDailyNotes: notes });
  const parsed = parseAppPrefsRow(row);
  assert.equal(parsed.spendDailyNotes.length, 3);
  assert.equal(parsed.spendDailyNotes[0].title, 'Pinned memo');

  // Included in Spend scoped backup
  const spendBak = buildScopedBackup('spend', { spendDailyNotes: notes });
  assert.equal(spendBak.data.spend.spendDailyNotes.length, 3);
  assert.equal(spendBak.data.spend.spendDailyNotes[0].id, 'n3');
});

test('30. Printed bill/invoice OCR extracts Grand Total, store title, and itemized Description breakdown', async () => {
  const { normalizeExpenses, parsePaymentReceipt } = await import('../src/lib/superFeatures.js');

  const billText = [
    'Spice Garden Restaurant',
    'TAX INVOICE',
    'Bill No: 1042',
    'Date: 02/01/2027 12:35 pm',
    'Paneer Butter Masala 240.00',
    '2 x Butter Naan 90.00',
    'Subtotal 330.00',
    'CGST 2.5% 8.25',
    'SGST 2.5% 8.25',
    'Grand Total 346.50',
  ].join('\n');

  const parsed = parsePaymentReceipt(billText, { defaultCurrency: '₹' });
  assert.equal(parsed.isPaymentReceipt, true);
  assert.equal(parsed.type, 'expense');
  assert.equal(parsed.amount, 346.5);
  assert.equal(parsed.title, 'Spice Garden Restaurant');
  assert.ok(parsed.breakdown && parsed.breakdown.includes('Paneer Butter Masala'));
  assert.ok(parsed.breakdown.includes('Butter Naan'));
  assert.ok(parsed.breakdown.includes('Grand Total'));

  // Long multi-paragraph description persists up to 2000 chars
  const longDesc = `${parsed.breakdown}\n\n${'Extra detail line. '.repeat(25)}`.trim();
  assert.ok(longDesc.length > 200);
  const norm = normalizeExpenses([
    { id: 'tx_bill', type: 'expense', amount: 346.5, category: 'food', note: longDesc },
  ]);
  assert.equal(norm[0].note, longDesc);
});
