// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import React from 'react';
import LazyVideo from '../LazyVideo';

const play = vi.fn(() => Promise.resolve());
const pause = vi.fn();

beforeEach(() => {
  (globalThis as any).IntersectionObserver = class {
    cb: (e: { isIntersecting: boolean }[]) => void;
    constructor(cb: any) {
      this.cb = cb;
    }
    observe() {
      this.cb([{ isIntersecting: true }]);
    }
    disconnect() {}
    unobserve() {}
  };
  play.mockClear();
  pause.mockClear();
  HTMLMediaElement.prototype.play = play as any;
  HTMLMediaElement.prototype.pause = pause as any;
});
afterEach(cleanup);

describe('LazyVideo range', () => {
  it('loops the whole file when there is no range', () => {
    const { container } = render(<LazyVideo src="/a.mp4" poster="/a.jpg" label="a" />);
    expect(container.querySelector('video')!.loop).toBe(true);
  });

  it('starts at the range start, does not loop, and holds the last frame once the end is reached', async () => {
    const { container, rerender } = render(<LazyVideo src="/a.mp4" poster="/a.jpg" label="a" range={{ start: 14, end: 27.5 }} />);
    const video = container.querySelector('video')!;
    expect(video.loop).toBe(false);
    expect(video.currentTime).toBe(14);

    // Playing and past the end: the watcher pauses it on the end frame.
    let paused = false;
    Object.defineProperty(video, 'paused', { configurable: true, get: () => paused });
    pause.mockImplementation(() => {
      paused = true;
    });
    video.currentTime = 28;
    await act(async () => {
      video.dispatchEvent(new Event('play'));
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(pause).toHaveBeenCalled();
    expect(video.currentTime).toBe(27.5);

    // A new range jumps to its start and plays again.
    paused = true;
    rerender(<LazyVideo src="/a.mp4" poster="/a.jpg" label="a" range={{ start: 30.5, end: 34.8 }} />);
    expect(video.currentTime).toBe(30.5);
    expect(play).toHaveBeenCalled();
  });
});
