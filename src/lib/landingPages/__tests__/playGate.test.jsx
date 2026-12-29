// @vitest-environment jsdom
// Loading is not a play: an autoplayed muted start records nothing until the visitor interacts.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createPlayGate } from '../enhance/playGate.js';
import { VideoPlayer } from '../puck/components.jsx';
import { PageContext } from '../puck/context.js';
import { createTracker } from '../tracker.js';

beforeEach(() => { try { window.sessionStorage.clear(); } catch { /* none */ } document.body.innerHTML = ''; });
const VIDEO = 'https://x.supabase.co/storage/v1/object/public/uploads/u/clip.mp4';
const ev = (v, name, init) => act(() => { v.dispatchEvent(new Event(name, init)); });
const at = (v, t) => { Object.defineProperty(v, 'currentTime', { value: t, writable: true, configurable: true }); ev(v, 'timeupdate'); };
const mount = (extra = {}) => {
  const handlers = { onPlay: vi.fn(), onProgress: vi.fn(), onComplete: vi.fn() };
  const host = document.createElement('div'); document.body.appendChild(host);
  act(() => { createRoot(host).render(<PageContext.Provider value={{ page: { id: 'pg1', video_url: VIDEO }, tokens: {}, handlers, preview: false, ...extra }}><VideoPlayer /></PageContext.Provider>); });
  const v = host.querySelector('video'); v.pause = vi.fn(); v.play = vi.fn(() => Promise.resolve());
  Object.defineProperty(v, 'duration', { value: 100, configurable: true });
  return { host, v, handlers };
};
const ramp = (v, from, to) => { for (let t = from; t <= to; t += 1) at(v, t); };

describe('the gate', () => {
  it('holds a play until the first touch, then releases it once', () => {
    const g = createPlayGate(); const fn = () => {};
    expect(g.play(fn)).toBe(null); expect(g.touch()).toBe(fn); expect(g.touch()).toBe(null);
    expect(g.play(fn)).toBe(fn);   // after a touch a play counts at once
    const h = createPlayGate(); h.play(fn); h.stop(); expect(h.touch()).toBe(null);   // paused before any interaction: nothing owed
  });
});

describe('autoplay muted records nothing until the visitor interacts', () => {
  it('no play and no milestones from an autoplay start', () => {
    const { v, handlers } = mount();
    ev(v, 'play'); ramp(v, 0, 60);
    expect(handlers.onPlay).not.toHaveBeenCalled(); expect(handlers.onProgress).not.toHaveBeenCalled();
    expect(v.getAttribute('data-vp-gate')).toBe('wait');
  });
  it('unmuting records the play once; milestones then count only from walked playback after it', () => {
    const { v, handlers } = mount();
    ev(v, 'play'); ramp(v, 0, 30);
    expect(handlers.onProgress).not.toHaveBeenCalled();   // 25% passed before the interaction: not credited
    v.muted = false; v.volume = 1; ev(v, 'volumechange');
    expect(handlers.onPlay).toHaveBeenCalledTimes(1); expect(v.getAttribute('data-vp-gate')).toBe('open');
    ramp(v, 31, 80);
    expect(handlers.onProgress.mock.calls.map((c) => c[0])).toEqual(['progress_50', 'progress_75']);
    ev(v, 'volumechange'); expect(handlers.onPlay).toHaveBeenCalledTimes(1);
  });
  it('a click on the player records the play; a second interaction does not repeat it', () => {
    const { v, handlers } = mount();
    ev(v, 'play');
    ev(v, 'pointerdown', { bubbles: true }); ev(v, 'keydown', { bubbles: true });
    expect(handlers.onPlay).toHaveBeenCalledTimes(1);
  });
  it('pausing before any interaction leaves nothing owed', () => {
    const { v, handlers } = mount();
    ev(v, 'play'); ev(v, 'pause'); ev(v, 'pointerdown', { bubbles: true });
    expect(handlers.onPlay).not.toHaveBeenCalled();
  });
  it('a gesture outside the player does not count', () => {
    const { v, handlers } = mount();
    ev(v, 'play'); act(() => { document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); });
    expect(handlers.onPlay).not.toHaveBeenCalled();
  });
  it('fullscreen counts as an interaction', () => {
    const { v, handlers } = mount();
    ev(v, 'play'); Object.defineProperty(document, 'fullscreenElement', { value: v, configurable: true });
    act(() => { document.dispatchEvent(new Event('fullscreenchange')); });
    Object.defineProperty(document, 'fullscreenElement', { value: null, configurable: true });
    expect(handlers.onPlay).toHaveBeenCalledTimes(1);
  });
  it('a completed autoplay is not a completion until the visitor has interacted', () => {
    const { v, handlers } = mount();
    ev(v, 'play'); ev(v, 'ended');
    expect(handlers.onComplete).not.toHaveBeenCalled();
  });
});

