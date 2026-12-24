import { describe, it, expect, vi } from 'vitest';
import { searchOpenverseImages, searchWikimediaImages, normalizeOpenMedia, fromOpenverseHit, OpenMediaError } from '../../apps/video-outreach/src/lib/openMediaApi.js';

const hit = { id: 'openverse-a1', name: 'Harbour', src: 'https://cdn.test/h.jpg', thumbnail: 'https://cdn.test/h-t.jpg', width: 800, height: 600, user: 'Ann', pageURL: 'https://flickr.test/h',
  license: { code: 'by', label: 'CC BY 2.0', url: 'https://creativecommons.org/licenses/by/2.0/', attributionRequired: true }, attribution: 'Harbour by Ann, CC BY 2.0, via Openverse' };
const res = (status, body) => ({ ok: status < 400, status, json: async () => body });

describe('openMediaApi', () => {
  it('turns a result into a stock browser item that keeps the licence and credit', () => {
    const a = normalizeOpenMedia(hit, 'openverse');
    expect(a).toMatchObject({ id: 'openverse-a1', type: 'image', provider: 'openverse', url: hit.src, photographer: 'Ann', asset_type: 'image', attribution: hit.attribution });
    expect(a.src.large).toBe(hit.src);
    expect(a.metadata).toMatchObject({ licenseLabel: 'CC BY 2.0', attributionRequired: true });
    expect(normalizeOpenMedia({ id: 'x' }, 'wikimedia')).toBeNull();
  });
  it('calls the right proxy with only the filled-in parameters', async () => {
    const f = vi.fn(async () => res(200, { ok: true, results: [hit] }));
    await searchOpenverseImages({ query: 'harbour', page: 2, per_page: 20, orientation: '' }, f);
    expect(f).toHaveBeenCalledWith('/api/openverse/images/search?query=harbour&page=2&per_page=20&license_type=commercial%2Cmodification');
    await searchWikimediaImages({ query: 'old town' }, f);
    expect(f.mock.calls[1][0]).toBe('/api/wikimedia/images/search?query=old+town');
  });
  it('explains a rate limit and an unreachable provider, and never retries by itself', async () => {
    const f = vi.fn(async () => res(429, {}));
    await expect(searchOpenverseImages({ query: 'x' }, f)).rejects.toMatchObject({ name: 'OpenMediaError', status: 429, message: expect.stringContaining('limiting free searches') });
    expect(f).toHaveBeenCalledTimes(1);
    await expect(searchWikimediaImages({ query: 'x' }, async () => { throw new Error('offline'); })).rejects.toBeInstanceOf(OpenMediaError);
    await expect(searchOpenverseImages({ query: 'x' }, async () => res(502, { ok: false, error: { message: 'Openverse request failed (500)' } }))).rejects.toThrow('Openverse request failed (500)');
  });
  it('turns raw Openverse records into credited items and drops non-commercial, no-derivatives, mature and http files', () => {
    const raw = (o = {}) => ({ id: 'a1', title: 'Harbour', url: 'https://cdn.test/h.jpg', thumbnail: 'https://cdn.test/t.jpg', license: 'by', license_version: '2.0', license_url: 'https://creativecommons.org/licenses/by/2.0/', creator: 'Ann', foreign_landing_url: 'https://openverse.test/a1', source: 'flickr', ...o });
    expect(fromOpenverseHit(raw())).toMatchObject({ id: 'openverse-a1', source: 'openverse', src: 'https://cdn.test/h.jpg', user: 'Ann', license: { code: 'by', attributionRequired: true } });
    expect(fromOpenverseHit(raw()).attribution).toContain('Ann');
    for (const o of [{ license: 'by-nc' }, { license: 'by-nd' }, { mature: true }, { url: 'http://cdn.test/h.jpg' }]) expect(fromOpenverseHit(raw(o))).toBeNull();
  });
  it('filters a raw Openverse page through the licence check and says how many were hidden', async () => {
    const good = { id: 'g', title: 'G', url: 'https://cdn.test/g.jpg', license: 'cc0', creator: '' };
    const bad = { id: 'b', title: 'B', url: 'https://cdn.test/b.jpg', license: 'by-nc' };
    const out = await searchOpenverseImages({ query: 'x' }, vi.fn(async () => res(200, { results: [good, bad] })));
    expect(out.results.map((r) => r.id)).toEqual(['openverse-g']);
    expect(out.hiddenByLicense).toBe(1);
  });
});
