// Runs in Node (not jsdom): fake-indexeddb must clone real Blobs the way a browser's IndexedDB does.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, it, expect, beforeEach } from 'vitest';
import { startJournal, listUnfinished, recoverTake, discardTake } from '@vo/lib/recorder/recoveryJournal.js';
import { startMediaRecorder } from '@vo/lib/recorder/startRecorder.js';
import { FakeRecorder, FakeStream, FakeTrack, fakeOpfs } from './fakes.js';

const blobText = (b) => b.text();

let idb;
beforeEach(() => { idb = new IDBFactory(); FakeRecorder.all = []; });
const base = { id: 'webcam1000.webm', prefix: 'webcam', mimeType: 'video/webm' };

describe('recovery journal: a take cut off mid-way can be recovered', () => {
  it('stores every piece, and recovery joins them in order into one file of the right type', async () => {
    let t = 1000;
    const j = await startJournal({ ...base, startedAt: 1000, idb, now: () => t });
    for (const [i, text] of ['A', 'B', 'C'].entries()) { t = 1000 + (i + 1) * 10_000; await j.add(new Blob([text])); }
    const [meta] = await listUnfinished({ idb, now: () => t + 60_000 });
    expect(meta).toMatchObject({ id: base.id, prefix: 'webcam', chunks: 3, bytes: 3, startedAt: 1000, updatedAt: 31_000 });
    const out = await recoverTake(base.id, { idb });
    expect(out.blob.type).toBe('video/webm');
    expect(await blobText(out.blob)).toBe('ABC');
    expect(out.seconds).toBe(30);
  });

  it('a take that ended normally leaves nothing behind', async () => {
    const j = await startJournal({ ...base, idb });
    await j.add(new Blob(['x']));
    await j.remove();
    expect(await listUnfinished({ idb, quietMs: 0 })).toEqual([]);
  });

  it('leaves out a recording that is still being written (another tab) and the one running now', async () => {
    let t = 5000;
    const a = await startJournal({ ...base, id: 'webcam5000.webm', startedAt: 5000, idb, now: () => t });
    await a.add(new Blob(['x']));
    const b = await startJournal({ ...base, id: 'audio1.webm', prefix: 'audio', startedAt: 1, idb, now: () => -60_000 });
    await b.add(new Blob(['y']));
    expect((await listUnfinished({ idb, now: () => t + 5_000 })).map((m) => m.id)).toEqual(['audio1.webm']);
    expect((await listUnfinished({ idb, now: () => t + 60_000, skipStartedAt: 5000 })).map((m) => m.id)).toEqual(['audio1.webm']);
    expect((await listUnfinished({ idb, now: () => t + 60_000 })).map((m) => m.id)).toEqual(['audio1.webm', 'webcam5000.webm']);
  });

  it('delete removes the pieces; recovering something that is gone says so', async () => {
    const j = await startJournal({ ...base, idb });
    await j.add(new Blob(['x']));
    await discardTake(base.id, { idb });
    await expect(recoverTake(base.id, { idb })).rejects.toThrow(/no longer stored/);
  });

  it('with no IndexedDB the take still records: the journal does nothing', async () => {
    const j = await startJournal({ ...base, idb: null });
    expect(j.kind).toBe('none');
    await j.add(new Blob(['x']));
    await j.remove();
    expect(await listUnfinished({ idb: null })).toEqual([]);
  });
});

describe('Web Locks: a take that is still being recorded is told apart from one that was cut off', () => {
  // A stand-in for navigator.locks: held names are those requested and not yet released; a "crash" frees them without a call to remove().
  const fakeLocks = () => {
    const held = new Map();
    return {
      held,
      request: (name, cb) => { const p = new Promise((r) => held.set(name, r)); const out = Promise.resolve(cb()); out.then(() => held.delete(name)); held.get(name); return out; },
      query: async () => ({ held: [...held.keys()].map((name) => ({ name })) }),
    };
  };

  it('while recording the journal is not offered, however old it is; after the tab is gone it is, at once', async () => {
    const locks = fakeLocks();
    const j = await startJournal({ ...base, startedAt: 1, idb, locks, now: () => 1 });
    await j.add(new Blob(['x']));
    expect((await listUnfinished({ idb, locks, now: () => 10 ** 9 })).length).toBe(0);
    j.close(); // the tab goes away: the browser frees its locks
    await new Promise((r) => setTimeout(r, 0));
    expect((await listUnfinished({ idb, locks, now: () => 2 })).map((m) => m.id)).toEqual([base.id]);
  });
});

describe('the recorder journals each piece beside the file storage', () => {
  const stream = () => new FakeStream([new FakeTrack('video'), new FakeTrack('audio')]);

  it('a crash after two pieces leaves a recoverable take; a normal stop and release leaves none', async () => {
    const { storage } = fakeOpfs();
    const crashed = await startMediaRecorder({ prefix: 'webcam', timestamp: 111, stream: stream(), Recorder: FakeRecorder, storage, journalIdb: idb });
    crashed.recorder.flush('one'); crashed.recorder.flush('two');
    await new Promise((r) => setTimeout(r, 30));
    const found = await listUnfinished({ idb, quietMs: 0 });
    expect(found.map((m) => m.id)).toEqual(['webcam111.mp4']);
    expect(await blobText((await recoverTake('webcam111.mp4', { idb })).blob)).toBe('onetwo');

    await discardTake('webcam111.mp4', { idb });
    const ok = await startMediaRecorder({ prefix: 'webcam', timestamp: 222, stream: stream(), Recorder: FakeRecorder, storage, journalIdb: idb });
    ok.recorder.flush('one');
    const take = await ok.stopAndWaitUntilDone();
    await take.releaseData();
    expect(await listUnfinished({ idb, quietMs: 0 })).toEqual([]);
  });
});
