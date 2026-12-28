// @vitest-environment jsdom
// VO-06: the recorder's recovery, one-recording-at-a-time lock, storage warning, teleprompter variables and position,
// and presenter zoom / brightness / remembered look, in the real modal markup (jsdom, fake devices and a fake journal).
import { describe, test, expect, beforeEach, vi } from 'vitest';
import { FakeTrack, FakeStream, FakeRecorder } from '../recorder/fakes.js';

const journal = {
  unfinished: [], recovered: null, discarded: [], claimed: new Set(), lockFree: true, storage: null, lockEvents: [],
};
vi.mock('../../../apps/video-outreach/src/lib/recorder/mediapipeAssets.js', () => ({ wasmLoaderPath: '/loader.js', wasmBinaryPath: '/engine.wasm' }));
vi.mock('@vo/lib/recorder/composeBoth.jsx', () => ({ composeBoth: vi.fn(async () => ({ blob: new Blob(['c'], { type: 'video/webm' }), mimeType: 'video/webm' })) }));
vi.mock('@vo/lib/recorder/convert.js', () => ({ trimTake: vi.fn() }));
vi.mock('@vo/lib/recorder/webmDuration.js', () => ({ withWebmDuration: async (b) => b }));
vi.mock('@vo/lib/recorder/levelStream.js', () => ({ levelSources: vi.fn(async (sources) => ({ sources, stops: [], leveled: 0, failed: false })) }));
vi.mock('@vo/lib/recorder/recoveryJournal.js', async (orig) => {
  const real = await orig();
  return {
    ...real,
    listUnfinished: vi.fn(async () => [...journal.unfinished]),
    recoverTake: vi.fn(async (id) => ({ blob: new Blob(['recovered'], { type: 'video/webm' }), seconds: 42, meta: { id, prefix: 'webcam' } })),
    discardTake: vi.fn(async (id) => { journal.discarded.push(id); journal.unfinished = journal.unfinished.filter((m) => m.id !== id); }),
    claimRecovery: vi.fn(async (id) => { if (journal.claimed.has(id)) return null; journal.claimed.add(id); return () => journal.claimed.delete(id); }),
  };
});
const { RecorderModal } = await import('@vo/components/modals/RecorderModal.jsx');
const jr = await import('@vo/lib/recorder/recoveryJournal.js');

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:test'); URL.revokeObjectURL = vi.fn();
  localStorage.clear();
  vi.clearAllMocks();
  Object.assign(journal, { unfinished: [], discarded: [], claimed: new Set(), lockFree: true, storage: null, lockEvents: [] });
  FakeRecorder.all = []; FakeTrack.all = [];
  globalThis.MediaRecorder = FakeRecorder; globalThis.MediaStream = FakeStream;
  // Web Locks and StorageManager as the browser would answer them (the real functions run against these).
  Object.defineProperty(navigator, 'locks', { configurable: true, value: {
    request: async (name, opts, cb) => { if (name === 'ov-recording-session') { journal.lockEvents.push('request'); if (!journal.lockFree) return cb(null); const r = cb({ name }); r?.finally?.(() => journal.lockEvents.push('released')); return r; } return cb({ name }); },
    query: async () => ({ held: [] }),
  } });
  Object.defineProperty(navigator, 'storage', { configurable: true, value: { estimate: async () => journal.storage } });
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      enumerateDevices: () => Promise.resolve([]),
      getDisplayMedia: () => Promise.resolve(new FakeStream([new FakeTrack('video')])),
      getUserMedia: (c) => { const t = []; if (c.video) t.push(new FakeTrack('video')); if (c.audio) t.push(new FakeTrack('audio')); return Promise.resolve(new FakeStream(t)); },
    },
  });
});
const open = (type, o = {}) => { const m = new RecorderModal({ onComplete: vi.fn(), countdown: 0, ...o }); m.recordingType = type; m.open(); return m; };
const click = (m, sel) => m.overlay.querySelector(sel).dispatchEvent(new MouseEvent('click', { bubbles: true }));
const meta = (id, prefix = 'webcam') => ({ id, prefix, mimeType: 'video/webm', startedAt: 1000, updatedAt: 43_000, bytes: 9 });

