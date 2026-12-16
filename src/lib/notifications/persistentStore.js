// src/lib/notifications/persistentStore.js
/**
 * Persistent notification store keyed by notification id.
 *
 * Backed by IndexedDB (db `smartvideo-notifications`, store `notifications`).
 * Falls back to an in-memory map when IndexedDB is unavailable (private mode,
 * older browsers, SSR), so the UI never crashes.
 *
 * A notification row mirrors the public.owner_notifications shape:
 * { id, clerk_user_id, type, category, priority, title, summary, suggestion,
 *   interest, metrics, dedupe_key, read_at, archived_at, expires_at,
 *   created_at, action_url, resource_type, resource_id, ... }
 */

const DB_NAME = 'smartvideo-notifications';
const DB_VERSION = 1;
const STORE_NAME = 'notifications';

class MemoryFallback {
  constructor() {
    this.map = new Map(); // id -> notification
  }

  async save(notification) {
    this.map.set(notification.id, { ...notification });
    return notification.id;
  }

  async get(id) {
    return this.map.get(id) || null;
  }

  async getAll() {
    return [...this.map.values()].sort(
      (a, b) => (b.created_at || 0) - (a.created_at || 0)
    );
  }

  async markRead(id) {
    const n = this.map.get(id);
    if (!n) return 0;
    n.read_at = n.read_at || new Date().toISOString();
    this.map.set(id, n);
    return 1;
  }

  async markUnread(id) {
    const n = this.map.get(id);
    if (!n) return 0;
    n.read_at = null;
    this.map.set(id, n);
    return 1;
  }

  async archive(id, archived = true) {
    const n = this.map.get(id);
    if (!n) return 0;
    n.archived_at = archived ? new Date().toISOString() : null;
    this.map.set(id, n);
    return 1;
  }

  async delete(id) {
    return this.map.delete(id) ? 1 : 0;
  }

  async clear() {
    this.map.clear();
  }
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export class PersistentStore {
  constructor() {
    this.memory = new MemoryFallback();
    this.useMemory = typeof indexedDB === 'undefined';
    this.dbPromise = this.useMemory ? null : openDb();
  }

  async _db() {
    if (this.useMemory) return null;
    return this.dbPromise;
  }

  async save(notification) {
    const row = { ...notification, updated_at: new Date().toISOString() };
    if (this.useMemory) return this.memory.save(row);
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(row);
      tx.oncomplete = () => resolve(row.id);
      tx.onerror = () => reject(tx.error);
    });
  }

  async get(id) {
    if (this.useMemory) return this.memory.get(id);
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result || null);
      tx.onerror = () => reject(tx.error);
    });
  }

  async getAll() {
    if (this.useMemory) return this.memory.getAll();
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const out = [];
      store.openCursor().onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          out.push(cursor.value);
          cursor.continue();
        } else {
          resolve(out.sort((a, b) => (b.created_at || 0) - (a.created_at || 0)));
        }
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  async getUnreadCount() {
    const all = await this.getAll();
    return all.filter((n) => !n.read_at && !n.archived_at).length;
  }

  async getUnreadByCategory() {
    const all = await this.getAll();
    const byCat = {};
    for (const n of all) {
      if (n.read_at || n.archived_at) continue;
      byCat[n.category] = (byCat[n.category] || 0) + 1;
    }
    return byCat;
  }

  async markRead(id) {
    if (this.useMemory) return this.memory.markRead(id);
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const n = getReq.result;
        if (!n) return resolve(0);
        n.read_at = n.read_at || new Date().toISOString();
        store.put(n);
      };
      tx.oncomplete = () => resolve(1);
      tx.onerror = () => reject(tx.error);
    });
  }

  async markUnread(id) {
    if (this.useMemory) return this.memory.markUnread(id);
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const n = getReq.result;
        if (!n) return resolve(0);
        n.read_at = null;
        store.put(n);
      };
      tx.oncomplete = () => resolve(1);
      tx.onerror = () => reject(tx.error);
    });
  }

  async archive(id, archived = true) {
    if (this.useMemory) return this.memory.archive(id, archived);
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const n = getReq.result;
        if (!n) return resolve(0);
        n.archived_at = archived ? new Date().toISOString() : null;
        store.put(n);
      };
      tx.oncomplete = () => resolve(1);
      tx.onerror = () => reject(tx.error);
    });
  }

  async restore(id) {
    return this.archive(id, false);
  }

  async delete(id) {
    if (this.useMemory) return this.memory.delete(id);
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve(1);
      tx.onerror = () => reject(tx.error);
    });
  }

  async clear() {
    if (this.useMemory) return this.memory.clear();
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}
