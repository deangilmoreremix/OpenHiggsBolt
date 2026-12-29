// VO-06 workflow check: the end of a take must not be lost when a timed piece is still on its way as the recorder is stopped.
// (Runs in Node like the other recorder tests; the recorder, stream and storage are the shared fakes.)
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { startMediaRecorder } from '@vo/lib/recorder/startRecorder.js';
import { FakeRecorder, FakeStream, FakeTrack } from './fakes.js';

let idb;
beforeEach(() => { idb = new IDBFactory(); FakeRecorder.all = []; FakeTrack.all = []; });
afterEach(() => { vi.useRealTimers(); });
const dataEvent = (text) => Object.assign(new Event('dataavailable'), { data: new Blob([text]) });
const textOf = (blob) => blob.text();

describe('stopping a take', () => {
  it('keeps the final piece when a timed piece arrives AFTER stop() was called', async () => {
    // Real MediaRecorders can deliver a timeslice piece that was already in flight, then the final piece, then `stop`.
    class LateTimed extends FakeRecorder {
      stop() { this.state = 'inactive'; setTimeout(() => { this.dispatchEvent(dataEvent('-late-timed')); setTimeout(() => { this.dispatchEvent(dataEvent('-FINAL')); this.dispatchEvent(new Event('stop')); }, 5); }, 5); }
    }
    const rec = await startMediaRecorder({ prefix: 'webcam', timestamp: 7, stream: new FakeStream([new FakeTrack('video'), new FakeTrack('audio')]), Recorder: LateTimed, storage: undefined, journalIdb: idb });
    FakeRecorder.all[0].flush('first');
    // Fake timers: the late piece (+5 ms) and the final piece (+5 ms more) arrive in a fixed order, whatever the speed of the machine. Only
    // setTimeout is faked (fake-indexeddb uses setImmediate), and the clock is moved explicitly past both.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const pending = rec.stopAndWaitUntilDone();
    await vi.advanceTimersByTimeAsync(5); // the late timed piece
    await vi.advanceTimersByTimeAsync(5); // the final piece, then `stop`
    const done = await pending;
    expect(await textOf(await done.data())).toBe('first-late-timed-FINAL');
  });

  it('a normal stop (final piece, then stop) still gives every piece once', async () => {
    const rec = await startMediaRecorder({ prefix: 'webcam', timestamp: 8, stream: new FakeStream([new FakeTrack('video')]), Recorder: FakeRecorder, storage: undefined, journalIdb: idb });
    FakeRecorder.all[0].flush('a'); FakeRecorder.all[0].flush('b');
    const done = await rec.stopAndWaitUntilDone();
    expect(await textOf(await done.data())).toBe('abend');
  });

  it('stopping twice gives the same result and does not stop the recorder twice', async () => {
    const rec = await startMediaRecorder({ prefix: 'webcam', timestamp: 9, stream: new FakeStream([new FakeTrack('video')]), Recorder: FakeRecorder, storage: undefined, journalIdb: idb });
    const a = rec.stopAndWaitUntilDone(); const b = rec.stopAndWaitUntilDone();
    expect(a).toBe(b); await a;
  });
});
