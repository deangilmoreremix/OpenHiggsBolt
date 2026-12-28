// @vitest-environment jsdom
// VO-08: the recorder's eye-contact coach in the real modal markup (jsdom, fake devices). SYNTHETIC: no real face is involved.
import { describe, test, expect, beforeEach, vi } from 'vitest';
import { FakeTrack, FakeStream, FakeRecorder } from '../recorder/fakes.js';

const loop = { starts: 0, stops: 0, opts: null };
vi.mock('../../../apps/video-outreach/src/lib/recorder/mediapipeAssets.js', () => ({ wasmLoaderPath: '/loader.js', wasmBinaryPath: '/engine.wasm' }));
vi.mock('@vo/lib/recorder/composeBoth.jsx', () => ({ composeBoth: vi.fn() }));
vi.mock('@vo/lib/recorder/convert.js', () => ({ trimTake: vi.fn() }));
vi.mock('@vo/lib/recorder/webmDuration.js', () => ({ withWebmDuration: async (b) => b }));
vi.mock('@vo/lib/recorder/levelStream.js', () => ({ levelSources: vi.fn(async (sources) => ({ sources, stops: [], leveled: 0, failed: false })) }));
vi.mock('@vo/lib/recorder/recoveryJournal.js', async (orig) => ({ ...(await orig()), listUnfinished: vi.fn(async () => []) }));
vi.mock('@vo/lib/recorder/gazeLive.js', async (orig) => ({
  ...(await orig()),
  startGazeLoop: (o) => { loop.starts += 1; loop.opts = o; return { stop() { loop.stops += 1; } }; },
}));
const { RecorderModal } = await import('@vo/components/modals/RecorderModal.jsx');

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:test'); URL.revokeObjectURL = vi.fn();
  localStorage.clear(); loop.starts = 0; loop.stops = 0; loop.opts = null;
  FakeRecorder.all = []; FakeTrack.all = [];
  globalThis.MediaRecorder = FakeRecorder; globalThis.MediaStream = FakeStream;
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
    enumerateDevices: () => Promise.resolve([]),
    getDisplayMedia: () => Promise.resolve(new FakeStream([new FakeTrack('video')])),
    getUserMedia: (c) => { const t = []; if (c.video) t.push(new FakeTrack('video')); if (c.audio) t.push(new FakeTrack('audio')); return Promise.resolve(new FakeStream(t)); },
  } });
});
const open = (type = 'camera') => { const m = new RecorderModal({ onComplete: vi.fn(), countdown: 0 }); m.recordingType = type; m.open(); return m; };
const click = (m, sel) => m.overlay.querySelector(sel).dispatchEvent(new MouseEvent('click', { bubbles: true }));
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('Recorder eye-contact coach (VO-08)', () => {
  test('is OFF by default, offered only with a camera, and nothing starts or loads', async () => {
    const m = open('camera'); await flush();
    expect(m.gaze.on).toBe(false);
    const html = m.renderSettingsPanel();
    expect(html).toContain('data-assist="gaze"'); expect(html).not.toMatch(/data-assist="gaze"[^>]*checked/);
    expect(html).not.toContain('data-gaze-controls'); expect(html).toMatch(/does not change your video/);
    expect(m.renderLiveStrip()).toBe('');
    expect(open('screen').renderSettingsPanel()).not.toContain('data-assist="gaze"');
    expect(loop.starts).toBe(0);
    m.destroy();
  });
  test('an old "on" with no download consent in this browser stays off', () => {
    localStorage.setItem('outreach-gaze-coach', '1');
    const m = open('camera'); expect(m.gaze.on).toBe(false); m.destroy();
  });
  test('switching it on asks first; "not now" leaves it off and starts nothing; "yes" remembers it and starts one loop', async () => {
    const m = open('camera'); await flush();
    m.setGazeOn(true);
    expect(m.renderSettingsPanel()).toContain('data-gaze-consent'); expect(m.gaze.on).toBe(false); expect(localStorage.getItem('outreach-gaze-coach')).toBeNull();
    m.rerender(); // a redraw while the question is open starts nothing
    expect(loop.starts).toBe(0);
    m.gazeOptIn = true; m.rerender(); // the panel is only drawn while the settings are open
    m.showSettings = true; m.rerender();
    click(m, '[data-gaze-consent-no]'); await flush();
    expect(m.gaze.on).toBe(false); expect(loop.starts).toBe(0); expect(localStorage.getItem('outreach-vision-consent:face')).toBeNull();
    m.setGazeOn(true); m.rerender();
    click(m, '[data-gaze-consent-yes]'); await flush(); await flush();
    expect(m.gaze.on).toBe(true); expect(localStorage.getItem('outreach-gaze-coach')).toBe('1'); expect(localStorage.getItem('outreach-vision-consent:face')).toBe('1');
    expect(loop.starts).toBe(1); // a redraw never starts a second loop
    m.rerender(); await flush(); expect(loop.starts).toBe(1);
    const html = m.renderSettingsPanel();
    expect(html).toContain('data-gaze-sensitivity'); expect(html).toContain('data-gaze-calibrate'); expect(html).not.toContain('data-gaze-reset');
    expect(m.renderLiveStrip()).toContain('data-gaze-chip');
    m.setGazeSensitivity('strict'); expect(localStorage.getItem('outreach-gaze-sensitivity')).toBe('strict');
    m.destroy(); expect(loop.stops).toBe(1);
  });
  test('switching it off, or closing the recorder, stops the loop and frees the model', async () => {
    localStorage.setItem('outreach-vision-consent:face', '1');
    const m = open('camera'); m.gaze = { ...m.gaze, on: true }; m.rerender(); await flush(); await flush();
    expect(loop.starts).toBe(1);
    m.setGazeOn(false); await flush();
    expect(loop.stops).toBe(1); expect(m.gazeCoach).toBeNull(); expect(localStorage.getItem('outreach-gaze-coach')).toBe('0'); expect(m.renderLiveStrip()).toBe('');
    m.setGazeOn(true); await flush(); await flush(); expect(loop.starts).toBe(2);
    m.destroy(); expect(loop.stops).toBe(2); expect(m.gazeCoach).toBeNull();
  });
  test('the chip shows the state with an "estimated" label; the strip is a DOM layer over the preview (no canvas, video or stream) that never catches clicks', () => {
    const m = open('camera'); m.gaze = { ...m.gaze, on: true };
    m.gazeView = { state: 'reading', marker: { x: 0.2, y: 0.6 }, warning: { text: 'You are reading. Move the script closer.' }, calibration: null };
    const html = m.renderLiveStrip();
    expect(html).toContain('data-gaze-state="reading"'); expect(html).toContain('Reading'); expect(html).toContain('(estimated)');
    expect(html).toContain('data-gaze-lens'); expect(html).toContain('You are reading'); expect(html).toContain('pointer-events:none');
    expect(html).not.toMatch(/<canvas|<video/);
    expect(m.renderViewport()).toContain('data-live-strip'); // inside the preview viewport, beside the teleprompter overlay
    m.gaze = { ...m.gaze, on: false }; m.destroy();
  });
  test('while reading, one-click teleprompter changes appear and apply to the existing settings', () => {
    const m = open('camera'); m.gaze = { ...m.gaze, on: true };
    m.prompter = { ...m.prompter, on: true, script: 'Line one', position: 'bottom', fontSize: 28 };
    m.gazeView = { state: 'reading', marker: null, warning: null, calibration: null };
    const html = m.renderLiveStrip();
    for (const id of ['position-top', 'width-narrow', 'font-smaller']) expect(html).toContain(`data-gaze-apply="${id}"`);
    m.applyGazeAdvice('position-top'); m.applyGazeAdvice('width-narrow'); m.applyGazeAdvice('font-smaller');
    expect(m.prompter.position).toBe('top'); expect(m.prompter.width).toBe('narrow'); expect(m.prompter.fontSize).toBe(24);
    expect(JSON.parse(localStorage.getItem('recorder-teleprompter')).width).toBe('narrow');
    expect(m.renderPrompterOverlay()).toContain('left:28%');
    m.gazeView = { state: 'looking', marker: null, warning: null, calibration: null };
    expect(m.gazeAdvice()).toEqual([]);
    m.gaze = { ...m.gaze, on: false }; m.destroy();
  });
  test('the teleprompter panel has the width setting', () => {
    const m = open('camera');
    expect(m.renderPrompterPanel()).toContain('data-tp-width'); m.destroy();
  });
  test('calibration: only before recording, stores the result, reset clears it, a failure says why', () => {
    const m = open('camera'); m.gaze = { ...m.gaze, on: true }; m.gazeCoach = { startCalibration: vi.fn(), setCalibration: vi.fn(), setSensitivity: vi.fn(), resetTake: vi.fn() };
    m.rerender = vi.fn();
    m.isRecording = true; m.startGazeCalibration();
    expect(m.gazeCoach.startCalibration).not.toHaveBeenCalled(); expect(m.gazeNote).toMatch(/before you start/);
    m.isRecording = false; m.startGazeCalibration();
    expect(m.gazeCoach.startCalibration).toHaveBeenCalled();
    m.finishCalibration({ ok: true, offset: { gaze: 0.05, turn: 0, down: 0.1 }, spread: { gaze: 0.01, turn: 0.01, down: 0.01 }, widen: { gaze: 1, turn: 1, down: 1 }, n: 20 });
    expect(JSON.parse(localStorage.getItem('outreach-gaze-calibration')).offset.down).toBe(0.1);
    expect(m.renderSettingsPanel()).toContain('data-gaze-reset');
    m.resetGazeCalibration(); expect(localStorage.getItem('outreach-gaze-calibration')).toBeNull();
    m.finishCalibration({ ok: false, message: 'Keep still.' }); expect(m.gazeNote).toBe('Keep still.');
    m.gaze = { ...m.gaze, on: false }; m.gazeCoach = null; m.destroy();
  });
  test('a face reading updates the indicator and redraws only when something visible changed', async () => {
    localStorage.setItem('outreach-vision-consent:face', '1');
    const m = open('camera'); m.gaze = { ...m.gaze, on: true }; m.rerender(); await flush(); await flush();
    const paint = vi.spyOn(m, 'paintLiveStrip');
    m.onGazeReading(null, 1000); m.onGazeReading(null, 1125); m.onGazeReading(null, 1250);
    expect(paint.mock.calls.length).toBeLessThanOrEqual(1); // no face stays "no face"
    m.destroy();
  });
});
