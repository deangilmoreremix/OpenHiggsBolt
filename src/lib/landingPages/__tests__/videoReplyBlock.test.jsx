// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.hoisted(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
import { puckConfig } from '../puck/config.jsx';
import { PageContext } from '../puck/context.js';
import { VideoReply } from '../puck/videoReply.jsx';
import { REPLY_STOP_BYTES, REPLY_MAX_BYTES } from '../videoReply.js';

const props = { heading: 'Reply', subtext: 'Say hi', buttonLabel: 'Record my reply', thanks: 'Sent!', askName: true, askEmail: true, maxSeconds: 30 };
let roots = []; let tracks; let rec; let recOpts;
class FakeRecorder {
  static isTypeSupported(m) { return m === 'video/webm'; }
  constructor(stream, opts) { recOpts = opts; this.stream = stream; this.mimeType = opts?.mimeType || 'video/webm'; this.state = 'inactive'; rec = this; }
  start() { this.state = 'recording'; }
  stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 9, 9, 9, 9])], { type: 'video/webm' }) }); this.onstop?.(); }
}
const mount = (ctx, p = props) => { const el = document.createElement('div'); document.body.appendChild(el); const r = createRoot(el); roots.push(r); act(() => r.render(<PageContext.Provider value={{ page: { id: 'page123456' }, tokens: {}, handlers: {}, preview: false, ...ctx }}><VideoReply {...p} /></PageContext.Provider>)); return el; };
const click = async (el, text) => { const b = [...el.querySelectorAll('button')].find((x) => x.textContent.includes(text)); await act(async () => { b.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); };

beforeEach(() => {
  tracks = [{ stop: vi.fn() }, { stop: vi.fn() }];
  Object.defineProperty(globalThis.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(async () => ({ getTracks: () => tracks })) } });
  globalThis.MediaRecorder = FakeRecorder;
  window.MediaRecorder = FakeRecorder;
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
  URL.createObjectURL = vi.fn(() => 'blob:fake'); URL.revokeObjectURL = vi.fn();
  HTMLMediaElement.prototype.play = vi.fn(async () => {});
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
});
afterEach(() => { roots.splice(0).forEach((r) => { try { act(() => r.unmount()); } catch { /* gone */ } }); vi.useRealTimers(); });

const tickAndSubmit = (el) => { const box = el.querySelector('input[name="consent"]'); if (box && !box.checked) box.click(); el.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); };

