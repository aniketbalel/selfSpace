const OUTBOX_DB_NAME = 'taskchat_outbox_db_v1';
const OUTBOX_DB_VERSION = 1;
const OUTBOX_STORE = 'outbox';

function openOutboxDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const req = indexedDB.open(OUTBOX_DB_NAME, OUTBOX_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        const store = db.createObjectStore(OUTBOX_STORE, { keyPath: 'id' });
        store.createIndex('project_id', 'project_id', { unique: false });
        store.createIndex('created_at', 'created_at', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOutboxItem(item) {
  const db = await openOutboxDb();
  if (!db) return item;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readwrite');
    tx.objectStore(OUTBOX_STORE).put(item);
    tx.oncomplete = () => resolve(item);
    tx.onerror = () => reject(tx.error);
  });
}

export async function listOutboxItems(projectId = null) {
  const db = await openOutboxDb();
  if (!db) return [];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readonly');
    const req = tx.objectStore(OUTBOX_STORE).getAll();
    req.onsuccess = () => {
      let items = req.result || [];
      if (projectId) {
        items = items.filter((i) => i.project_id === projectId);
      }
      items.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function removeOutboxItem(id) {
  const db = await openOutboxDb();
  if (!db) return;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readwrite');
    tx.objectStore(OUTBOX_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearOutbox() {
  const db = await openOutboxDb();
  if (!db) return;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, 'readwrite');
    tx.objectStore(OUTBOX_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
