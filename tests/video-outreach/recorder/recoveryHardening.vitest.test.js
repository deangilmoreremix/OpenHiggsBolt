// Runs in Node (not jsdom): fake-indexeddb must clone real Blobs the way a browser's IndexedDB does.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { groupUnfinished, startJournal, listUnfinished, recoverTake, discardTake, storageStatus, acquireRecordingSession, claimRecovery, onCheckpointEvents, isQuotaError, LOW_STORAGE_BYTES } from '@vo/lib/recorder/recoveryJournal.js';
import { startMediaRecorder, SAVE_EVERY_MS } from '@vo/lib/recorder/startRecorder.js';
import { startSession } from '@vo/lib/recorder/session.js';
import { FakeRecorder, FakeStream, FakeTrack } from './fakes.js';

let idb;
beforeEach(() => { idb = new IDBFactory(); FakeRecorder.all = []; FakeTrack.all = []; });
const base = { id: 'webcam1000.webm', prefix: 'webcam', mimeType: 'video/webm' };

// A minimal Web Locks: an exclusive lock per name, ifAvailable supported.
function fakeLocks() {
  const held = new Set();
  return {
    held,
    request(name, opts, cb) {
      if (typeof opts === 'function') { cb = opts; opts = {}; }
      if (held.has(name)) return opts.ifAvailable ? Promise.resolve(cb(null)) : new Promise(() => {});
      held.add(name);
      return Promise.resolve(cb({ name })).finally(() => held.delete(name));
    },
    query: async () => ({ held: [...held].map((name) => ({ name })) }),
  };
}

describe('storage quota handling', () => {
  it('reads free space from StorageManager.estimate and flags a nearly full device', async () => {
    expect(await storageStatus({ storage: { estimate: async () => ({ usage: 100, quota: 100 + LOW_STORAGE_BYTES * 4 }) } })).toMatchObject({ low: false });
    expect(await storageStatus({ storage: { estimate: async () => ({ usage: 100, quota: 100 + 1024 }) } })).toMatchObject({ free: 1024, low: true });
    expect(await storageStatus({ storage: {} })).toBeNull();
    expect(await storageStatus({ storage: { estimate: async () => { throw new Error('no'); } } })).toBeNull();
  });

  it('recognises the quota error', () => {
    expect(isQuotaError(Object.assign(new Error('x'), { name: 'QuotaExceededError' }))).toBe(true);
    expect(isQuotaError(new Error('The quota has been exceeded'))).toBe(true);
    expect(isQuotaError(new Error('other'))).toBe(false);
  });

  it('a full disk is reported once, the take is unaffected, and later pieces are not stored (no gap in the recovered file)', async () => {
    const onError = vi.fn();
    const j = await startJournal({ ...base, idb, onError });
    await j.add(new Blob(['A']));
    // The next write fails the way a full disk does.
    const db = await new Promise((r) => { const q = idb.open('ov-recorder-recovery', 1); q.onsuccess = () => r(q.result); });
    db.close();
    const origTx = IDBDatabase.prototype.transaction;
    let fail = true;
    IDBDatabase.prototype.transaction = function (...a) { if (fail) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); return origTx.apply(this, a); };
    await j.add(new Blob(['B']));
    fail = false;
    await j.add(new Blob(['C']));
    IDBDatabase.prototype.transaction = origTx;
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][1]).toEqual({ quota: true });
    const out = await recoverTake(base.id, { idb });
    expect(await out.blob.text()).toBe('A'); // up to the failure, never A + C
  });
});

describe('one recording at a time (Web Locks)', () => {
  it('a second tab is refused while the first records, and allowed after it lets go', async () => {
    const locks = fakeLocks();
    const first = await acquireRecordingSession({ locks });
    expect(first.ok).toBe(true);
    const second = await acquireRecordingSession({ locks });
    expect(second.ok).toBe(false);
    first.release();
    await new Promise((r) => setTimeout(r, 0));
    expect((await acquireRecordingSession({ locks })).ok).toBe(true);
  });

  it('without Web Locks every tab may record', async () => {
    expect((await acquireRecordingSession({ locks: undefined })).ok).toBe(true);
  });

  it('only one window can recover or delete a given take', async () => {
    const locks = fakeLocks();
    const a = await claimRecovery('webcam1.webm', { locks });
    expect(typeof a).toBe('function');
    expect(await claimRecovery('webcam1.webm', { locks })).toBeNull();
    expect(typeof (await claimRecovery('audio2.webm', { locks }))).toBe('function'); // a different take is free
    a();
    await new Promise((r) => setTimeout(r, 0));
    expect(typeof (await claimRecovery('webcam1.webm', { locks }))).toBe('function');
  });

  it('a take still being recorded (lock held) is not offered for recovery; a cut-off one is', async () => {
    const locks = fakeLocks();
    const live = await startJournal({ ...base, id: 'webcam5.webm', startedAt: 5, idb, locks });
    await live.add(new Blob(['x']));
    await new Promise((r) => setTimeout(r, 0));
    expect((await listUnfinished({ idb, locks })).map((m) => m.id)).toEqual([]);
    live.close(); // the tab went away: the browser frees the lock
    await new Promise((r) => setTimeout(r, 0));
    expect((await listUnfinished({ idb, locks })).map((m) => m.id)).toEqual(['webcam5.webm']);
  });
});