describe('VideoReply block', () => {
  it('sends nothing until the visitor ticks consent, then sends the consent wording and the take length', async () => {
    const onVideoReply = vi.fn(async () => ({ ok: true }));
    const el = mount({ handlers: { onVideoReply } });
    await click(el, 'Record my reply'); await act(async () => { vi.advanceTimersByTime(3000); }); await click(el, 'Stop recording');
    await act(async () => { el.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(onVideoReply).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]').textContent).toMatch(/consent/);
    await act(async () => { tickAndSubmit(el); });
    expect(onVideoReply.mock.calls[0][1]).toMatchObject({ consentText: expect.stringMatching(/agree/), durationS: expect.any(Number) });
  });
  it('is in the Puck config, in the Sections group', () => {
    expect(puckConfig.components.VideoReply.defaultProps.maxSeconds).toBe(60);
    expect(puckConfig.categories.sections.components).toContain('VideoReply');
  });
  it('records, shows a preview, sends the clip with the answers, then thanks the visitor and releases the camera', async () => {
    const onVideoReply = vi.fn(async () => ({ ok: true }));
    const el = mount({ handlers: { onVideoReply } });
    await click(el, 'Record my reply');
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({ video: { facingMode: 'user' }, audio: true });
    expect(el.querySelector('[role="timer"]')).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(3000); });
    await click(el, 'Stop recording');
    expect(tracks.every((t) => t.stop.mock.calls.length === 1)).toBe(true);        // camera and microphone released
    expect(el.querySelector('video[aria-label="Your recording"]').getAttribute('src')).toBe('blob:fake');
    expect(onVideoReply).not.toHaveBeenCalled();                                   // nothing is sent until Send
    const form = el.querySelector('form');
    form.querySelector('input[name="name"]').value = 'Ann';
    form.querySelector('input[name="email"]').value = 'ann@example.com';
    await act(async () => { tickAndSubmit(el); });
    expect(onVideoReply).toHaveBeenCalledTimes(1);
    const [blob, who] = onVideoReply.mock.calls[0];
    expect(blob.type).toBe('video/webm'); expect(blob.size).toBeGreaterThan(0);
    expect(who).toMatchObject({ name: 'Ann', email: 'ann@example.com' }); expect(who.submissionId).toBeTruthy();
    expect(el.textContent).toContain('Sent!');
  });
  it('stops by itself at the time limit', async () => {
    const el = mount({ handlers: { onVideoReply: vi.fn() } }, { ...props, maxSeconds: 10 });
    await click(el, 'Record my reply');
    await act(async () => { vi.advanceTimersByTime(10500); });
    expect(rec.state).toBe('inactive');
    expect(el.querySelector('video[aria-label="Your recording"]')).toBeTruthy();
  });
  it('lets the visitor record again, and keeps the clip when sending fails (with the retry and the same submission id)', async () => {
    const onVideoReply = vi.fn().mockResolvedValueOnce({ error: 'Could not send.' }).mockResolvedValueOnce({ ok: true });
    const el = mount({ handlers: { onVideoReply } });
    await click(el, 'Record my reply'); await act(async () => { vi.advanceTimersByTime(2000); }); await click(el, 'Stop recording');
    await act(async () => { tickAndSubmit(el); });
    expect(el.querySelector('[role="alert"]').textContent).toBe('Could not send.');
    expect(el.querySelector('video[aria-label="Your recording"]')).toBeTruthy();    // still there to retry
    await act(async () => { tickAndSubmit(el); });
    expect(onVideoReply.mock.calls[1][1].submissionId).toBe(onVideoReply.mock.calls[0][1].submissionId);
    expect(el.textContent).toContain('Sent!');
    const again = mount({ handlers: { onVideoReply } });
    await click(again, 'Record my reply'); await act(async () => { vi.advanceTimersByTime(2000); }); await click(again, 'Stop recording');
    await click(again, 'Record again');
    expect(again.querySelector('video[aria-label="Your recording"]')).toBeNull();
  });
  it('explains a blocked camera and still offers a file choice', async () => {
    navigator.mediaDevices.getUserMedia.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NotAllowedError' }));
    const el = mount({ handlers: {} });
    await click(el, 'Record my reply');
    expect(el.querySelector('[role="alert"]').textContent).toMatch(/blocked/);
    expect(el.querySelector('input[type="file"]')).toBeTruthy();
  });
  it('without a camera API it offers only the device file picker, with the reason', () => {
    Object.defineProperty(globalThis.navigator, 'mediaDevices', { configurable: true, value: undefined });
    const el = mount({ handlers: {} });
    expect([...el.querySelectorAll('button')].some((b) => b.textContent.includes('Record my reply'))).toBe(false);
    expect(el.querySelector('input[type="file"]').getAttribute('accept')).toContain('video/mp4');
    expect(el.textContent).toMatch(/camera/);
  });
  it('rejects a chosen file of the wrong type, and in the editor preview nothing can start', async () => {
    const el = mount({ handlers: {} });
    const input = el.querySelector('input[type="file"]');
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], 'a.png', { type: 'image/png' })] });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(el.querySelector('[role="alert"]').textContent).toMatch(/WebM or MP4/);
    const pv = mount({ handlers: {}, preview: true });
    expect([...pv.querySelectorAll('button')].find((b) => b.textContent.includes('Record my reply')).disabled).toBe(true);
    expect(pv.textContent).toMatch(/Preview only/);
  });

  it('records at fixed bitrates, never with the capture attribute, and keeps one persistent live region for the result', async () => {
    const el = mount({ handlers: { onVideoReply: vi.fn(async () => ({ ok: true })) } });
    expect(el.querySelector('input[type="file"]').hasAttribute('capture')).toBe(false);
    const live = el.querySelector('p[role="status"]');
    expect(live).toBeTruthy(); expect(live.textContent).toBe('');
    await click(el, 'Record my reply');
    expect(recOpts).toMatchObject({ videoBitsPerSecond: 1_500_000, audioBitsPerSecond: 64_000, mimeType: 'video/webm' });
    await act(async () => { vi.advanceTimersByTime(2000); }); await click(el, 'Stop recording');
    await act(async () => { tickAndSubmit(el); });
    expect(el.querySelector('p[role="status"]')).toBe(live);              // the same node, now holding the message
    expect(live.textContent).toBe('Sent!');
  });
  it('stops by itself, with a visible note, when the recorded bytes approach the upload limit', async () => {
    const el = mount({ handlers: { onVideoReply: vi.fn() } });
    await click(el, 'Record my reply');
    expect(rec.state).toBe('recording');
    await act(async () => { vi.advanceTimersByTime(2000); });
    await act(async () => { rec.ondataavailable({ data: new Blob([new Uint8Array(REPLY_STOP_BYTES)], { type: 'video/webm' }) }); });
    expect(rec.state).toBe('inactive');
    expect(el.querySelector('video[aria-label="Your recording"]')).toBeTruthy();
    expect(el.textContent).toMatch(/stopped automatically/);
    expect(REPLY_STOP_BYTES).toBeLessThan(REPLY_MAX_BYTES);
  });
  it('moves focus to the first control of each step', async () => {
    const el = mount({ handlers: { onVideoReply: vi.fn(async () => ({ ok: true })) } });
    expect(document.activeElement).toBe(document.body);                   // nothing is stolen on load
    await click(el, 'Record my reply');
    expect(document.activeElement.textContent).toBe('Stop recording');
    await act(async () => { vi.advanceTimersByTime(2000); }); await click(el, 'Stop recording');
    expect(document.activeElement).toBe(el.querySelector('video[aria-label="Your recording"]'));
    await act(async () => { tickAndSubmit(el); });
    expect(document.activeElement).toBe(el.querySelector('p[role="status"]'));
    const again = mount({ handlers: {} });
    navigator.mediaDevices.getUserMedia.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NotAllowedError' }));
    await click(again, 'Record my reply');
    expect(document.activeElement.textContent).toBe('Record my reply');   // back to the first control after an error
  });
  it('closes a camera that opens after the block was removed, and starts no recorder', async () => {
    let open; const made = [];
    navigator.mediaDevices.getUserMedia.mockImplementationOnce(() => new Promise((res) => { open = () => res({ getTracks: () => tracks }); }));
    rec = undefined;
    const el = mount({ handlers: {} });
    await click(el, 'Record my reply');
    roots.splice(0).forEach((r) => act(() => r.unmount()));
    await act(async () => { open(); });
    expect(tracks.every((t) => t.stop.mock.calls.length === 1)).toBe(true);
    expect(rec).toBeUndefined();
    expect(made).toEqual([]);
  });
  it('drops a take that errors: no truncated clip reaches review and the camera is released', async () => {
    const el = mount({ handlers: {} });
    await click(el, 'Record my reply');
    await act(async () => { vi.advanceTimersByTime(2000); });
    await act(async () => { rec.onerror(); });
    expect(el.querySelector('video[aria-label="Your recording"]')).toBeNull();
    expect(el.querySelector('[role="alert"]').textContent).toMatch(/stopped unexpectedly/);
    expect(tracks.every((t) => t.stop.mock.calls.length >= 1)).toBe(true);
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
  it('revokes the preview URL on unmount, and creates none when removed mid-recording', async () => {
    const a = mount({ handlers: {} });
    await click(a, 'Record my reply'); await act(async () => { vi.advanceTimersByTime(2000); });
    roots.splice(0).forEach((r) => act(() => r.unmount()));
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    const b = mount({ handlers: {} });
    await click(b, 'Record my reply'); await act(async () => { vi.advanceTimersByTime(2000); }); await click(b, 'Stop recording');
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    roots.splice(0).forEach((r) => act(() => r.unmount()));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');
  });
});
