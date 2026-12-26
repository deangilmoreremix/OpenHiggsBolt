// Crash recovery for a recording. The recorder saves a take to the browser's private file storage as it
// goes, but that file is only committed when the take is closed: if the tab crashes, the browser is
// closed or the computer sleeps for good mid-take, the file never appears. So every 10-second piece of
// the recording is also copied into IndexedDB here, and removed again when the take ends normally.
// On the next visit, whatever is still in the journal is an unfinished take that can be recovered.
//
// Pieces of a MediaRecorder stream are not separate videos: joined in order they are the recording.
// Nothing here touches the network. A journal that fails (storage full, private window) is silent:
// the take itself is never affected.

const DB_NAME = 'ov-recorder-recovery';
const META = 'meta';
const CHUNKS = 'chunks';
const LOCK = 'ov-recording:';
// Without the Web Locks API, a journal written to more recently than this may belong to a recording in another tab.
export const QUIET_MS = 30_000;

function open(idb) {
  return new Promise((resolve, reject) => {
    const req = idb.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(CHUNKS)) db.createObjectStore(CHUNKS, { keyPath: ['id', 'seq'] });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error || new Error('journal write aborted'));
});
const ask = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });

/** The journal of one take: add() each piece as it arrives, remove() when the take ends normally. Never throws. */
export async function startJournal({ id, prefix, mimeType, startedAt = Date.now(), idb = globalThis.indexedDB, now = Date.now, locks = globalThis.navigator?.locks } = {}) {
  let db = null;
  try { db = idb ? await open(idb) : null; } catch { db = null; }
  let seq = 0;
  let bytes = 0;
  let chain = Promise.resolve();
  const noop = { kind: 'none', add: async () => {}, remove: async () => {}, close() {} };
  if (!db) return noop;
  // A lock held while this take is being recorded: the browser frees it by itself when the tab goes away, so a journal
  // whose lock is gone is a take that was cut off, and one whose lock is held is still being recorded (here or in another tab).
  let unlock = null;
  let unlocked = false;
  const letGo = () => { unlocked = true; unlock?.(); };
  try { locks?.request?.(LOCK + id, () => new Promise((resolve) => { unlock = resolve; if (unlocked) resolve(); }))?.catch?.(() => {}); } catch { /* no lock: the quiet period decides */ }
  const add = (blob) => {
    if (!blob?.size) return chain;
    chain = chain.then(async () => {
      try {
        const tx = db.transaction([META, CHUNKS], 'readwrite');
        const n = seq++;
        bytes += blob.size;
        tx.objectStore(CHUNKS).put({ id, seq: n, blob });
        tx.objectStore(META).put({ id, prefix, mimeType, startedAt, updatedAt: now(), chunks: n + 1, bytes });
        await done(tx);
      } catch { /* the take goes on without a journal */ }
    });
    return chain;
  };
  const remove = async () => {
    await chain;
    try { await removeFrom(db, id); } catch { /* already gone */ }
    letGo();
    try { db.close(); } catch { /* closed */ }
  };
  return { kind: 'indexeddb', add, remove, close: () => { letGo(); try { db.close(); } catch { /* closed */ } } };
}

async function removeFrom(db, id) {
  const tx = db.transaction([META, CHUNKS], 'readwrite');
  tx.objectStore(META).delete(id);
  const range = IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
  tx.objectStore(CHUNKS).delete(range);
  await done(tx);
}

async function heldLocks(locks) {
  try { const q = await locks?.query?.(); return q ? new Set((q.held || []).map((l) => l.name)) : null; } catch { return null; }
}

/** Unfinished takes left behind: oldest first. `skipStartedAt` leaves out the recording happening now. */
export async function listUnfinished({ idb = globalThis.indexedDB, now = Date.now, quietMs = QUIET_MS, skipStartedAt = null, locks = globalThis.navigator?.locks } = {}) {
  if (!idb) return [];
  let db;
  try { db = await open(idb); } catch { return []; }
  try {
    const all = await ask(db.transaction(META).objectStore(META).getAll());
    const held = await heldLocks(locks); // null: this browser has no Web Locks, so the quiet period decides
    return all
      .filter((m) => m.bytes > 0 && m.startedAt !== skipStartedAt && (held ? !held.has(LOCK + m.id) : now() - m.updatedAt >= quietMs))
      .sort((a, b) => a.startedAt - b.startedAt);
  } catch { return []; } finally { try { db.close(); } catch { /* closed */ } }
}

/** The recording so far, as one file, from the journal's pieces in order. */
export async function recoverTake(id, { idb = globalThis.indexedDB } = {}) {
  const db = await open(idb);
  try {
    const meta = await ask(db.transaction(META).objectStore(META).get(id));
    if (!meta) throw new Error('That recording is no longer stored on this device.');
    const rows = await ask(db.transaction(CHUNKS).objectStore(CHUNKS).getAll(IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER])));
    rows.sort((a, b) => a.seq - b.seq);
    if (!rows.length) throw new Error('Nothing was saved for that recording.');
    return { blob: new Blob(rows.map((r) => r.blob), { type: meta.mimeType }), meta, seconds: Math.max(0, (meta.updatedAt - meta.startedAt) / 1000) };
  } finally { try { db.close(); } catch { /* closed */ } }
}

export async function discardTake(id, { idb = globalThis.indexedDB } = {}) {
  const db = await open(idb);
  try { await removeFrom(db, id); } finally { try { db.close(); } catch { /* closed */ } }
}
