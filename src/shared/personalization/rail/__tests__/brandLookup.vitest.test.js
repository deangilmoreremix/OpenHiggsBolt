import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchBrandFromUrl, pickSitePhotos, MAX_SITE_PHOTOS } from '../brandDiscovery.js';

afterEach(() => { vi.useRealTimers(); });

describe('website lookup limits', () => {
  it('gives up after the timeout with a plain message', async () => {
    vi.useFakeTimers();
    const hang = (_u, { signal }) => new Promise((_r, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('x'), { name: 'AbortError' }))));
    const p = fetchBrandFromUrl('acme.com', { fetchImpl: hang });
    const caught = p.catch((e) => e);
    await vi.advanceTimersByTimeAsync(20001);
    expect((await caught).message).toMatch(/took too long/);
  });
  it('still lets the caller cancel with an AbortError', async () => {
    const ctl = new AbortController();
    const hang = (_u, { signal }) => new Promise((_r, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('x'), { name: 'AbortError' }))));
    const caught = fetchBrandFromUrl('acme.com', { fetchImpl: hang, signal: ctl.signal }).catch((e) => e);
    ctl.abort();
    expect((await caught).name).toBe('AbortError');
  });
  it('ignores an oversized body instead of parsing it', async () => {
    const big = { ok: true, status: 200, text: async () => 'x'.repeat(300 * 1024) };
    await expect(fetchBrandFromUrl('acme.com', { fetchImpl: async () => big })).rejects.toThrow(/could not read/);
  });
  it('stops reading a streamed body once the cap is crossed', async () => {
    const chunk = new TextEncoder().encode('x'.repeat(100 * 1024));
    let reads = 0;
    const cancel = vi.fn(async () => {});
    const body = { getReader: () => ({ read: async () => { reads += 1; return reads > 50 ? { done: true } : { done: false, value: chunk }; }, cancel }) };
    await expect(fetchBrandFromUrl('acme.com', { fetchImpl: async () => ({ ok: true, status: 200, body }) })).rejects.toThrow(/could not read/);
    expect(reads).toBeLessThan(6);
    expect(cancel).toHaveBeenCalled();
  });
  it('refuses a declared-oversized body without reading it when there is no stream', async () => {
    const text = vi.fn(async () => '{}');
    const res = { ok: true, status: 200, headers: { get: () => String(300 * 1024) }, text };
    await expect(fetchBrandFromUrl('acme.com', { fetchImpl: async () => res })).rejects.toThrow(/could not read/);
    expect(text).not.toHaveBeenCalled();
  });
  it('fails closed when there is no stream and no declared length', async () => {
    const text = vi.fn(async () => '{}');
    const res = { ok: true, status: 200, headers: { get: () => null }, text };
    await expect(fetchBrandFromUrl('acme.com', { fetchImpl: async () => res })).rejects.toThrow(/could not read/);
    expect(text).not.toHaveBeenCalled();
  });
  it('still parses a small body that declares its length when there is no stream', async () => {
    const payload = JSON.stringify({ ok: true, url: 'https://acme.com', title: 'Acme | Tools' });
    const res = { ok: true, status: 200, headers: { get: () => String(payload.length) }, text: async () => payload };
    const brand = await fetchBrandFromUrl('acme.com', { fetchImpl: async () => res });
    expect(brand.company).toBe('Acme');
  });
  it('reports an abort that happens while the body is being read', async () => {
    const body = { getReader: () => ({ read: async () => { throw Object.assign(new Error('aborted'), { name: 'AbortError' }); }, cancel: async () => {} }) };
    const err = await fetchBrandFromUrl('acme.com', { fetchImpl: async () => ({ ok: true, status: 200, body }) }).catch((e) => e);
    expect(err.message).toMatch(/took too long/);
    const ctl = new AbortController();
    ctl.abort();
    const err2 = await fetchBrandFromUrl('acme.com', { signal: ctl.signal, fetchImpl: async () => ({ ok: true, status: 200, body }) }).catch((e) => e);
    expect(err2.name).toBe('AbortError');
  });
});

describe('website photos', () => {
  it('keeps https photo, product and brand images, not the logo, http, long or repeated urls', () => {
    const logo = 'https://acme.test/logo.png';
    const photos = pickSitePhotos({ logo, assets: [
      { kind: 'photo', url: 'https://acme.test/a.jpg' }, { kind: 'photo', url: 'https://acme.test/a.jpg' }, { kind: 'product', url: 'https://acme.test/b.jpg' },
      { kind: 'logo', url: 'https://acme.test/l.png' }, { kind: 'photo', url: logo }, { kind: 'photo', url: 'http://acme.test/c.jpg' },
      { kind: 'photo', url: `https://acme.test/${'x'.repeat(700)}.jpg` }, null,
    ] });
    expect(photos).toEqual([{ url: 'https://acme.test/a.jpg', kind: 'photo' }, { url: 'https://acme.test/b.jpg', kind: 'product' }]);
  });
  it('caps the list', () => {
    const assets = Array.from({ length: 30 }, (_, i) => ({ kind: 'photo', url: `https://acme.test/${i}.jpg` }));
    expect(pickSitePhotos({ assets })).toHaveLength(MAX_SITE_PHOTOS);
  });
});
