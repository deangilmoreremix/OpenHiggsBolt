// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import React from 'react';
import AuthShell, { AuthHighlight } from '../AuthShell';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

function mockMotion(reduce: boolean) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: reduce && query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

afterEach(() => cleanup());

describe('AuthShell', () => {
  it('shows the animated logo, the tagline and the form, with the wall poster only at first', () => {
    mockMotion(false);
    const { container } = render(
      <AuthShell tagline={<>Welcome <AuthHighlight>back</AuthHighlight></>}>
        <form aria-label="sign in form" />
      </AuthShell>,
    );
    expect(screen.getByRole('link', { name: 'SmartVideo GO home' }).getAttribute('href')).toBe('/');
    expect(container.querySelector('video[src="/brand/logo-header.mp4"]')).not.toBeNull();
    expect(screen.getByText('back')).toBeTruthy();
    expect(screen.getByRole('form', { name: 'sign in form' })).toBeTruthy();
    const wall = screen.getByTestId('auth-bg').querySelector('video')!;
    expect(wall.getAttribute('poster')).toBe('/landing/hero-bg-poster.jpg');
    expect(wall.querySelectorAll('source')).toHaveLength(0);
    // Keeps the wrapper the server-render checks in tests/auth-pages.test.js look for.
    expect(container.firstElementChild!.className).toBe('flex min-h-screen items-center justify-center bg-[#050505] px-4');
  });

  it('shows the still logo under reduced motion', () => {
    mockMotion(true);
    const { container } = render(<AuthShell tagline="Hi"><div /></AuthShell>);
    expect(container.querySelector('img[src="/brand/logo-header.png"]')).not.toBeNull();
    expect(container.querySelector('video[src="/brand/logo-header.mp4"]')).toBeNull();
  });
});
