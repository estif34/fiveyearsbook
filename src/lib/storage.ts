import type { SnapshotMeta, StoredSnapshot } from './types';

const DB_NAME = 'fiveyearsbook-storage';
const DB_VERSION = 1;
const STATE_STORE = 'state';
const SNAPSHOT_STORE = 'snapshots';
export const MAX_SNAPSHOTS = 20;

let dbPromise: Promise<IDBDatabase> | null = null;

// In-memory fallback only if IndexedDB itself is blocked by the browser.
// Tracked explicitly so the UI can warn users that data is NOT persisted to disk.
const memoryFallback = new Map<string, unknown>();
let usingMemoryFallback = false;

export function getStorageBackend(): 'indexeddb' | 'memory-only' {
  return usingMemoryFallback ? 'memory-only' : 'indexeddb';
}

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this environment.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STATE_STORE)) {
        db.createObjectStore(STATE_STORE);
      }
      if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) {
        const store = db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close();
      resolve(req.result);
    };
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
    req.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another tab.'));
  });
  return dbPromise;
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
  });
}

export async function loadDatabaseBytes(): Promise<Uint8Array | null> {
  try {
    const db = await openDb();
    const tx = db.transaction(STATE_STORE, 'readonly');
    const val = await idbRequest(tx.objectStore(STATE_STORE).get('sqlite'));
    return val ? new Uint8Array(val) : null;
  } catch {
    usingMemoryFallback = true;
    const val = memoryFallback.get('sqlite') as Uint8Array | undefined;
    return val ? new Uint8Array(val) : null;
  }
}

export async function saveDatabaseBytes(bytes: Uint8Array): Promise<void> {
  const copy = new Uint8Array(bytes);
  try {
    const db = await openDb();
    const tx = db.transaction(STATE_STORE, 'readwrite');
    tx.objectStore(STATE_STORE).put(copy, 'sqlite');
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to persist database'));
      tx.onabort = () => reject(tx.error || new Error('Database save aborted'));
    });
    usingMemoryFallback = false;
    memoryFallback.delete('sqlite');
  } catch (err) {
    usingMemoryFallback = true;
    console.warn('IndexedDB save unavailable; keeping database in memory for this session.', err);
    memoryFallback.set('sqlite', copy);
  }
}

export async function listSnapshots(): Promise<SnapshotMeta[]> {
  try {
    const db = await openDb();
    const tx = db.transaction(SNAPSHOT_STORE, 'readonly');
    const all = (await idbRequest(tx.objectStore(SNAPSHOT_STORE).getAll())) as StoredSnapshot[];
    return all
      .map(({ id, createdAt, reason, entryCount, sizeBytes }) => ({ id, createdAt, reason, entryCount, sizeBytes }))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  } catch {
    return [];
  }
}

export async function saveSnapshot(snapshot: StoredSnapshot): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
    const store = tx.objectStore(SNAPSHOT_STORE);
    store.put({ ...snapshot, bytes: new Uint8Array(snapshot.bytes) });
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    await pruneSnapshots(MAX_SNAPSHOTS);
  } catch (err) {
    console.warn('Could not save local snapshot.', err);
  }
}

export async function getSnapshot(id: string): Promise<StoredSnapshot | null> {
  try {
    const db = await openDb();
    const tx = db.transaction(SNAPSHOT_STORE, 'readonly');
    const res = await idbRequest(tx.objectStore(SNAPSHOT_STORE).get(id));
    return res ? ({ ...res, bytes: new Uint8Array(res.bytes) } as StoredSnapshot) : null;
  } catch {
    return null;
  }
}

export async function deleteSnapshot(id: string): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(SNAPSHOT_STORE, 'readwrite');
    tx.objectStore(SNAPSHOT_STORE).delete(id);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

async function pruneSnapshots(max: number): Promise<void> {
  const all = await listSnapshots();
  if (all.length <= max) return;
  const toRemove = all.slice(max);
  for (const item of toRemove) {
    await deleteSnapshot(item.id);
  }
}

export async function clearAllLocalData(): Promise<void> {
  memoryFallback.clear();
  usingMemoryFallback = false;
  try {
    const db = await openDb();
    const tx = db.transaction([STATE_STORE, SNAPSHOT_STORE], 'readwrite');
    tx.objectStore(STATE_STORE).clear();
    tx.objectStore(SNAPSHOT_STORE).clear();
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}
