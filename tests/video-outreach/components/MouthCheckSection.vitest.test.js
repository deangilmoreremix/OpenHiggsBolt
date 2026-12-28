// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createEyeCheck } from '@vo/components/outreach/EyeContactReport.js';
import { speechEnvelope } from '@vo/lib/outreach/mouthCheck.js';
import { scanMouthWindow, greetingEnvelope } from '@vo/lib/recorder/mouthScan.js';

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const button = (label) => { const b = el('button', '', label); b.type = 'button'; return b; };
const $ = (s) => document.querySelector(s);
const SR = 8000;
const audio = speechEnvelope(Float32Array.from({ length: 3 * SR }, (_, i) => (Math.floor((i / SR) * 8) % 2 === 0 ? 0.3 : 0.01)), SR);
const frames = (fn) => Array.from({ length: 30 }, (_, i) => { const t = (i + 0.5) / 10; return { t, mouth: fn(t) }; });
const still = frames(() => ({ jawOpen: 0.01, mouthClose: 0, mouthFunnel: 0, mouthPucker: 0 }));
const diff = frames((t) => ({ jawOpen: 0.02 + 0.16 * (Math.floor(t * 5.3) % 2 === 0 ? 1 : 0.1), mouthClose: 0, mouthFunnel: 0, mouthPucker: 0 }));

function make({ result = still, consent = true, stored = {}, greeting = { url: 'g.wav', seconds: 3 }, options } = {}) {
  const state = { url: 'blob:a', greeting };
  const store = { getItem: (k) => stored[k] ?? null, setItem: (k, v) => { stored[k] = String(v); } };
  const scan = vi.fn(async (u, o) => { o.onProgress?.({ message: 'Checking the opening… 3 of 30 frames' }); return { frames: result, failed: 0 }; });
  const eyeScan = vi.fn();
  const ask = vi.fn(async () => consent);
  const loadGreeting = vi.fn(async () => audio);
  const rerender = () => document.body.replaceChildren(ec.render());
  const ec = createEyeCheck({ el, button, getUrl: () => state.url, getDuration: () => 30, scan: eyeScan, ask, rerender, seek: () => true, storage: store,
    mouth: { getGreeting: () => state.greeting, getVideoSeconds: () => 30, scan, loadGreeting, options } });
  rerender();
  return { ec, state, scan, eyeScan, ask, loadGreeting, stored };
}

