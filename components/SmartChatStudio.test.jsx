// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import SmartChatStudio, { smartChatUrl, buildSmartChatSrc } from './SmartChatStudio';

afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.useRealTimers(); });

describe('smartChatUrl', () => {
  it('accepts an https origin and trims a trailing slash', () => {
    expect(smartChatUrl('https://chat.example.com/')).toBe('https://chat.example.com');
    expect(smartChatUrl('https://chat.example.com/app/')).toBe('https://chat.example.com/app');
  });
  it('accepts http only on localhost', () => {
    expect(smartChatUrl('http://localhost:5173')).toBe('http://localhost:5173');
    expect(smartChatUrl('http://chat.example.com')).toBe('');
  });
  it('treats anything that is not a URL as not configured', () => {
    for (const bad of ['', undefined, 'not a url', 'javascript:alert(1)', 'ftp://x.example.com']) expect(smartChatUrl(bad)).toBe('');
  });
});

describe('buildSmartChatSrc', () => {
  it('opens the project list, or one project through the editor hash route', () => {
    expect(buildSmartChatSrc('https://chat.example.com')).toBe('https://chat.example.com/');
    expect(buildSmartChatSrc('https://chat.example.com', 'a b')).toBe('https://chat.example.com/#/editor/a%20b');
    expect(buildSmartChatSrc('')).toBe('');
  });
});

describe('SmartChatStudio', () => {
  it('says it is not available, and loads nothing, when no origin is configured', () => {
    vi.stubEnv('NEXT_PUBLIC_SMARTCHAT_URL', '');
    const { container } = render(<SmartChatStudio />);
    expect(screen.getByText('SmartChat is not available yet')).toBeTruthy();
    expect(container.querySelector('iframe')).toBeNull();
    expect(container.querySelector('[data-smartchat="unavailable"]')).toBeTruthy();
  });

  it('frames the configured origin and shows a loading state until it loads', () => {
    vi.stubEnv('NEXT_PUBLIC_SMARTCHAT_URL', 'https://chat.example.com');
    const { container } = render(<SmartChatStudio />);
    const frame = screen.getByTitle('SmartChat');
    expect(frame.getAttribute('src')).toBe('https://chat.example.com/');
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy();
    fireEvent.load(frame);
    expect(container.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('opens a given project', () => {
    vi.stubEnv('NEXT_PUBLIC_SMARTCHAT_URL', 'https://chat.example.com');
    render(<SmartChatStudio projectId="p1" />);
    expect(screen.getByTitle('SmartChat').getAttribute('src')).toBe('https://chat.example.com/#/editor/p1');
  });

  it('offers a retry when the editor is slow to load, and the retry reloads the frame', () => {
    vi.useFakeTimers();
    vi.stubEnv('NEXT_PUBLIC_SMARTCHAT_URL', 'https://chat.example.com');
    render(<SmartChatStudio />);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    act(() => { vi.advanceTimersByTime(20001); });
    const retry = screen.getByRole('button', { name: 'Try again' });
    const before = screen.getByTitle('SmartChat');
    fireEvent.click(retry);
    expect(screen.getByTitle('SmartChat')).not.toBe(before);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});

describe('SmartChat button design', () => {
  const src = fs.readFileSync(path.resolve(__dirname, 'SmartChatStudio.jsx'), 'utf8');
  it('is outline-only: no button class paints a background colour', () => {
    const buttons = src.split('\n').filter((l) => l.startsWith('.scs-btn'));
    expect(buttons.length).toBeGreaterThan(0);
    for (const l of buttons) expect(l).not.toMatch(/background(?!:transparent)[^;}]*:\s*(#|rgb)/);
    expect(src).toMatch(/\.scs-btn\{[^}]*background:transparent/);
  });
});
