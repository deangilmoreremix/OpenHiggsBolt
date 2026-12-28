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
// Below this much free space the recorder warns before a take starts, and a journal that cannot write says so.
export const LOW_STORAGE_BYTES = 500 * 1024 * 1024;
const SESSION_LOCK = 'ov-recording-session';
const RECOVER_LOCK = 'ov-recover:';

/** True for the error a browser raises when the origin's storage is full. */
export const isQuotaError = (err) => !!err && (err.name === 'QuotaExceededError' || err.code === 22 || /quota/i.test(String(err.message || '')));

/** Free space on this device for this site (StorageManager.estimate): { usage, quota, free, low } or null when the browser cannot say. */
export async function storageStatus({ storage = globalThis.navigator?.storage, lowBytes = LOW_STORAGE_BYTES } = {}) {
  try {
    const est = await storage?.estimate?.();
    if (!est || !Number.isFinite(est.quota)) return null;
    const usage = Number(est.usage) || 0;
    const free = Math.max(0, est.quota - usage);
    return { usage, quota: est.quota, free, low: free < lowBytes };
  } catch { return null; }
}

/**
 * One recording at a time across every tab of this site (Web Locks). Resolves to { ok: true, release } when this tab may record,
 * or { ok: false } when another tab holds the lock. Without Web Locks every tab is allowed: the browser cannot tell.
 */
export async function acquireRecordingSession({ locks = globalThis.navigator?.locks } = {}) {
  if (!locks?.request) return { ok: true, release() {} };
  return new Promise((resolve) => {
    let release = () => {};
    const held = new Promise((r) => { release = r; });
    try {
      locks.request(SESSION_LOCK, { ifAvailable: true }, (lock) => {
        if (!lock) { resolve({ ok: false, release() {} }); return undefined; }
        resolve({ ok: true, release: () => release() });
        return held;
      }).catch(() => resolve({ ok: true, release() {} }));
    } catch { resolve({ ok: true, release() {} }); }
  });
}

/**
 * Save what has been recorded so far when the page is hidden, frozen or closed, or when something throws: `fn` is called on each.
 * Returns a function that removes the listeners.
 */
export function onCheckpointEvents(fn, target = globalThis.window) {
  if (!target?.addEventListener) return () => {};
  const hidden = () => { if (target.document?.visibilityState === 'hidden') fn(); };
  const events = [['pagehide', fn], ['freeze', fn], ['error', fn], ['unhandledrejection', fn]];
  events.forEach(([e, h]) => target.addEventListener(e, h));
  target.document?.addEventListener?.('visibilitychange', hidden);
  return () => { events.forEach(([e, h]) => target.removeEventListener(e, h)); target.document?.removeEventListener?.('visibilitychange', hidden); };
}

/** Claim one unfinished take for recovery or deletion, so two tabs (or a double click) cannot both act on it. Returns a release function, or null when someone else has it. */
export async function claimRecovery(id, { locks = globalThis.navigator?.locks } = {}) {
  if (!locks?.request) return () => {};
  return new Promise((resolve) => {
    let release = () => {};
    const held = new Promise((r) => { release = r; });
    try {
      locks.request(RECOVER_LOCK + id, { ifAvailable: true }, (lock) => {
        if (!lock) { resolve(null); return undefined; }
        resolve(() => release());
        return held;
      }).catch(() => resolve(() => {}));
    } catch { resolve(() => {}); }
  });
}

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
export async function startJournal({ id, prefix, mimeType, startedAt = Date.now(), idb = globalThis.indexedDB, now = Date.now, locks = globalThis.navigator?.locks, onError = null } = {}) {
  let db = null;
  try { db = idb ? await open(idb) : null; } catch { db = null; }
  let seq = 0;
  let bytes = 0;
  let chain = Promise.resolve();
  let failed = false;
  const noop = { kind: 'none', add: async () => {}, remove: async () => {}, close() {} };
  if (!db) return noop;
  // A lock held while this take is being recorded: the browser frees it by itself when the tab goes away, so a journal
  // whose lock is gone is a take that was cut off, and one whose lock is held is still being recorded (here or in another tab).
  let unlock = null;
  let unlocked = false;
  const letGo = () => { unlocked = true; unlock?.(); };
  try { locks?.request?.(LOCK + id, () => new Promise((resolve) => { unlock = resolve; if (unlocked) resolve(); }))?.catch?.(() => {}); } catch { /* no lock: the quiet period decides */ }
  const add = (blob) => {
    if (!blob?.size || failed) return chain; // after a failed write later pieces are not stored: a gap would make the recovered file unplayable
    chain = chain.then(async () => {
      if (failed) return;
      try {
        const tx = db.transaction([META, CHUNKS], 'readwrite');
        const n = seq++;
        bytes += blob.size;
        tx.objectStore(CHUNKS).put({ id, seq: n, blob });
        tx.objectStore(META).put({ id, prefix, mimeType, startedAt, updatedAt: now(), chunks: n + 1, bytes });
        await done(tx);
      } catch (err) {
        // The take goes on without a journal. Tell the caller once, so a full disk is not a silent loss of crash protection.
        if (!failed) { failed = true; try { onError?.(err, { quota: isQuotaError(err) }); } catch { /* the listener must not break the take */ } }
      }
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

/**
 * A Screen + Camera take is recorded as two files (the screen and the camera) that start together, so they share one start time and leave
 * two journal entries. This lists such a pair as ONE unfinished take { prefix: 'both', members: { camera, screen } }, so it is recovered as
 * the combined recording and not as two unrelated takes. Anything else (a lone camera, screen or microphone take) is left as it is.
 */
export function groupUnfinished(list = []) {
  const out = []; const used = new Set();
  for (const m of list) {
    if (used.has(m.id)) continue;
    const want = m.prefix === 'webcam' ? 'display' : m.prefix === 'display' ? 'webcam' : null;
    const mate = want ? list.find((o) => o !== m && !used.has(o.id) && o.prefix === want && o.startedAt === m.startedAt) : null;
    if (mate) {
      used.add(m.id); used.add(mate.id);
      const camera = m.prefix === 'webcam' ? m : mate; const screen = m.prefix === 'webcam' ? mate : m;
      out.push({ id: `both:${camera.id}+${screen.id}`, prefix: 'both', mimeType: camera.mimeType, startedAt: m.startedAt, updatedAt: Math.max(m.updatedAt, mate.updatedAt), bytes: (camera.bytes || 0) + (screen.bytes || 0), members: { camera, screen } });
      continue;
    }
    out.push(m);
  }
  return out;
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

export async function discardTake(id, { idb = globalThis.indexedDB, storage = globalThis.navigator?.storage } = {}) {
  const db = await open(idb);
  try { await removeFrom(db, id); } finally { try { db.close(); } catch { /* closed */ } }
  // A take cut off also leaves its half-written file in the browser's private file storage: remove it too.
  try { await (await storage?.getDirectory?.())?.removeEntry(id, { recursive: true }); } catch { /* no such file */ }
}
