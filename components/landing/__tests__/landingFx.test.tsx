// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, renderHook, screen, fireEvent, cleanup } from '@testing-library/react';
import { act } from 'react';
import React from 'react';

// GSAP's ScrollTrigger reads matchMedia when fx/gsap loads; jsdom has none.
vi.hoisted(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

import { nextHeaderHidden, accumulateScroll, HEADER_HIDE_AFTER } from '../headerVisibility';
import CustomCursor, { cursorHiddenOver, cursorGrowsOver } from '../fx/CustomCursor';
import AmbientGlow from '../fx/AmbientGlow';
import Reveal from '../Reveal';
import { DESKTOP_MOTION } from '../fx/gsap';
import { canRender3D, resetCanRender3D } from '../fx/canRender3D';
import { startFrameCap } from '../fx/FrameCap';
import useHeroVideoReady from '../useHeroVideoReady';

/** matchMedia where only the listed queries match. */
function mockMedia(matching: string[]) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: matching.includes(query),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

const REDUCE = '(prefers-reduced-motion: reduce)';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('header hide on scroll', () => {
  const base = { hidden: false, pinned: false };

  it('stays shown near the top, even scrolling down', () => {
    expect(nextHeaderHidden({ ...base, y: HEADER_HIDE_AFTER - 1, dy: 40 })).toBe(false);
  });

  it('hides scrolling down past the threshold and shows again on any scroll up', () => {
    expect(nextHeaderHidden({ ...base, y: 600, dy: 30 })).toBe(true);
    expect(nextHeaderHidden({ y: 580, dy: -20, hidden: true, pinned: false })).toBe(false);
  });

  it('ignores tiny jitter either way', () => {
    expect(nextHeaderHidden({ y: 600, dy: 2, hidden: false, pinned: false })).toBe(false);
    expect(nextHeaderHidden({ y: 600, dy: -2, hidden: true, pinned: false })).toBe(true);
  });

  it('a slow scroll up in small steps still brings the header back', () => {
    let run = 0;
    let hidden = true;
    for (let i = 0; i < 5; i++) {
      run = accumulateScroll(run, -3); // 3px at a time, under the 4px jitter tolerance
      hidden = nextHeaderHidden({ y: 600 - i * 3, dy: run, hidden, pinned: false });
    }
    expect(hidden).toBe(false);
    // Changing direction starts a new run.
    expect(accumulateScroll(-15, 3)).toBe(3);
  });

  it('stays shown while pinned (an in-page jump, or focus in the header)', () => {
    expect(nextHeaderHidden({ y: 4000, dy: 300, hidden: false, pinned: true })).toBe(false);
    expect(nextHeaderHidden({ y: 4000, dy: 10, hidden: true, pinned: true })).toBe(false);
  });
});

describe('custom cursor', () => {
  it('renders nothing without a desktop pointer or with reduced motion', () => {
    mockMedia([]); // DESKTOP_MOTION does not match: touch, narrow, or reduced motion
    render(<CustomCursor />);
    expect(screen.queryByTestId('cursor-ring')).toBeNull();
  });

  it('renders the ring and dot on desktop, hidden until the mouse moves', () => {
    mockMedia([DESKTOP_MOTION]);
    render(<CustomCursor />);
    const ring = screen.getByTestId('cursor-ring');
    expect(ring.dataset.visible).toBe('false');
    expect(ring.getAttribute('aria-hidden')).toBe('true');
  });

  it('a press is released when the window loses focus mid-press', () => {
    mockMedia([DESKTOP_MOTION]);
    render(<CustomCursor />);
    const ring = screen.getByTestId('cursor-ring');
    const down = Object.assign(new Event('pointerdown'), { pointerType: 'mouse', button: 0 });
    act(() => {
      window.dispatchEvent(down);
    });
    expect(ring.dataset.press).toBe('true');
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(ring.dataset.press).toBe('false');
  });

  it('grows over links and buttons, and steps aside over dialogs, the studio and fields', () => {
    document.body.innerHTML = `
      <a id="link" href="#x"><span id="inlink">go</span></a>
      <p id="plain">text</p>
      <div role="dialog"><button id="dlgbtn">ok</button></div>
      <section id="studio"><div id="instudio"></div></section>
      <input id="field" />`;
    const $ = (id: string) => document.getElementById(id);
    expect(cursorGrowsOver($('inlink'))).toBe(true);
    expect(cursorGrowsOver($('plain'))).toBe(false);
    expect(cursorHiddenOver($('dlgbtn'))).toBe(true);
    expect(cursorHiddenOver($('instudio'))).toBe(true);
    expect(cursorHiddenOver($('field'))).toBe(true);
    expect(cursorHiddenOver($('plain'))).toBe(false);
    document.body.innerHTML = '';
  });
});

describe('ambient glow', () => {
  it('shows on phones and tablets, where the 3D scenes never render', () => {
    mockMedia([]);
    render(<AmbientGlow variant="hero" />);
    expect(screen.getByTestId('ambient-glow').dataset.variant).toBe('hero');
  });

  it('renders nothing on desktop, where the 3D scene takes its place', () => {
    mockMedia([DESKTOP_MOTION]);
    render(<AmbientGlow />);
    expect(screen.queryByTestId('ambient-glow')).toBeNull();
  });
});

describe('Reveal', () => {
  it('under reduced motion shows content at once, with no animation class', () => {
    mockMedia([REDUCE]);
    render(<Reveal data-testid="r">hello</Reveal>);
    const el = screen.getByTestId('r');
    expect(el.className).not.toContain('opacity-0');
    expect(el.className).not.toContain('animate-fade-in-up');
  });

  it('drops the animation (and its transform) once the fade ends', () => {
    mockMedia([]);
    let fire: ((entries: Array<{ isIntersecting: boolean }>) => void) | null = null;
    class IO {
      constructor(cb: typeof fire) {
        fire = cb;
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', IO);
    render(<Reveal data-testid="r" delay={100}>hello</Reveal>);
    const el = screen.getByTestId('r');
    expect(el.className).toContain('opacity-0');

    act(() => fire!([{ isIntersecting: true }]));
    expect(el.className).toContain('animate-fade-in-up');
    expect(el.style.animationFillMode).toBe('both');

    // jsdom has no CSS animations, so React may listen under the prefixed name.
    fireEvent.animationEnd(el);
    fireEvent(el, new Event('webkitAnimationEnd', { bubbles: true }));
    expect(el.className).not.toContain('animate-fade-in-up');
    expect(el.className).not.toContain('opacity-0');
  });
});

describe('3D scenes: device check', () => {
  const UNMASKED = 0x9246;
  function stubGPU(renderer: string | null) {
    const lose = vi.fn();
    const gl = renderer === null ? null : {
      getExtension: (name: string) =>
        name === 'WEBGL_debug_renderer_info' ? { UNMASKED_RENDERER_WEBGL: UNMASKED } : name === 'WEBGL_lose_context' ? { loseContext: lose } : null,
      getParameter: (p: number) => (p === UNMASKED ? renderer : null),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gl as never);
    resetCanRender3D();
    return lose;
  }
  function stubDevice(cores: number, memory?: number) {
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(cores);
    Object.defineProperty(navigator, 'deviceMemory', { value: memory, configurable: true });
    resetCanRender3D();
  }
  afterEach(() => {
    Object.defineProperty(navigator, 'deviceMemory', { value: undefined, configurable: true });
    window.history.replaceState(null, '', '/');
  });

  it('draws on a desktop with a real graphics card, and frees the probe context', () => {
    stubDevice(8, 8);
    const lose = stubGPU('ANGLE (NVIDIA GeForce RTX 3060)');
    expect(canRender3D()).toBe(true);
    expect(lose).toHaveBeenCalledTimes(1);
  });

  it('skips without WebGL 2', () => {
    stubDevice(8, 8);
    stubGPU(null);
    expect(canRender3D()).toBe(false);
  });

  it('skips software WebGL (drawn on the CPU)', () => {
    stubDevice(8, 8);
    stubGPU('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)');
    expect(canRender3D()).toBe(false);
    stubGPU('llvmpipe (LLVM 15.0.7, 256 bits)');
    expect(canRender3D()).toBe(false);
  });

  it('skips virtual-machine GPUs but not real GPUs on Linux (Mesa)', () => {
    stubDevice(8, 8);
    stubGPU('SVGA3D; build: RELEASE; LLVM;');
    expect(canRender3D()).toBe(false);
    stubGPU('Mesa Intel(R) UHD Graphics 620 (KBL GT2)');
    expect(canRender3D()).toBe(true);
  });

  it('probes once per visit', () => {
    stubDevice(8, 8);
    stubGPU('Apple M1');
    const spy = vi.mocked(HTMLCanvasElement.prototype.getContext);
    canRender3D();
    canRender3D();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('skips on 4 cores or 4 GB of memory', () => {
    stubGPU('Apple M1');
    stubDevice(4, 8);
    expect(canRender3D()).toBe(false);
    stubDevice(8, 4);
    expect(canRender3D()).toBe(false);
    stubDevice(8); // memory not reported (Safari, Firefox)
    expect(canRender3D()).toBe(true);
  });

  it('?force3d=1 skips the device check but still needs WebGL 2', () => {
    window.history.replaceState(null, '', '/?force3d=1');
    stubDevice(2, 2);
    stubGPU('SwiftShader');
    expect(canRender3D()).toBe(true);
    stubGPU(null);
    expect(canRender3D()).toBe(false);
  });
});

describe('3D scenes: 30 fps cap', () => {
  it('draws on every second 60 Hz frame, and stops when told', () => {
    let now = 0;
    let queued: FrameRequestCallback | null = null;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      queued = cb;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {
      queued = null;
    });
    const onFrame = vi.fn();
    const stop = startFrameCap(30, onFrame);
    for (let i = 0; i < 60; i++) {
      now += 1000 / 60;
      queued?.(now);
    }
    expect(onFrame).toHaveBeenCalledTimes(30);
    stop();
    expect(queued).toBeNull();
  });
});

describe('hero headline paints at once', () => {
  it('the pre-hydration hide never covers the h1', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const css = readFileSync(join(process.cwd(), 'app/globals.css'), 'utf8');
    const rules = css.match(/[^{}]*\.hero-pending[^{}]*\{/g) ?? [];
    expect(rules.length).toBeGreaterThan(0);
    const selectors = rules.flatMap((r) => r.replace('{', '').split(',')).map((x) => x.trim());
    for (const selector of selectors) {
      // Neither the h1 itself nor the whole section (an ancestor of the h1) may be hidden.
      expect(selector).not.toMatch(/\.hero-pending\s+h1\b/);
      expect(selector).not.toMatch(/\.hero-pending$/);
      expect(selector).not.toMatch(/\.hero-pending\s+\*$/);
    }
  });
});

describe('useHeroVideoReady (background loop gate)', () => {
  /** A reduced-motion query whose value the test flips, plus a manual idle queue. */
  function setup(reduce: boolean) {
    const listeners = new Set<() => void>();
    const mq = {
      matches: reduce,
      media: '(prefers-reduced-motion: reduce)',
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    };
    const realMatchMedia = window.matchMedia;
    window.matchMedia = ((q: string) => (q.includes('reduced-motion') ? mq : realMatchMedia(q))) as typeof window.matchMedia;
    const queue = new Map<number, () => void>();
    let nextId = 1;
    (window as any).requestIdleCallback = (cb: () => void) => { queue.set(nextId, cb); return nextId++; };
    (window as any).cancelIdleCallback = (id: number) => queue.delete(id);
    return {
      setReduce(value: boolean) { mq.matches = value; act(() => listeners.forEach((fn) => fn())); },
      runIdle() { act(() => { const cbs = [...queue.values()]; queue.clear(); cbs.forEach((cb) => cb()); }); },
      queued: () => queue.size,
      restore() { window.matchMedia = realMatchMedia; delete (window as any).requestIdleCallback; delete (window as any).cancelIdleCallback; },
    };
  }

  it('becomes ready after load and idle when motion is allowed', () => {
    const env = setup(false);
    const { result } = renderHook(() => useHeroVideoReady());
    expect(result.current).toBe(false);
    env.runIdle();
    expect(result.current).toBe(true);
    env.restore();
  });

  it('stays off under reduced motion, and starts once it is turned off', () => {
    const env = setup(true);
    const { result } = renderHook(() => useHeroVideoReady());
    expect(env.queued()).toBe(0);
    env.runIdle();
    expect(result.current).toBe(false);
    env.setReduce(false);
    expect(env.queued()).toBe(1);
    env.runIdle();
    expect(result.current).toBe(true);
    env.restore();
  });

  it('turning reduced motion on while the idle callback is queued keeps it off', () => {
    const env = setup(false);
    const { result } = renderHook(() => useHeroVideoReady());
    expect(env.queued()).toBe(1);
    env.setReduce(true);
    expect(env.queued()).toBe(0);
    env.runIdle();
    expect(result.current).toBe(false);
    env.restore();
  });
});