describe('recording modes and the one-recording-at-a-time lock', () => {
  test.each(['camera', 'screen', 'both', 'audio'])('%s mode records and stops into a review', async (type) => {
    const m = open(type);
    await m.startRecording();
    expect(m.isRecording).toBe(true);
    m.pauseRecording(); expect(m.isPaused).toBe(true);
    m.resumeRecording(); expect(m.isPaused).toBe(false);
    await m.stopRecording();
    await vi.waitFor(() => expect(m.recordedBlob).toBeTruthy());
    m.destroy();
  });

  test('a second recorder is refused while another tab records, and nothing is captured', async () => {
    journal.lockFree = false;
    const m = open('camera');
    await m.startRecording();
    expect(m.isRecording).toBe(false);
    expect(m.notice).toMatch(/Another tab or window is already recording/);
    expect(FakeRecorder.all).toHaveLength(0);
    m.destroy();
  });

  test('the lock is let go when the take stops, so the next take can start', async () => {
    const m = open('audio');
    await m.startRecording();
    expect(journal.lockEvents).toEqual(['request']);
    await m.stopRecording();
    await vi.waitFor(() => expect(journal.lockEvents).toEqual(['request', 'released']));
    m.destroy();
  });

  test('closing the page mid-take is warned about, and a checkpoint is asked for when the page is hidden', async () => {
    const asked = [];
    FakeRecorder.prototype.requestData = function () { asked.push(this.state); };
    const m = open('camera');
    await m.startRecording();
    const e = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    window.dispatchEvent(new Event('pagehide'));
    expect(asked).toEqual(['recording']);
    await m.stopRecording();
    const e2 = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(e2);
    expect(e2.defaultPrevented).toBe(false);
    delete FakeRecorder.prototype.requestData;
    m.destroy();
  });

  test('a low-space device is warned before recording (StorageManager.estimate)', async () => {
    journal.storage = { usage: 0, quota: 100 * 1048576 };
    const m = open('camera');
    await vi.waitFor(() => expect(m.notice).toMatch(/100 MB of space left/));
    m.destroy();
  });

  test('a recovery copy that cannot be written says so while the take goes on', async () => {
    const m = open('camera');
    await m.startRecording();
    m.journalFailed(new Error('full'), { quota: true });
    expect(m.notice).toMatch(/out of space for the crash-recovery copy/);
    expect(m.isRecording).toBe(true);
    m.destroy();
  });
});

