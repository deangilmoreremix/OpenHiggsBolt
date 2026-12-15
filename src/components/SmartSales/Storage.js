'use client';

/**
 * IndexedDB storage for SmartSales free mode.
 * Namespaced by authenticated customer identity. Fail-soft if IndexedDB unavailable.
 * Never stores provider API keys.
 */

const DB_NAME = 'smartsales-v1';
const STORE_NAME = 'records';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
  });
  return dbPromise;
}

function customerKey(customerId: string): string {
  return `customer:${customerId}`;
}

export interface PracticeRecord {
  id: string;
  customerId: string;
  industryId: string;
  difficulty: string;
  score: number;
  durationSec: number;
  wpm: number;
  fillerCount: number;
  questionCount: number;
  closingCount: number;
  transcript: string;
  createdAt: number;
}

export interface QuizResult {
  id: string;
  customerId: string;
  lessonId: string;
  score: number;
  total: number;
  createdAt: number;
}

export interface CoachingRecord {
  id: string;
  customerId: string;
  metric: string;
  value: number;
  createdAt: number;
}

export interface StorageAPI {
  savePractice: (record: Omit<PracticeRecord, 'id' | 'createdAt'> & { customerId: string }) => Promise<void>;
  getPractices: (customerId: string) => Promise<PracticeRecord[]>;
  deletePractice: (id: string, customerId: string) => Promise<void>;
  clearPractices: (customerId: string) => Promise<void>;
  saveQuiz: (record: Omit<QuizResult, 'id' | 'createdAt'> & { customerId: string }) => Promise<void>;
  getQuizzes: (customerId: string) => Promise<QuizResult[]>;
  saveCoaching: (record: Omit<CoachingRecord, 'id' | 'createdAt'> & { customerId: string }) => Promise<void>;
  getCoaching: (customerId: string) => Promise<CoachingRecord[]>;
  clearAll: (customerId: string) => Promise<void>;
  exportData: (customerId: string) => Promise<string>;
  importData: (customerId: string, json: string) => Promise<void>;
  getStorageUsage: (customerId: string) => Promise<number>;
}

export async function smartsalesStorage(customerId: string): Promise<StorageAPI> {
  const db = await openDB();
  const prefix = customerKey(customerId);

  const tx = (mode: IDBTransactionMode) => db.transaction(STORE_NAME, mode);
  const store = (mode: IDBTransactionMode) => tx(mode).objectStore(STORE_NAME);

  const getByPrefix = async (mode: IDBTransactionMode): Promise<any[]> => {
    const s = store(mode);
    const results: any[] = [];
    return new Promise((resolve, reject) => {
      const request = s.openCursor();
      request.onsuccess = (e) => {
        const cursor = (e.target as IDBRequest).result;
        if (cursor) {
          const val: any = cursor.value;
          if (val.customerId === customerId) results.push(val);
          cursor.continue();
        } else {
          resolve(results);
        }
      };
      request.onerror = () => reject(request.error);
    });
  };

  return {
    savePractice: async (record) => {
      const s = store('readwrite');
      await new Promise((resolve, reject) => {
        const req = s.add({ id: `${prefix}:practice:${Date.now()}`, customerId, createdAt: Date.now(), ...record });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },
    getPractices: async (cid) => {
      const results = await getByPrefix('readonly');
      return results
        .filter((r) => r.type === 'practice' && r.customerId === cid)
        .sort((a, b) => b.createdAt - a.createdAt);
    },
    deletePractice: async (id, cid) => {
      const s = store('readwrite');
      await new Promise((resolve, reject) => {
        const req = s.delete(id);
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
      });
    },
    clearPractices: async (cid) => {
      const s = store('readwrite');
      await new Promise((resolve, reject) => {
        const request = s.openCursor();
        request.onsuccess = (e) => {
          const cursor = (e.target as IDBRequest).result;
          if (cursor) {
            const val: any = cursor.value;
            if (val.customerId === cid && val.type === 'practice') cursor.delete();
            cursor.continue();
          } else resolve(true);
        };
        request.onerror = () => reject(request.error);
      });
    },
    saveQuiz: async (record) => {
      const s = store('readwrite');
      await new Promise((resolve, reject) => {
        const req = s.add({ id: `${prefix}:quiz:${Date.now()}`, customerId, type: 'quiz', createdAt: Date.now(), ...record });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },
    getQuizzes: async (cid) => {
      const results = await getByPrefix('readonly');
      return results
        .filter((r) => r.type === 'quiz' && r.customerId === cid)
        .sort((a, b) => b.createdAt - a.createdAt);
    },
    saveCoaching: async (record) => {
      const s = store('readwrite');
      await new Promise((resolve, reject) => {
        const req = s.add({ id: `${prefix}:coaching:${Date.now()}`, customerId, type: 'coaching', createdAt: Date.now(), ...record });
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },
    getCoaching: async (cid) => {
      const results = await getByPrefix('readonly');
      return results
        .filter((r) => r.type === 'coaching' && r.customerId === cid)
        .sort((a, b) => b.createdAt - a.createdAt);
    },
    clearAll: async (cid) => {
      const s = store('readwrite');
      await new Promise((resolve, reject) => {
        const request = s.openCursor();
        request.onsuccess = (e) => {
          const cursor = (e.target as IDBRequest).result;
          if (cursor) {
            const val: any = cursor.value;
            if (val.customerId === cid) cursor.delete();
            cursor.continue();
          } else resolve(true);
        };
        request.onerror = () => reject(request.error);
      });
    },
    exportData: async (cid) => {
      const results = await getByPrefix('readonly');
      const data = results.filter((r) => r.customerId === cid);
      return JSON.stringify(data, null, 2);
    },
    importData: async (cid, json) => {
      const s = store('readwrite');
      const parsed = JSON.parse(json);
      for (const item of parsed) {
        if (item.customerId === cid) {
          await new Promise((resolve, reject) => {
            const req = s.put(item);
            req.onsuccess = () => resolve(true);
            req.onerror = () => reject(req.error);
          });
        }
      }
    },
    getStorageUsage: async (cid) => {
      const results = await getByPrefix('readonly');
      const data = results.filter((r) => r.customerId === cid);
      return new Blob([JSON.stringify(data)]).size;
    },
  };
}
