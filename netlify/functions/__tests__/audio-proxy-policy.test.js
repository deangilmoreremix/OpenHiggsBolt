// The studio's audio licence policy is enforced by the proxies themselves, not only by the browser. Unit level: the upstream is a mock.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { v1Handler as openverse } from '../openverse.mjs';
import { v1Handler as wikimedia, normalizeCommonsAudio } from '../wikimedia.mjs';

const ev = (path, query = {}) => ({ httpMethod: 'GET', path, queryStringParameters: query, headers: {} });
const ok = (body) => ({ ok: true, json: async () => body, text: async () => JSON.stringify(body) });
const sent = (f, i = -1) => Object.fromEntries(new URL(f.mock.calls.at(i)[0]).searchParams);

describe('Openverse audio route policy', () => {
  let f;
  beforeEach(() => { f = vi.fn(async () => ok({ results: [] })); vi.stubGlobal('fetch', f); delete process.env.OPENVERSE_API_TOKEN; });
  afterEach(() => vi.unstubAllGlobals());
  const search = (q) => openverse(ev('/api/openverse/audio/search', { q: 'rain', ...q }));

  it('a direct call asking for non-commercial or no-derivatives licences gets only the permitted ones', async () => {
    await search({ license: 'by-nc,by-nd,by-nc-sa,by-nc-nd,cc0,by' });
    expect(sent(f).license).toBe('cc0,by');
    await search({ license: 'by-nc,by-nd' }); // nothing permitted left: the studio default, never the requested ones
    expect(sent(f).license).toBe('cc0,pdm,by');
  });
  it('share-alike only with the explicit flag', async () => {
    await search({ license: 'cc0,by-sa' });
    expect(sent(f).license).toBe('cc0');
    await search({ license: 'cc0,by-sa', allow_share_alike: 'true' });
    expect(sent(f).license).toBe('cc0,by-sa');
    await search({ license: 'cc0,by-sa', allow_share_alike: 'yes' });
    expect(sent(f).license).toBe('cc0');
  });
  it('always leaves Freesound out, whatever the caller sends', async () => {
    await search({});
    expect(sent(f).excluded_source).toBe('freesound');
    await search({ excluded_source: 'jamendo' });
    expect(sent(f).excluded_source.split(',').sort()).toEqual(['freesound', 'jamendo']);
    await search({ source: 'freesound,jamendo', excluded_source: '' });
    expect(sent(f).source).toBe('jamendo');
    await search({ source: 'freesound' });
    expect(sent(f).source).toBeUndefined();
    await search({ excluded_source: 'x&license=by-nc' });
    expect(sent(f).license).toBeUndefined(); expect(sent(f).excluded_source).toBe('freesound');
  });
  it('license_type always requires commercial use; modification alone is not a search without it', async () => {
    await search({ license_type: 'modification' });
    expect(sent(f).license_type).toBe('commercial,modification');
    await search({ license_type: 'all-cc' });
    expect(sent(f).license_type).toBe('commercial');
    await search({ license_type: 'commercial,modification' });
    expect(sent(f).license_type).toBe('commercial,modification');
  });
  it('a call without licence codes keeps working as before for the other audio picker (commercial licence type, no code list)', async () => {
    await search({ license_type: 'commercial' });
    expect(sent(f).license).toBeUndefined(); expect(sent(f).license_type).toBe('commercial');
  });
});

describe('Wikimedia audio', () => {
  const page = (mime, extra = {}) => ({ pageid: 1, title: 'File:A.x', index: 1, imageinfo: [{ url: 'https://upload.wikimedia.org/a', mime, descriptionurl: 'https://commons.wikimedia.org/wiki/File:A', extmetadata: { LicenseShortName: { value: extra.lic || 'CC BY 4.0' }, Artist: { value: 'Ann' } } }] });
  it('accepts the m4a, aac and mp4 audio formats the studio can decode', () => {
    for (const m of ['audio/mp4', 'audio/aac', 'audio/x-m4a']) expect(normalizeCommonsAudio(page(m)), m).not.toBeNull();
    expect(normalizeCommonsAudio(page('audio/midi'))).toBeNull();
  });
  it('counts a file of a format the studio cannot play apart from files left out for their licence', async () => {
    const pages = [page('audio/ogg'), page('audio/ogg', { lic: 'CC BY-NC 4.0' }), page('audio/midi'), page('audio/mp4')];
    vi.stubGlobal('fetch', vi.fn(async () => ok({ query: { pages } })));
    const res = await wikimedia(ev('/api/wikimedia/audio/search', { query: 'rain' }));
    vi.unstubAllGlobals();
    const body = JSON.parse(res.body);
    expect(body.results).toHaveLength(2);
    expect(body).toMatchObject({ hiddenByLicense: 1, hiddenByFormat: 1 });
  });
});

describe('a provider rate limit reaches the browser with its own wait time', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('forwards Retry-After on a 429', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 429, headers: { get: (k) => (k.toLowerCase() === 'retry-after' ? '600' : null) }, text: async () => 'slow down' })));
    const res = await openverse(ev('/api/openverse/audio/search', { q: 'rain' }));
    expect(res.statusCode).toBe(429);
    expect(res.headers['Retry-After']).toBe('600');
  });
  it('sends no header when the provider gave none, and ignores a value that is not a wait time', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 429, headers: { get: () => '<script>' }, text: async () => '' })));
    const res = await openverse(ev('/api/openverse/audio/search', { q: 'rain' }));
    expect(res.headers['Retry-After']).toBeUndefined();
  });
});