describe('recover or delete a cut-off take', () => {
  test('Recover opens it for review but keeps it stored until it is used; using it removes it once', async () => {
    journal.unfinished = [meta('webcam1000.webm')];
    const onConfirm = vi.fn();
    const m = open('camera'); m.onConfirm = onConfirm;
    await vi.waitFor(() => expect(m.overlay.querySelector('[data-recover-take]')).not.toBeNull());
    click(m, '[data-recover-take]');
    await vi.waitFor(() => expect(m.recordedBlob).toBeTruthy());
    expect(journal.discarded).toEqual([]); // a reload now would still offer it
    expect(m.notice).toMatch(/stays on this device/);
    await m.useRecording();
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ action: 'recordingComplete', blob: expect.any(Blob), duration: 42 }));
    expect(journal.discarded).toEqual(['webcam1000.webm']);
  });

  test('closing the window without using a recovered take keeps it for next time', async () => {
    journal.unfinished = [meta('webcam1000.webm')];
    const m = open('camera');
    await vi.waitFor(() => expect(m.overlay.querySelector('[data-recover-take]')).not.toBeNull());
    click(m, '[data-recover-take]');
    await vi.waitFor(() => expect(m.recordedBlob).toBeTruthy());
    m.destroy();
    await new Promise((r) => setTimeout(r, 10));
    expect(journal.discarded).toEqual([]);
    const m2 = open('camera');
    await vi.waitFor(() => expect(m2.overlay.querySelector('[data-recover-take]')).not.toBeNull());
    m2.destroy();
  });

  test('Retake removes the recovery copy; Delete removes an unrecovered one', async () => {
    journal.unfinished = [meta('webcam1000.webm'), meta('audio2000.webm', 'audio')];
    const m = open('camera');
    await vi.waitFor(() => expect(m.overlay.querySelectorAll('[data-recover-row]').length).toBe(2));
    click(m, '[data-recover-discard="1"]');
    await vi.waitFor(() => expect(journal.discarded).toEqual(['audio2000.webm']));
    click(m, '[data-recover-take="0"]');
    await vi.waitFor(() => expect(m.recordedBlob).toBeTruthy());
    m.discardRecording();
    await vi.waitFor(() => expect(journal.discarded).toEqual(['audio2000.webm', 'webcam1000.webm']));
    m.destroy();
  });

  // VO-06: a Screen + Camera take leaves two journal entries with one start time; it must come back as the ONE combined recording.
  describe('Screen + Camera recovery', () => {
    const pair = () => [{ ...meta('webcam5000.webm'), startedAt: 5000 }, { ...meta('display5000.webm', 'display'), startedAt: 5000 }];
    test('the two cut-off files are offered as one Screen and camera take, and recovered as the combined recording', async () => {
      journal.unfinished = pair();
      const m = open('both');
      await vi.waitFor(() => expect(m.overlay.querySelectorAll('[data-recover-row]').length).toBe(1));
      expect(m.overlay.querySelector('[data-recorder-recover]').textContent).toMatch(/Screen and camera/);
      click(m, '[data-recover-take]');
      await vi.waitFor(() => expect(m.recordedBlob).toBeTruthy());
      const { composeBoth } = await import('@vo/lib/recorder/composeBoth.jsx');
      expect(composeBoth).toHaveBeenCalledTimes(1);
      expect(composeBoth.mock.calls[0][0]).toMatchObject({ screen: expect.any(Blob), camera: expect.any(Blob), seconds: 42 });
      expect(m.recordingType).toBe('both'); expect(m.recordedBlob.size).toBe(1); // the composed blob ('c'), not the camera file
      expect(Object.keys(m.trackBlobs).sort()).toEqual(['camera', 'screen']);
      expect(journal.discarded).toEqual([]); // both originals stay until the take is used or discarded
      expect(m.notice).toMatch(/Screen and Camera recording/);
      m.destroy();
    });
    test('the modal is repainted after a combined take is recovered, so it does not stay on "Combining screen and camera"', async () => {
      journal.unfinished = pair();
      const m = open('both');
      await vi.waitFor(() => expect(m.overlay.querySelector('[data-recover-take]')).not.toBeNull());
      const repaint = vi.spyOn(m, 'rerender');
      await m.recoverUnfinished(0);
      expect(m.recordedBlob).toBeTruthy(); expect(m.combining).toBeFalsy();
      expect(repaint).toHaveBeenCalled();
      m.destroy();
    });
    test('if the two files cannot be combined the camera take (with the voice) is used and the screen file is kept', async () => {
      const { composeBoth } = await import('@vo/lib/recorder/composeBoth.jsx');
      composeBoth.mockRejectedValueOnce(new Error('This browser cannot combine them.'));
      journal.unfinished = pair();
      const m = open('both');
      await vi.waitFor(() => expect(m.overlay.querySelector('[data-recover-take]')).not.toBeNull());
      click(m, '[data-recover-take]');
      await vi.waitFor(() => expect(m.recordedBlob).toBeTruthy());
      await vi.waitFor(() => expect(m.notice).toMatch(/camera recording/));
      expect(m.recordedBlob).toBe(m.trackBlobs.camera); expect(m.trackBlobs.screen).toBeInstanceOf(Blob);
      expect(journal.discarded).toEqual([]); // nothing is deleted when composing fails
      m.destroy();
    });
    test('using the recovered combined take removes both stored files once; Delete removes both', async () => {
      journal.unfinished = pair();
      const m = open('both'); m.onConfirm = vi.fn();
      await vi.waitFor(() => expect(m.overlay.querySelector('[data-recover-take]')).not.toBeNull());
      click(m, '[data-recover-take]');
      await vi.waitFor(() => expect(m.recordedBlob).toBeTruthy());
      await m.useRecording();
      expect(journal.discarded.sort()).toEqual(['display5000.webm', 'webcam5000.webm']);
      m.destroy();
      journal.discarded = []; journal.unfinished = pair();
      const m2 = open('both');
      await vi.waitFor(() => expect(m2.overlay.querySelector('[data-recover-discard]')).not.toBeNull());
      click(m2, '[data-recover-discard]');
      await vi.waitFor(() => expect(journal.discarded.sort()).toEqual(['display5000.webm', 'webcam5000.webm']));
      m2.destroy();
    });
    test('a lone camera or screen take (different start times) is still its own take', async () => {
      journal.unfinished = [{ ...meta('webcam1.webm'), startedAt: 1 }, { ...meta('display2.webm', 'display'), startedAt: 2 }];
      const m = open('camera');
      await vi.waitFor(() => expect(m.overlay.querySelectorAll('[data-recover-row]').length).toBe(2));
      m.destroy();
    });
  });

  test('a double click, or a second window, cannot recover the same take twice', async () => {
    journal.unfinished = [meta('webcam1000.webm')];
    const m = open('camera');
    await vi.waitFor(() => expect(m.overlay.querySelector('[data-recover-take]')).not.toBeNull());
    await Promise.all([m.recoverUnfinished(0), m.recoverUnfinished(0)]);
    expect(jr.recoverTake).toHaveBeenCalledTimes(1);
    // Another window holds it.
    journal.claimed.add('webcam1000.webm');
    m.recordedBlob = null; m.recoverable = [meta('webcam1000.webm')];
    await m.recoverUnfinished(0);
    expect(m.recordedBlob).toBeNull();
    expect(m.notice).toMatch(/another window/);
    m.destroy();
  });

  test('a fresh take keeps its recovery copy through review and removes it when used or retaken', async () => {
    const m = open('audio');
    await m.startRecording();
    await m.stopRecording();
    await vi.waitFor(() => expect(m.recordedBlob).toBeTruthy());
    expect(m.cleanups).toHaveLength(1); // still stored: a crash now loses nothing
    m.discardRecording();
    expect(m.cleanups).toHaveLength(0);
    m.destroy();
  });
});

