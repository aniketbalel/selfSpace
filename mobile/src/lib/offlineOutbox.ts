import * as FileSystem from 'expo-file-system/legacy';
import * as SQLite from 'expo-sqlite';
import { sanitizeSafeExt, uuid } from './helpers';
import type { OutboxItem } from './types';

let dbInstance: SQLite.SQLiteDatabase | null = null;

function getOutboxDir(): string {
  return `${FileSystem.documentDirectory || FileSystem.cacheDirectory || ''}taskchat_outbox/`;
}

async function ensureOutboxDir(): Promise<string> {
  const dir = getOutboxDir();
  if (!dir) return '';
  const info = await FileSystem.getInfoAsync(dir).catch(() => ({ exists: false }));
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

async function persistTempFile(
  srcUri?: string | null,
  prefix = 'file',
  name?: string | null,
  mime?: string | null
): Promise<string | null> {
  if (!srcUri) return null;
  try {
    const dir = await ensureOutboxDir();
    if (!dir) return srcUri;
    if (srcUri.startsWith(dir)) return srcUri;
    const ext = sanitizeSafeExt(name, mime, prefix === 'audio' ? '.m4a' : '.bin');
    const dest = `${dir}${prefix}_${uuid()}${ext}`;
    await FileSystem.copyAsync({ from: srcUri, to: dest });
    return dest;
  } catch {
    return srcUri;
  }
}

async function safeDeleteFile(uri?: string | null): Promise<void> {
  if (!uri) return;
  try {
    const dir = getOutboxDir();
    if (!dir || !uri.startsWith(dir)) return;
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // ignore
  }
}

function getDb(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync('taskchat_outbox.db');
    dbInstance.execSync(`
      CREATE TABLE IF NOT EXISTS outbox (
        id TEXT PRIMARY KEY NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }
  return dbInstance;
}

export async function enqueueOutboxItem(item: Omit<OutboxItem, 'id' | 'created_at'> & { id?: string; created_at?: string }): Promise<OutboxItem> {
  const audioUri = await persistTempFile(item.audioUri, 'audio', null, item.audioMime);
  const attachmentUri = await persistTempFile(
    item.attachmentUri,
    'attach',
    item.attachmentName,
    item.attachmentMime
  );

  const record: OutboxItem = {
    ...item,
    id: item.id || item.clientMessageId || uuid(),
    audioUri,
    attachmentUri,
    created_at: item.created_at || new Date().toISOString(),
  };

  const db = getDb();
  db.runSync(
    'INSERT OR REPLACE INTO outbox (id, payload_json, created_at) VALUES (?, ?, ?);',
    [record.id, JSON.stringify(record), record.created_at]
  );
  return record;
}

export async function listOutboxItems(): Promise<OutboxItem[]> {
  try {
    const db = getDb();
    const rows = db.getAllSync<{ payload_json: string }>(
      'SELECT payload_json FROM outbox ORDER BY created_at ASC;'
    );
    const items: OutboxItem[] = [];
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.payload_json);
        if (parsed && parsed.project_id) items.push(parsed as OutboxItem);
      } catch {
        // ignore corrupt row
      }
    }
    return items;
  } catch {
    return [];
  }
}

export async function removeOutboxItem(id: string): Promise<void> {
  try {
    const db = getDb();
    const row = db.getFirstSync<{ payload_json: string }>(
      'SELECT payload_json FROM outbox WHERE id = ?;',
      [id]
    );
    if (row?.payload_json) {
      try {
        const parsed = JSON.parse(row.payload_json) as OutboxItem;
        await safeDeleteFile(parsed.audioUri);
        await safeDeleteFile(parsed.attachmentUri);
      } catch {
        // ignore
      }
    }
    db.runSync('DELETE FROM outbox WHERE id = ?;', [id]);
  } catch {
    // ignore
  }
}

export async function clearOutbox(): Promise<void> {
  try {
    const items = await listOutboxItems();
    for (const item of items) {
      await safeDeleteFile(item.audioUri);
      await safeDeleteFile(item.attachmentUri);
    }
    const db = getDb();
    db.runSync('DELETE FROM outbox;');
  } catch {
    // ignore
  }
}
