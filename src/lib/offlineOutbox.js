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
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
}

function runOutboxTx(db, mode, fn) {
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
      const tx = db.transaction(OUTBOX_STORE, mode);
      const maybeReq = fn(tx.objectStore(OUTBOX_STORE), (val) => {
        result = val;
      });
      if (maybeReq) {
        maybeReq.onerror = () => done(reject, maybeReq.error || new Error('Outbox request failed'));
      }
      tx.oncomplete = () => done(resolve, result);
      tx.onerror = () => done(reject, tx.error || new Error('Outbox transaction failed'));
      tx.onabort = () => done(reject, tx.error || new Error('Outbox transaction aborted'));
    } catch (err) {
      done(reject, err);
    }
  });
}

export async function enqueueOutboxItem(item) {
  const db = await openOutboxDb();
  if (!db) return item;
  return runOutboxTx(db, 'readwrite', (store, setResult) => {
    setResult(item);
    return store.put(item);
  });
}

export async function listOutboxItems(projectId = null) {
  const db = await openOutboxDb();
  if (!db) return [];
  return runOutboxTx(db, 'readonly', (store, setResult) => {
    setResult([]);
    const req = store.getAll();
    req.onsuccess = () => {
      let items = req.result || [];
      if (projectId) {
        items = items.filter((i) => i.project_id === projectId);
      }
      items.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
      setResult(items);
    };
    return req;
  });
}

export async function removeOutboxItem(id) {
  const db = await openOutboxDb();
  if (!db) return;
  await runOutboxTx(db, 'readwrite', (store) => store.delete(id));
}

export async function clearOutbox() {
  const db = await openOutboxDb();
  if (!db) return;
  await runOutboxTx(db, 'readwrite', (store) => store.clear());
}
