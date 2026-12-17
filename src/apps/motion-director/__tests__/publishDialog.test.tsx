// @vitest-environment jsdom
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { PublishDialog, draftCaption } from '../components/PublishDialog';

const calls: Array<{ url: string; method: string }> = [];
let account: Record<string, unknown> = { configured: false };
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; calls.length = 0; document.body.innerHTML = ''; });

const mount = async (props: Partial<React.ComponentProps<typeof PublishDialog>> = {}) => {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), method: init?.method ?? 'GET' });
    if (String(input).endsWith('/publish/account')) return new Response(JSON.stringify(account), { status: 200 });
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  const el = document.createElement('div');
  document.body.appendChild(el);
  await act(async () => { createRoot(el).render(<PublishDialog filmTitle="Meet Acme" summary="A short film" onClose={() => {}} {...props} />); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return el;
};
const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

describe('Publish dialog (bring your own Upload-Post key)', () => {
  it('without a key, explains how to get one and posts nothing', async () => {
    account = { configured: false };
    const el = await mount({ videoBlobUrl: 'blob:film' });
    expect(q(el, 'publish-setup')).toBeTruthy();
    expect(q(el, 'publish-form')).toBeNull();
    expect(calls.every((c) => !c.url.endsWith('/api/motion-studio/publish'))).toBe(true);
  });

  it('with a key: platforms come from the profile, and a review step stands between the button and any post', async () => {
    account = { configured: true, masked: 'abc123••••', user: 'acme', connected: ['youtube', 'linkedin'] };
    const el = await mount({ videoBlobUrl: 'blob:film' });
    expect(q(el, 'publish-platform-youtube')).toBeTruthy();
    expect(q(el, 'publish-platform-tiktok')).toBeNull();
    expect((q(el, 'publish-review') as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { (q(el, 'publish-platform-youtube') as HTMLInputElement).click(); });
    expect((q(el, 'publish-review') as HTMLButtonElement).disabled).toBe(false);
    await act(async () => { q(el, 'publish-review')!.click(); });
    expect(q(el, 'publish-confirm')!.textContent).toMatch(/publicly, to YouTube/);
    expect(calls.some((c) => c.url.endsWith('/api/motion-studio/publish'))).toBe(false);
    // Upstream: a dry run must pass before the post can be sent.
    expect((q(el, 'publish-confirm-yes') as HTMLButtonElement).disabled).toBe(true);
    expect(q(el, 'publish-dry-run')).toBeTruthy();
  });

  it('asks for a rendered film before anything can be posted', async () => {
    account = { configured: true, masked: 'abc123••••', user: 'acme', connected: ['youtube'] };
    const el = await mount();
    expect(q(el, 'publish-needs-render')).toBeTruthy();
  });

  it('starts the caption from the film title and summary', () => {
    expect(draftCaption('  Meet   Acme ', 'A  short film')).toEqual({ title: 'Meet Acme', description: 'A short film' });
  });
});
