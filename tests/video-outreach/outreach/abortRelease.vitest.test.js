// @vitest-environment jsdom
// VO-06: the abort branches of the FFmpeg finishing pass, and the export runner's release (idle timeout, never during work, cancel messages).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { finishVideo, cleanVideoSound } from '@vo/lib/outreach/mediaTools.js';
import { createJobGuard } from '@vo/lib/outreach/exportPlan.js';
import { exportModel, releaseExportRunner, exportRunnerState, RUNNER_IDLE_MS } from '@vo/lib/editor/remotion/exportClient.js';

const FINISH = { segments: [[1, 2], [0, 1]] };
const mp4 = () => new Blob(['x'], { type: 'video/mp4' });
const fakeFf = (over = {}) => ({ files: {}, terminate: vi.fn(), on() {}, writeFile: vi.fn(async () => {}), readFile: vi.fn(async () => new Uint8Array([1])), exec: vi.fn(async () => 0), ...over });

describe('FFmpeg finishing pass: abort branches', () => {
  it('an abort BEFORE the tool loads stops at once (nothing is downloaded or started)', async () => {
    const ctl = new AbortController(); ctl.abort();
    await expect(finishVideo(mp4(), { finish: FINISH, duration: 3, signal: ctl.signal })).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('an abort during the run terminates FFmpeg and reports a cancel, not the worker\'s "terminate" failure', async () => {
    const ctl = new AbortController();
    const ff = fakeFf({ exec: vi.fn(() => new Promise((_, reject) => { ff.terminate.mockImplementation(() => reject(new Error('called FFmpeg.terminate()'))); setTimeout(() => ctl.abort(), 0); })) });
    await expect(finishVideo(mp4(), { finish: FINISH, duration: 3, signal: ctl.signal, deps: { ffmpeg: ff } })).rejects.toMatchObject({ name: 'AbortError' });
    expect(ff.terminate).toHaveBeenCalled();
  });
  it('a real failure with no abort is still reported as a failure', async () => {
    const ff = fakeFf({ exec: vi.fn(async () => 1) });
    await expect(finishVideo(mp4(), { finish: FINISH, duration: 3, deps: { ffmpeg: ff } })).rejects.toThrow(/finishing step/);
  });
  it('an abort listener does not stay on the signal after the run, and a supplied FFmpeg is not terminated by a normal finish', async () => {
    const ctl = new AbortController(); const remove = vi.spyOn(ctl.signal, 'removeEventListener');
    const ff = fakeFf();
    await finishVideo(mp4(), { finish: FINISH, duration: 3, signal: ctl.signal, deps: { ffmpeg: ff } });
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(ff.terminate).not.toHaveBeenCalled(); // the caller owns an FFmpeg it passed in
    ctl.abort(); expect(ff.terminate).not.toHaveBeenCalled(); // and the listener is gone
  });
  it('a cancel during noise removal is a cancel (rethrown), not a "skipped" notice', async () => {
    const ctl = new AbortController(); const notes = [];
    const ff = fakeFf();
    const cleanSamples = async () => { ctl.abort(); throw Object.assign(new Error('Stopped'), { name: 'AbortError' }); };
    await expect(finishVideo(mp4(), { finish: { rnnoise: 1 }, duration: 3, signal: ctl.signal, onNotice: (m) => notes.push(m), deps: { ffmpeg: ff, cleanSamples, parseWav16: () => new Float32Array(4), encodeWavBuffer: () => new ArrayBuffer(4) } })).rejects.toMatchObject({ name: 'AbortError' });
    expect(notes).toEqual([]);
  });
  it('noise removal that fails for another reason only skips that step, with a notice', async () => {
    const ff = fakeFf(); const notes = [];
    await finishVideo(mp4(), { finish: { rnnoise: 1, segments: [[1, 2], [0, 1]] }, duration: 3, onNotice: (m) => notes.push(m), deps: { ffmpeg: ff, cleanSamples: async () => { throw new Error('model missing'); }, parseWav16: () => new Float32Array(4), encodeWavBuffer: () => new ArrayBuffer(4) } });
    expect(notes.join(' ')).toMatch(/skipped: model missing/);
  });
  it('cleanVideoSound stops before reading anything when already aborted', async () => {
    const ctl = new AbortController(); ctl.abort(); const ff = fakeFf();
    await expect(cleanVideoSound(ff, 'in.mp4', 1, { signal: ctl.signal, deps: { cleanSamples: vi.fn(), parseWav16: vi.fn(), encodeWavBuffer: vi.fn() } })).rejects.toMatchObject({ name: 'AbortError' });
    expect(ff.exec).not.toHaveBeenCalled();
  });
  it('a cancelled finishing job releases the job guard so Apply works again', async () => {
    const guard = createJobGuard(); const job = guard.start('apply edits');
    const ff = fakeFf({ exec: vi.fn(() => new Promise((_, reject) => { ff.terminate.mockImplementation(() => reject(new Error('called FFmpeg.terminate()'))); })) });
    const run = finishVideo(mp4(), { finish: FINISH, duration: 3, signal: job.signal, deps: { ffmpeg: ff } }).catch((e) => e);
    await vi.waitFor(() => expect(ff.exec).toHaveBeenCalled()); guard.cancel();
    expect((await run).name).toBe('AbortError');
    expect(guard.active).toBe(''); expect(guard.start('apply edits')).toBeTruthy();
  });
});

describe('export runner: release and cancel', () => {
  afterEach(() => { vi.useRealTimers(); releaseExportRunner(); document.body.innerHTML = ''; });
  const runnerFrame = () => document.querySelector('iframe[title="Video export"]');
  const say = (frame, data) => window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, data }));
  async function startExport(options = {}) {
    const p = exportModel({ tracks: [] }, options).catch((e) => e);
    await vi.waitFor(() => expect(runnerFrame()).not.toBeNull());
    const frame = runnerFrame(); const posts = []; frame.contentWindow.postMessage = (m) => { posts.push(m); };
    say(frame, { type: 'runner-ready' });
    await vi.waitFor(() => expect(posts.some((m) => m.type === 'render')).toBe(true));
    return { p, frame, posts, id: posts.find((m) => m.type === 'render').id };
  }
  it('the runner stays while a render runs, is kept for reuse after it, and is removed after the idle time', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { p, frame, id } = await startExport();
    expect(exportRunnerState()).toMatchObject({ present: true, active: 1 });
    expect(releaseExportRunner()).toBe(false); // never while work is running
    say(frame, { type: 'done', id, blob: new Blob(['v']) });
    expect(await p).toBeInstanceOf(Blob);
    expect(exportRunnerState()).toMatchObject({ present: true, active: 0 });
    await vi.advanceTimersByTimeAsync(RUNNER_IDLE_MS - 1000); expect(runnerFrame()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1500); expect(runnerFrame()).toBeNull(); expect(exportRunnerState().present).toBe(false);
  });
  it('a new export during the idle wait keeps the runner (the removal is cancelled)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const a = await startExport(); say(a.frame, { type: 'done', id: a.id, blob: new Blob(['v']) }); await a.p;
    await vi.advanceTimersByTimeAsync(RUNNER_IDLE_MS - 1000);
    const posts = []; runnerFrame().contentWindow.postMessage = (m) => posts.push(m);
    const p2 = exportModel({ tracks: [] }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(5000); // past the first idle deadline: still there, it is in use
    expect(runnerFrame()).not.toBeNull();
    await vi.waitFor(() => expect(posts.some((m) => m.type === 'render')).toBe(true));
    say(runnerFrame(), { type: 'done', id: posts.find((m) => m.type === 'render').id, blob: new Blob(['v']) }); await p2;
  });
  it('a failed render also releases it for the idle timer, and an error reaches the caller', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { p, frame, id } = await startExport();
    say(frame, { type: 'error', id, message: 'encoder failed' });
    expect(await p).toMatchObject({ message: 'encoder failed' });
    expect(exportRunnerState().active).toBe(0);
    await vi.advanceTimersByTimeAsync(RUNNER_IDLE_MS + 10); expect(runnerFrame()).toBeNull();
  });
  it('aborting during a render sends a cancel for that job to the runner', async () => {
    const ctl = new AbortController();
    const { frame, posts, id } = await startExport({ signal: ctl.signal });
    ctl.abort();
    expect(posts).toContainEqual({ type: 'cancel', id });
    say(frame, { type: 'error', id, message: 'Export cancelled' }); // the runner answers with the cancel as an error
    await vi.waitFor(() => expect(exportRunnerState().active).toBe(0));
  });
  it('an export cancelled before the runner is ready never starts a render', async () => {
    const ctl = new AbortController();
    const p = exportModel({ tracks: [] }, { signal: ctl.signal }).catch((e) => e);
    await vi.waitFor(() => expect(runnerFrame()).not.toBeNull());
    const frame = runnerFrame(); const posts = []; frame.contentWindow.postMessage = (m) => posts.push(m);
    ctl.abort(); say(frame, { type: 'runner-ready' });
    expect(await p).toMatchObject({ message: 'Export cancelled' });
    expect(posts.some((m) => m.type === 'render')).toBe(false);
    expect(exportRunnerState().active).toBe(0);
  });
});