describe('teleprompter: variables, position, restart', () => {
  const prospects = [{ firstName: 'Ann', company: 'Acme' }, { firstName: 'Bob', company: '' }];
  test('the script is read with the chosen prospect filled in, the stored script keeps its tokens', () => {
    const m = open('camera', { script: 'Hi {{firstname}} at {{company}}.', prospects, fallbacks: { company: 'your company' } });
    expect(m.overlay.querySelector('[data-teleprompter]').textContent).toContain('Hi Ann at Acme.');
    m.prospectIndex = 1; m.rerender();
    expect(m.overlay.querySelector('[data-teleprompter]').textContent).toContain('Hi Bob at your company.');
    expect(m.prompter.script).toBe('Hi {{firstname}} at {{company}}.');
    m.destroy();
  });

  test('position and the prospect picker are in the panel and the overlay moves', () => {
    const m = open('camera', { script: 'Hello {{firstname}}', prospects });
    click(m, '[data-action="toggle-prompter"]');
    const sel = m.overlay.querySelector('[data-tp-position]');
    expect([...sel.options].map((o) => o.value)).toEqual(['top', 'middle', 'bottom']);
    expect(m.overlay.querySelector('[data-tp-prospect]')).not.toBeNull();
    expect(m.overlay.querySelector('[data-tp-prospect-box]').textContent).toContain('{{firstname}}');
    sel.value = 'bottom'; sel.dispatchEvent(new Event('change', { bubbles: true }));
    expect(m.overlay.querySelector('[data-teleprompter]').dataset.tpAt).toBe('bottom');
    expect(m.overlay.querySelector('[data-teleprompter]').getAttribute('style')).toContain('top:58%');
    expect(JSON.parse(localStorage.getItem('recorder-teleprompter')).position).toBe('bottom');
    m.destroy();
  });

  test('while recording, Restart script starts reading from the top and Pause script stops it; the script is not part of any recorded stream', async () => {
    const m = open('camera', { script: 'one two three four' });
    click(m, '[data-action="toggle-prompter"]');
    await m.startRecording();
    m.showPrompterPanel = true; m.rerender();
    expect(m.overlay.querySelector('[data-tp-reset]').textContent).toBe('Restart script');
    expect(m.overlay.querySelector('[data-tp-practice]').textContent).toBe('Pause script');
    m.prompterClock.elapsed = () => 5000;
    click(m, '[data-tp-reset]');
    expect(m.prompterRunning).toBe(true);
    click(m, '[data-tp-practice]');
    expect(m.prompterRunning).toBe(false);
    // The recorder is given media streams only: the script is DOM, so it cannot be in the file.
    for (const r of FakeRecorder.all) expect(r.stream).toBeInstanceOf(FakeStream);
    expect(m.overlay.querySelector('[data-teleprompter]').closest('.preview-viewport')).not.toBeNull();
    m.destroy();
  });
});

describe('presenter: zoom, brightness, remembered look, same proportions as the video', () => {
  test('zoom and brightness sliders change and save the camera effects', () => {
    const m = open('camera');
    click(m, '[data-action="toggle-effects"]');
    const slide = (sel, v) => { const el = m.overlay.querySelector(sel); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); };
    slide('[data-fx-zoom]', 1.6); slide('[data-fx-mebright]', 1.2);
    expect(m.effects).toMatchObject({ zoom: 1.6, brightness: 1.2 });
    expect(JSON.parse(localStorage.getItem('recorder-camera-effects'))).toMatchObject({ zoom: 1.6, brightness: 1.2 });
    m.destroy();
  });

  test('the shape, place and size you chose are there next time', () => {
    const m = open('both');
    click(m, '[data-shape="rounded"]');
    const sel = m.overlay.querySelector('[data-cam-pos]'); sel.value = 'top-right'; sel.dispatchEvent(new Event('change', { bubbles: true }));
    const size = m.overlay.querySelector('[data-cam-size]'); size.value = '0.33'; size.dispatchEvent(new Event('input', { bubbles: true }));
    m.destroy();
    const again = open('both');
    expect(again.camShape).toBe('rounded');
    expect(again.camLayout.size).toBeCloseTo(0.33);
    expect(again.camLayout.left).toBeGreaterThan(0.5);
    again.destroy();
  });

  test('the preview window uses the video\'s border and shadow proportions', () => {
    const m = open('both');
    const css = m.overlay.querySelector('[data-cam-window]').getAttribute('style');
    expect(css).toContain(') solid #fff');
    expect(css).toContain('box-sizing:border-box');
    m.destroy();
  });
});
