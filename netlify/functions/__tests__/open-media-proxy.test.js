import { describe, it, expect } from 'vitest';
import { normalizeCommons, routes as commonsRoutes } from '../wikimedia.mjs';

// Both proxies must hand the browser only files whose licence allows commercial use and changes.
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
