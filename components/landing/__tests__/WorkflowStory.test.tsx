// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import React from 'react';

const gsapMock = vi.hoisted(() => ({
  /** When true, matchMedia runs the desktop (pinned) callback; otherwise the not-pinned one. */
  desktop: false,
  create: vi.fn(),
  kill: vi.fn(),
  onUpdate: undefined as undefined | ((self: { progress: number }) => void),
}));

vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('../fx/gsap', () => ({
  gsap: {
    set: vi.fn(),
    matchMedia: () => {
      const cleanups: Array<() => void> = [];
      return {
        add: (query: string, cb: () => void | (() => void)) => {
          const isDesktop = query === '(min-width: 1024px)';
          if (isDesktop !== gsapMock.desktop) return;
          const c = cb();
          if (c) cleanups.push(c);
        },
        revert: () => cleanups.forEach((c) => c()),
      };
    },
  },
  ScrollTrigger: {
    create: (opts: { onUpdate: (self: { progress: number }) => void }) => {
      gsapMock.create(opts);
      gsapMock.onUpdate = opts.onUpdate;
      return { start: 1000, end: 2400, kill: gsapMock.kill };
    },
  },
  DESKTOP_MOTION: '(min-width: 1024px)',
}));
vi.mock('../LazyVideo', () => ({
  default: ({ src, label, range }: { src: string; label: string; range?: { start: number; end: number } }) => (
    <div data-testid="clip" data-src={src} data-start={range?.start} data-end={range?.end} aria-label={label} />
  ),
}));

import WorkflowStory from '../WorkflowStory';

const clipSrcs = () => screen.getAllByTestId('clip').map((c) => c.getAttribute('data-src'));
const clipStarts = () => screen.getAllByTestId('clip').map((c) => c.getAttribute('data-start'));

afterEach(cleanup);

beforeEach(() => {
  gsapMock.desktop = false;
  gsapMock.create.mockClear();
  gsapMock.kill.mockClear();
  gsapMock.onUpdate = undefined;
  (globalThis as any).IntersectionObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  };
  window.scrollTo = vi.fn() as any;
});

describe('WorkflowStory', () => {
  it('renders the four steps with accessible names and starts on the Brief chapter of the Workflows clip', () => {
    render(<WorkflowStory />);
    ['Step 1: Brief', 'Step 2: Generate', 'Step 3: Refine', 'Step 4: Launch'].forEach((n) =>
      expect(screen.getByRole('button', { name: n })).toBeTruthy(),
    );
    expect(clipSrcs()[0]).toBe('/demos/workflows.mp4');
    expect(clipStarts()[0]).toBe('14');
    expect(screen.getByRole('link', { name: /Workflows studio/ }).getAttribute('href')).toBe('/studio/workflows');
  });

  it('moves to that step\'s chapter of the same clip when a step is clicked (not pinned)', async () => {
    render(<WorkflowStory />);
    fireEvent.click(screen.getByRole('button', { name: 'Step 3: Refine' }));
    await screen.findAllByTestId('clip');
    expect(new Set(clipSrcs())).toEqual(new Set(['/demos/workflows.mp4']));
    expect(clipStarts()).toContain('30.5');
    expect(screen.getByRole('button', { name: 'Step 3: Refine' }).getAttribute('aria-current')).toBe('step');
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  describe('pinned desktop', () => {
    beforeEach(() => {
      gsapMock.desktop = true;
    });

    it('creates a pinned ScrollTrigger and follows its progress', async () => {
      render(<WorkflowStory />);
      expect(gsapMock.create).toHaveBeenCalledTimes(1);
      expect(gsapMock.create.mock.calls[0][0]).toMatchObject({ pin: true, end: '+=1400' });

      await act(async () => gsapMock.onUpdate!({ progress: 0.6 }));
      expect(screen.getByRole('button', { name: 'Step 3: Refine' }).getAttribute('aria-current')).toBe('step');
      expect(clipStarts()[0]).toBe('30.5');

      await act(async () => gsapMock.onUpdate!({ progress: 1 }));
      expect(screen.getByRole('button', { name: 'Step 4: Launch' }).getAttribute('aria-current')).toBe('step');
    });

    it('scrolls to the middle of the step slice instead of setting state directly', () => {
      render(<WorkflowStory />);
      fireEvent.click(screen.getByRole('button', { name: 'Step 3: Refine' }));
      // start 1000, end 2400, step index 2 of 4 -> 1000 + (2.5 / 4) * 1400
      expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 1875 }));
      expect(screen.getByRole('button', { name: 'Step 1: Brief' }).getAttribute('aria-current')).toBe('step');
    });

    it('kills the trigger on unmount', () => {
      const { unmount } = render(<WorkflowStory />);
      unmount();
      expect(gsapMock.kill).toHaveBeenCalled();
    });
  });
});
