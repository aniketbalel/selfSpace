const CLOUD_CACHE_DB_NAME = 'taskchat_cloud_cache_db_v1';
const CLOUD_CACHE_DB_VERSION = 1;
const CLOUD_CACHE_STORE = 'workspace_cache';
const WORKSPACE_RECORD_ID = 'workspace';

function openCacheDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const req = indexedDB.open(CLOUD_CACHE_DB_NAME, CLOUD_CACHE_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CLOUD_CACHE_STORE)) {
        db.createObjectStore(CLOUD_CACHE_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
}

function runCacheTx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let result;
    const done = (cb, val) => {
      if (settled) return;
      settled = true;
      try {
        db.close();
      } catch {
        // ignore close errors
      }
      cb(val);
    };
    try {
      const tx = db.transaction(CLOUD_CACHE_STORE, mode);
      const maybeReq = fn(tx.objectStore(CLOUD_CACHE_STORE), (val) => {
        result = val;
      });
      if (maybeReq) {
        maybeReq.onerror = () => done(reject, maybeReq.error || new Error('Cloud cache request failed'));
      }
      tx.oncomplete = () => done(resolve, result);
      tx.onerror = () => done(reject, tx.error || new Error('Cloud cache transaction failed'));
      tx.onabort = () => done(reject, tx.error || new Error('Cloud cache transaction aborted'));
    } catch (err) {
      done(reject, err);
    }
  });
}

export function sanitizeSnapshotForCache(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  return {
    id: WORKSPACE_RECORD_ID,
    categories: Array.isArray(snapshot.categories) ? snapshot.categories : [],
    projects: Array.isArray(snapshot.projects) ? snapshot.projects : [],
    stickers: Array.isArray(snapshot.stickers) ? snapshot.stickers : [],
    allMessages: Array.isArray(snapshot.allMessages) ? snapshot.allMessages : [],
    savedAt: new Date().toISOString(),
  };
}

export async function saveCloudSnapshotCache(snapshot) {
  const payload = sanitizeSnapshotForCache(snapshot);
  if (!payload) return;
  try {
    const db = await openCacheDb();
    if (!db) return;
    await runCacheTx(db, 'readwrite', (store) => store.put(payload));
  } catch {
    // ignore cache write errors
  }
}

export async function loadCloudSnapshotCache() {
  try {
    const db = await openCacheDb();
    if (!db) return null;
    return await runCacheTx(db, 'readonly', (store, setResult) => {
      setResult(null);
      const req = store.get(WORKSPACE_RECORD_ID);
      req.onsuccess = () => {
        const rec = req.result;
        if (rec && Array.isArray(rec.projects) && Array.isArray(rec.allMessages)) {
          setResult(rec);
        }
      };
      return req;
    });
  } catch {
    return null;
  }
}

export async function clearCloudSnapshotCache() {
  try {
    const db = await openCacheDb();
    if (!db) return;
    await runCacheTx(db, 'readwrite', (store) => store.delete(WORKSPACE_RECORD_ID));
  } catch {
    // ignore cache clear errors
  }
}
