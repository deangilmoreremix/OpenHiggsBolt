// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';

vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('../fx/gsap', () => ({
  gsap: { matchMedia: () => ({ add: vi.fn(), revert: vi.fn() }), set: vi.fn() },
  ScrollTrigger: {},
  DESKTOP_MOTION: '(min-width: 1024px)',
}));
vi.mock('../LazyVideo', () => ({
  default: ({ src, label }: { src: string; label: string }) => <div data-testid="clip" data-src={src} aria-label={label} />,
}));

import WorkflowStory from '../WorkflowStory';

afterEach(cleanup);

beforeEach(() => {
  (globalThis as any).IntersectionObserver = class {
    observe() {}
    disconnect() {}
    unobserve() {}
  };
});

describe('WorkflowStory', () => {
  it('renders the four steps and starts on the Brief clip', () => {
    render(<WorkflowStory />);
    ['Brief', 'Generate', 'Refine', 'Launch'].forEach((t) => expect(screen.getByRole('heading', { name: t })).toBeTruthy());
    expect(screen.getAllByTestId('clip')[0].getAttribute('data-src')).toBe('/demos/marketing.mp4');
  });

  it('switches the clip when a step is clicked (not pinned)', async () => {
    render(<WorkflowStory />);
    fireEvent.click(screen.getByRole('button', { name: /Review outputs/ }));
    const srcs = (await screen.findAllByTestId('clip')).map((c) => c.getAttribute('data-src'));
    expect(srcs).toContain('/demos/edit.mp4');
    expect(screen.getByRole('button', { name: /Review outputs/ }).getAttribute('aria-current')).toBe('step');
  });
});
