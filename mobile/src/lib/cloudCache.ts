import * as SQLite from 'expo-sqlite';
import type { WorkspaceSnapshot } from './types';

let dbInstance: SQLite.SQLiteDatabase | null = null;

function getDb(): SQLite.SQLiteDatabase {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync('taskchat_cloud_cache.db');
    dbInstance.execSync(`
      CREATE TABLE IF NOT EXISTS snapshots (
        id TEXT PRIMARY KEY NOT NULL,
        payload_json TEXT NOT NULL,
        saved_at TEXT NOT NULL
      );
    `);
  }
  return dbInstance;
}

export async function saveCloudSnapshotCache(snapshot: WorkspaceSnapshot): Promise<void> {
  if (!snapshot) return;
  try {
    const db = getDb();
    const savedAt = new Date().toISOString();
    const payload = JSON.stringify({
      categories: snapshot.categories || [],
      projects: snapshot.projects || [],
      stickers: snapshot.stickers || [],
      allMessages: (snapshot.allMessages || []).map((m) => {
        const { __payload, __pending, __pendingLabel, __failed, __error, ...clean } = m;
        return clean;
      }),
      savedAt,
    });
    db.runSync(
      'INSERT OR REPLACE INTO snapshots (id, payload_json, saved_at) VALUES (?, ?, ?);',
      ['workspace', payload, savedAt]
    );
  } catch {
    // ignore cache write errors
  }
}

export async function loadCloudSnapshotCache(): Promise<WorkspaceSnapshot | null> {
  try {
    const db = getDb();
    const row = db.getFirstSync<{ payload_json: string; saved_at: string }>(
      'SELECT payload_json, saved_at FROM snapshots WHERE id = ?;',
      ['workspace']
    );
    if (!row?.payload_json) return null;
    const parsed = JSON.parse(row.payload_json);
    if (!parsed || !Array.isArray(parsed.projects)) return null;
    return {
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      projects: parsed.projects,
      stickers: Array.isArray(parsed.stickers) ? parsed.stickers : [],
      allMessages: Array.isArray(parsed.allMessages) ? parsed.allMessages : [],
      savedAt: parsed.savedAt || row.saved_at || '',
    };
  } catch {
    return null;
  }
}

export async function clearCloudSnapshotCache(): Promise<void> {
  try {
    const db = getDb();
    db.runSync('DELETE FROM snapshots;');
  } catch {
    // ignore
  }
}