describe('a video the visitor starts is unchanged', () => {
  it('click then play: play recorded once, milestones walked', () => {
    const { v, handlers } = mount();
    ev(v, 'pointerdown', { bubbles: true }); ev(v, 'play'); ramp(v, 0, 80);
    expect(handlers.onPlay).toHaveBeenCalledTimes(1);
    expect(handlers.onProgress.mock.calls.map((c) => c[0])).toEqual(['progress_25', 'progress_50', 'progress_75']);
  });
  it('a seek by gesture counts as the interaction (seek is a gesture on the player, then play resumes)', () => {
    const { v, handlers } = mount();
    ev(v, 'play'); ev(v, 'pointerdown', { bubbles: true }); ev(v, 'seeking');
    expect(handlers.onPlay).toHaveBeenCalledTimes(1);
  });
  it('the editor preview records nothing, even after a gesture', () => {
    const { v, handlers } = mount({ preview: true });
    ev(v, 'pointerdown', { bubbles: true }); ev(v, 'play'); ramp(v, 0, 80);
    expect(handlers.onPlay).not.toHaveBeenCalled(); expect(handlers.onProgress).not.toHaveBeenCalled();
  });
  it('the once-per-visit dedupe still holds across a remount', () => {
    const a = mount(); ev(a.v, 'pointerdown', { bubbles: true }); ev(a.v, 'play');
    const b = mount(); ev(b.v, 'pointerdown', { bubbles: true }); ev(b.v, 'play');
    expect(a.handlers.onPlay).toHaveBeenCalledTimes(1); expect(b.handlers.onPlay).not.toHaveBeenCalled();
  });
});

describe('the tracker leaves a waiting video alone', () => {
  it('no watch or seek events until the player opens the gate', () => {
    const sent = []; let now = 1_000_000;
    const tr = createTracker({ pageId: 'Page12345A', contactId: null, send: (b) => sent.push(...b.events), win: window, doc: document, setTimer: () => 0, clearTimer: () => {}, now: () => now });
    const v = document.createElement('video'); v.setAttribute('data-vp-gate', 'wait'); document.body.appendChild(v);
    const cur = (t) => Object.defineProperty(v, 'currentTime', { value: t, writable: true, configurable: true });
    Object.defineProperty(v, 'paused', { value: false, configurable: true });
    cur(0); v.dispatchEvent(new Event('playing', { bubbles: true }));
    for (let t = 1; t <= 6; t += 1) { cur(t); v.dispatchEvent(new Event('timeupdate', { bubbles: true })); }
    v.dispatchEvent(new Event('pause', { bubbles: true })); tr.flush();
    expect(sent.filter((e) => e.kind === 'watch' || e.kind === 'seek')).toEqual([]);
    v.setAttribute('data-vp-gate', 'open'); cur(10); v.dispatchEvent(new Event('playing', { bubbles: true }));
    for (let t = 11; t <= 16; t += 1) { cur(t); v.dispatchEvent(new Event('timeupdate', { bubbles: true })); }
    v.dispatchEvent(new Event('pause', { bubbles: true })); tr.flush();
    expect(sent.filter((e) => e.kind === 'watch').length).toBe(1);
    tr.stop();
  });
});
