// The tab's behaviour (sign-in, pause, sign-out) is tested in tests/smartcut-studio.vitest.test.tsx.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { smartChatUrl } from './SmartChatStudio';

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

describe('SmartChat button design', () => {
  const src = fs.readFileSync(path.resolve(__dirname, 'SmartChatStudio.jsx'), 'utf8');
  it('is outline-only: no button class paints a background colour', () => {
    const buttons = src.split('\n').filter((l) => l.startsWith('.scs-btn'));
    expect(buttons.length).toBeGreaterThan(0);
    for (const l of buttons) expect(l).not.toMatch(/background(?!:transparent)[^;}]*:\s*(#|rgb)/);
    expect(src).toMatch(/\.scs-btn\{[^}]*background:transparent/);
  });
});