describe('Greeting vs mouth section (VO-09, SYNTHETIC frames: no real face, no real voice)', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('sits inside the existing eye-contact card, runs only on request, and is off without the option', () => {
    const { scan, ask } = make();
    expect($('[data-outreach-eye-check] [data-outreach-mouth-check]')).toBeTruthy();
    expect($('[data-outreach-mouth-check]').textContent).toMatch(/would play over a moving mouth/);
    expect($('[data-outreach-mouth-check]').textContent).toMatch(/does not lip-sync or change your video/);
    expect(scan).not.toHaveBeenCalled(); expect(ask).not.toHaveBeenCalled();
    const bare = createEyeCheck({ el, button, getUrl: () => 'x', getDuration: () => 1, scan: vi.fn(), ask: vi.fn(), rerender: () => {}, seek: () => true });
    expect(bare.render().querySelector('[data-outreach-mouth-check]')).toBeNull();
  });

  it('needs a greeting first', () => {
    make({ greeting: null });
    expect($('[data-mouth-check-run]').disabled).toBe(true);
    expect($('[data-outreach-mouth-check]').textContent).toMatch(/Make the greeting first/);
  });

  it('asks for the face-model consent (same key) then shows an estimated ok verdict and timeline for a still mouth', async () => {
    const { ec, ask, scan, stored, loadGreeting } = make();
    $('[data-mouth-check-run]').click();
    await vi.waitFor(() => expect(ec.mouth.state()?.state).toBe('done'));
    expect(ask).toHaveBeenCalledTimes(1); expect(stored['outreach-vision-consent:face']).toBe('1');
    expect(scan.mock.calls[0][1].seconds).toBe(3); expect(loadGreeting).toHaveBeenCalledWith('g.wav');
    const t = $('[data-outreach-mouth-check]').textContent;
    expect(t).toMatch(/Looks fine \(estimated\)/); expect(t).toMatch(/mostly still/);
    expect($('[data-mouth-timeline]')).toBeTruthy(); expect($('[data-mouth-row]').children).toHaveLength(30);
    expect($('[data-mouth-advice]')).toBeNull();
  });

  it('a talking mouth out of step shows risky and the safe options as text, with no paid action switched on', async () => {
    const wired = vi.fn();
    const { ec } = make({ result: diff, stored: { 'outreach-vision-consent:face': '1' }, options: { 'name-card': wired, 'paid-lipsync': wired } });
    $('[data-mouth-check-run]').click();
    await vi.waitFor(() => expect(ec.mouth.state()?.state).toBe('done'));
    expect($('[data-outreach-mouth-check]').textContent).toMatch(/May look out of sync \(estimated\)/);
    expect([...document.querySelectorAll('[data-mouth-option]')].map((n) => n.getAttribute('data-mouth-option'))).toEqual(['name-card', 'cover', 'rerecord-name', 'paid-lipsync']);
    expect(document.querySelector('[data-mouth-option="name-card"] button')).toBeTruthy();
    expect(document.querySelector('[data-mouth-option="paid-lipsync"] button')).toBeNull(); // information only
    expect(document.querySelector('[data-mouth-option="cover"] button')).toBeNull(); // no handler wired
    document.querySelector('[data-mouth-option="name-card"] button').click(); expect(wired).toHaveBeenCalledTimes(1);
  });

  it('declined consent never loads or scans anything', async () => {
    const { ec, scan, loadGreeting } = make({ consent: false });
    $('[data-mouth-check-run]').click();
    await vi.waitFor(() => expect(ec.mouth.state()?.state).toBe('error'));
    expect(scan).not.toHaveBeenCalled(); expect(loadGreeting).not.toHaveBeenCalled();
    expect($('[data-outreach-mouth-check]').textContent).toMatch(/face model was not downloaded/);
  });

  it('a result belongs to its recording and greeting', async () => {
    const { ec, state } = make({ stored: { 'outreach-vision-consent:face': '1' } });
    $('[data-mouth-check-run]').click();
    await vi.waitFor(() => expect(ec.mouth.state()?.state).toBe('done'));
    state.greeting = { url: 'g2.wav', seconds: 3 }; document.body.replaceChildren(ec.render());
    expect(ec.mouth.state()).toBeNull();
  });
});

describe('mouthScan (browser side, with stand-ins)', () => {
  it('reads only the window, one frame at a time, and releases the model and the video', async () => {
    const release = vi.fn(); const close = vi.fn(); const seen = [];
    const handle = { detect: vi.fn(() => ({ landmarks: Array.from({ length: 478 }, () => ({ x: 0, y: 0, z: 0 })), blendshapes: { categories: [{ categoryName: 'jawOpen', score: 0.1 }] } })), release };
    const seeker = () => ({ at: async (t) => { seen.push(t); return { videoWidth: 10 }; }, close });
    const r = await scanMouthWindow('v', { seconds: 2, acquire: async () => handle, seeker });
    expect(r.frames).toHaveLength(20); expect(Math.max(...seen)).toBeLessThan(2); expect(r.frames[0].mouth.jawOpen).toBe(0.1);
    expect(release).toHaveBeenCalledTimes(1); expect(close).toHaveBeenCalledTimes(1);
  });
  it('releases even when stopped, and a face with no mouth scores is just no reading', async () => {
    const release = vi.fn(); const close = vi.fn(); const ctrl = new AbortController();
    const handle = { detect: () => ({ landmarks: Array.from({ length: 478 }, () => ({ x: 0, y: 0, z: 0 })), blendshapes: null }), release };
    const seeker = () => ({ at: async () => { ctrl.abort(); return { videoWidth: 1 }; }, close });
    await expect(scanMouthWindow('v', { seconds: 2, acquire: async () => handle, seeker, signal: ctrl.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(release).toHaveBeenCalledTimes(1); expect(close).toHaveBeenCalledTimes(1);
  });
  it('decodes the greeting into an envelope on this device', async () => {
    const decode = async () => ({ getChannelData: () => new Float32Array(SR).fill(0.2), sampleRate: SR, duration: 1 });
    const e = await greetingEnvelope('g', { fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) }), decode });
    expect(e.duration).toBe(1); expect(e.env[5]).toBeCloseTo(0.2, 3);
    await expect(greetingEnvelope('g', { fetchImpl: async () => ({ ok: false, status: 404 }) })).rejects.toThrow(/404/);
  });
});
