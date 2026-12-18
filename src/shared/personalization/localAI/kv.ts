/**
 * Tiny IndexedDB key-value helper (get / set / del / keys) for the local-AI caches: generated speech, batch checkpoints and videos, face tracks.
 * Native IndexedDB on purpose: this repo does not depend on idb-keyval. Every caller falls back to memory when this throws (private mode, blocked storage).
 */
const DB = 'personalization-local-ai'
const STORE = 'kv'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB is unavailable.'))
    req.onblocked = () => reject(new Error('IndexedDB is blocked.'))
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(req.result)
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed.'))
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write was aborted.'))
    })
  } finally { db.close() }
}

export const get = <T = unknown>(key: string): Promise<T | undefined> => run<T | undefined>('readonly', (s) => s.get(key) as IDBRequest<T | undefined>)
export const set = (key: string, value: unknown): Promise<void> => run<IDBValidKey>('readwrite', (s) => s.put(value, key)).then(() => undefined)
export const del = (key: string): Promise<void> => run<undefined>('readwrite', (s) => s.delete(key)).then(() => undefined)
export const keys = (): Promise<IDBValidKey[]> => run<IDBValidKey[]>('readonly', (s) => s.getAllKeys())