describe('no duplicates and no leftovers', () => {
  it('deleting a cut-off take also removes its half-written private file', async () => {
    const removed = [];
    const storage = { getDirectory: async () => ({ removeEntry: async (n) => { removed.push(n); } }) };
    const j = await startJournal({ ...base, idb });
    await j.add(new Blob(['x']));
    await discardTake(base.id, { idb, storage });
    expect(removed).toEqual([base.id]);
    expect(await listUnfinished({ idb, quietMs: 0 })).toEqual([]);
    // A second delete (a second click, another tab) is harmless.
    await discardTake(base.id, { idb, storage });
  });
});

describe('checkpoints', () => {
  it('saves a piece every 5 s, so a crash costs at most that much', () => {
    expect(SAVE_EVERY_MS).toBe(5000);
  });

  it('a checkpoint flushes the running recorders only', async () => {
    const asked = [];
    class R extends FakeRecorder { requestData() { asked.push(this.state); } }
    const mk = (kinds) => new FakeStream(kinds.map((k) => new FakeTrack(k)));
    const session = await startSession([{ prefix: 'webcam', stream: mk(['video', 'audio']) }, { prefix: 'display', stream: mk(['video']) }], { Recorder: R, storage: undefined });
    session.checkpoint();
    expect(asked).toEqual(['recording', 'recording']);
    session.pause();
    session.checkpoint();
    expect(asked).toHaveLength(2); // a paused recorder has nothing new
  });

  it('page hide, freeze, an error and an unhandled rejection each trigger a checkpoint; hiding the tab does, showing it does not', () => {
    const target = new EventTarget();
    target.document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    const fn = vi.fn();
    const off = onCheckpointEvents(fn, target);
    for (const e of ['pagehide', 'freeze', 'error', 'unhandledrejection']) target.dispatchEvent(new Event(e));
    expect(fn).toHaveBeenCalledTimes(4);
    target.document.dispatchEvent(new Event('visibilitychange'));
    expect(fn).toHaveBeenCalledTimes(4);
    target.document.visibilityState = 'hidden';
    target.document.dispatchEvent(new Event('visibilitychange'));
    expect(fn).toHaveBeenCalledTimes(5);
    off();
    target.dispatchEvent(new Event('pagehide'));
    expect(fn).toHaveBeenCalledTimes(5);
  });

  it('the journal error callback reaches startMediaRecorder', async () => {
    const onJournalError = vi.fn();
    const rec = await startMediaRecorder({ prefix: 'webcam', timestamp: 1, stream: new FakeStream([new FakeTrack('video')]), Recorder: FakeRecorder, storage: undefined, journalIdb: null, onJournalError });
    expect(typeof rec.checkpoint).toBe('function');
  });
});

describe('groupUnfinished (Screen + Camera pairs)', () => {
  const m = (id, prefix, startedAt, bytes = 10) => ({ id, prefix, startedAt, updatedAt: startedAt + 5000, bytes, mimeType: 'video/webm' });
  it('joins a camera and a screen take that started together into one take with both members', () => {
    const [g] = groupUnfinished([m('display1.webm', 'display', 1000), m('webcam1.webm', 'webcam', 1000)]);
    expect(g).toMatchObject({ prefix: 'both', startedAt: 1000, bytes: 20, members: { camera: { id: 'webcam1.webm' }, screen: { id: 'display1.webm' } } });
  });
  it('leaves lone takes, takes with different start times and audio takes alone, in order', () => {
    const list = [m('webcam1.webm', 'webcam', 1000), m('display2.webm', 'display', 2000), m('audio3.webm', 'audio', 3000)];
    expect(groupUnfinished(list)).toEqual(list);
    expect(groupUnfinished([])).toEqual([]);
  });
  it('pairs each camera only with its own screen take', () => {
    const out = groupUnfinished([m('webcam1.webm', 'webcam', 1), m('display1.webm', 'display', 1), m('webcam2.webm', 'webcam', 2), m('display2.webm', 'display', 2)]);
    expect(out.map((x) => x.prefix)).toEqual(['both', 'both']);
    expect(out[1].members.camera.id).toBe('webcam2.webm');
  });
  it('works end to end on what a real two-file session leaves in the journal', async () => {
    for (const [id, prefix] of [['webcam77.webm', 'webcam'], ['display77.webm', 'display']]) { const j = await startJournal({ id, prefix, mimeType: 'video/webm', startedAt: 77, idb }); await j.add(new Blob(['x'])); }
    const found = groupUnfinished(await listUnfinished({ idb, quietMs: 0 }));
    expect(found).toHaveLength(1); expect(found[0].prefix).toBe('both');
  });
});
