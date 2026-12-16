import { describe, it, expect } from 'vitest';
import { normalizeOpenverse, routes as openverseRoutes, openverseUrl } from '../openverse.mjs';
import { normalizeCommons, routes as commonsRoutes } from '../wikimedia.mjs';

// Both proxies must hand the browser only files whose licence allows commercial use and changes.
describe('openverse proxy', () => {
  const hit = (over = {}) => ({ id: 'a1', title: 'Harbour', url: 'https://cdn.test/h.jpg', thumbnail: 'https://cdn.test/t.jpg', license: 'by', license_version: '4.0', creator: 'Ann', foreign_landing_url: 'https://flickr.test/h', ...over });
  it('keeps a CC BY image with its credit line and drops non-commercial, no-derivatives, mature and http files', () => {
    const ok = normalizeOpenverse(hit(), 'image');
    expect(ok).toMatchObject({ id: 'openverse-a1', source: 'openverse', src: 'https://cdn.test/h.jpg', license: { code: 'by', attributionRequired: true } });
    expect(ok.attribution).toContain('Ann');
    expect(normalizeOpenverse(hit({ license: 'by-nc' }), 'image')).toBeNull();
    expect(normalizeOpenverse(hit({ license: 'by-nd' }), 'image')).toBeNull();
    expect(normalizeOpenverse(hit({ mature: true }), 'image')).toBeNull();
    expect(normalizeOpenverse(hit({ url: 'http://cdn.test/h.jpg' }), 'image')).toBeNull();
  });
  it('asks for commercial, modifiable, non-mature results only and needs no key', async () => {
    const url = openverseUrl('/v1/images/', { q: 'x', license_type: 'commercial,modification', mature: 'false' });
    expect(url).toContain('api.openverse.org'); expect(url).toContain('mature=false');
    const health = openverseRoutes.find(([re]) => re.test('health'))[1];
    expect(await health()).toMatchObject({ status: 'ok', needsKey: false });
  });
  it('a search with no word is refused before any request is made', async () => {
    const search = openverseRoutes.find(([re]) => re.test('images/search'))[1];
    await expect(search({}, null, { fetchImpl: () => { throw new Error('must not be called'); } })).rejects.toMatchObject({ status: 400 });
  });
});

describe('wikimedia proxy', () => {
  const page = (license, extra = {}) => ({ pageid: 7, title: 'File:Old_harbour.jpg', imageinfo: [{ mime: 'image/jpeg', url: 'https://upload.test/h.jpg', thumburl: 'https://upload.test/t.jpg', width: 800, height: 600, descriptionurl: 'https://commons.test/File:Old_harbour.jpg',
    extmetadata: { LicenseShortName: { value: license }, Artist: { value: '<a href="x">Ann</a>' }, ...extra } }] });
  it('keeps CC BY-SA and public domain images with a credit and drops non-commercial or non-free ones', () => {
    const ok = normalizeCommons(page('CC BY-SA 4.0'));
    expect(ok).toMatchObject({ id: 'wikimedia-7', name: 'Old harbour', user: 'Ann', license: { attributionRequired: true, shareAlike: true } });
    expect(normalizeCommons(page('CC0'))).toMatchObject({ source: 'wikimedia' });
    expect(normalizeCommons(page('CC BY-NC 4.0'))).toBeNull();
    expect(normalizeCommons(page('CC BY 4.0', { NonFree: { value: 'true' } }))).toBeNull();
  });
  it('is keyless and has a health route', async () => {
    const health = commonsRoutes.find(([re]) => re.test('health'))[1];
    expect(await health()).toMatchObject({ status: 'ok', needsKey: false });
  });
});
