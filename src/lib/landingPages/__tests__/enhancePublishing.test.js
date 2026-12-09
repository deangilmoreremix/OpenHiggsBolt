import { describe, expect, it } from 'vitest';
import { validateSlug, slugify, sanitizePublish, scheduleState, accessFor, buildMetadata, stripPii, embedHtml, allowedFrameAncestors, qrTargetFor, publicPath, slugPath, endBeforeStart, zonedToUtc } from '../enhance/publishing.js';

const NOW = Date.parse('2026-12-10T12:00:00Z');

describe('slugs (VP-105)', () => {
  it.each([['my-page', true], ['ab', false], ['Admin', false], ['studio', false], ['a--b', false], ['-a-b', false], ['hello world', false], ['café', false], ['x'.repeat(61), false], ['', false], ['pizza-2026', true]])('%s -> %s', (s, ok) => {
    expect(validateSlug(s).ok).toBe(ok);
  });
  it('slugify gives a valid suggestion', () => {
    expect(slugify("Joe's Pizza — Austin!")).toBe('joe-s-pizza-austin');
    expect(validateSlug(slugify('Café Déjà Vu')).ok).toBe(true);
    expect(slugify('***')).toBe('');
  });
});

describe('publish settings (VP-106, 107, 111..113)', () => {
  it('bounds and allow-lists everything', () => {
    const p = sanitizePublish({ slug: 'Bad Slug!', seoTitle: 'T'.repeat(200), metaDescription: 'D'.repeat(500), ogImage: 'http://x/i.png', visibility: 'secret', publishAt: 'nope', expiresAt: '2026-12-31T00:00:00Z', timeZone: 'Mars/Base', expiredUrl: 'javascript:1', embedOrigins: ['https://a.example', 'http://b.example', 'https://c.example/path', 'https://d.example?x=1'], extra: 'dropped' });
    expect(p).toMatchObject({ slug: '', visibility: 'public', publishAt: '', ogImage: '', timeZone: '', expiredUrl: '', embedOrigins: ['https://a.example'] });
    expect(p.seoTitle).toHaveLength(70); expect(p.metaDescription).toHaveLength(160);
    expect(p.extra).toBeUndefined();
    expect(sanitizePublish(null).visibility).toBe('public');
  });
  it('drops an expiry that is before the start', () => {
    expect(sanitizePublish({ publishAt: '2026-12-20T00:00:00Z', expiresAt: '2026-12-10T00:00:00Z' }).expiresAt).toBe('');
  });
  it('converts a wall-clock time in a zone to UTC across daylight saving', () => {
    expect(zonedToUtc('2026-12-24T09:00', 'America/New_York')).toBe('2026-12-24T14:00:00.000Z');
    expect(zonedToUtc('2026-07-04T09:00', 'America/New_York')).toBe('2026-07-04T13:00:00.000Z');
    expect(zonedToUtc('2026-12-24T09:00', 'Asia/Kolkata')).toBe('2026-12-24T03:30:00.000Z');
    expect(zonedToUtc('garbage', 'UTC')).toBe('');
    expect(zonedToUtc('2026-12-24T09:00', 'Nope/Zone')).toBe('');
  });
  it('schedule is decided from the clock at read time', () => {
    const pub = { publishAt: '2026-12-11T00:00:00Z', expiresAt: '2026-12-20T00:00:00Z' };
    expect(scheduleState(pub, NOW)).toBe('scheduled');
    expect(scheduleState(pub, Date.parse('2026-12-15T00:00:00Z'))).toBe('live');
    expect(scheduleState(pub, Date.parse('2026-12-20T00:00:00Z'))).toBe('expired');
    expect(scheduleState({}, NOW)).toBe('live');
  });
});

describe('access (VP-111..113)', () => {
  const page = (publish, published = true) => ({ published, config: { publish } });
  it('unpublished is hidden from visitors, visible to the owner', () => {
    expect(accessFor(page({}, false), { now: NOW })).toMatchObject({ allowed: false, status: 404 });
    expect(accessFor(page({}, false), { isOwner: true, now: NOW }).allowed).toBe(true);
  });
  it('scheduled is 404, expired is 410 with the fallback, owner keeps access to both', () => {
    expect(accessFor(page({ publishAt: '2026-12-11T00:00:00Z' }), { now: NOW })).toMatchObject({ allowed: false, status: 404, reason: 'scheduled' });
    const e = accessFor(page({ expiresAt: '2026-12-01T00:00:00Z', expiredUrl: 'https://x.example/new', expiredMessage: 'Offer over' }), { now: NOW });
    expect(e).toMatchObject({ allowed: false, status: 410, fallbackUrl: 'https://x.example/new', message: 'Offer over' });
    expect(accessFor(page({ expiresAt: '2026-12-01T00:00:00Z' }), { isOwner: true, now: NOW }).allowed).toBe(true);
  });
  it('unlisted is reachable by link; private is not reachable by visitors', () => {
    expect(accessFor(page({ visibility: 'unlisted' }), { now: NOW })).toMatchObject({ allowed: true, reason: 'unlisted' });
    expect(accessFor(page({ visibility: 'private' }), { now: NOW })).toMatchObject({ allowed: false, status: 404 });
    expect(accessFor(page({ visibility: 'private' }), { isOwner: true, now: NOW }).allowed).toBe(true);
  });
});

describe('metadata (VP-106..108)', () => {
  const page = { id: 'abc12345XY', title: 'Joe call joe@x.example or +1 512 555 0100', poster_url: 'https://cdn.example/p.jpg', config: { subhead: 'Hi {{firstname}} — wood-fired pizza', publish: { slug: 'joes-pizza', metaDescription: '' } } };
  it('strips contact details and tokens from public metadata', () => {
    const m = buildMetadata(page, { origin: 'https://go.example' });
    expect(JSON.stringify(m)).not.toMatch(/@x\.example|555|\{\{/);
    expect(m.alternates.canonical).toBe('https://go.example/p/abc12345XY'); // the id link; the saved link name is not served yet
    expect(m.robots).toEqual({ index: true, follow: true });
    expect(m.openGraph.images).toEqual(['https://cdn.example/p.jpg']);
  });
  it('personal links and non-public pages are noindex and carry no canonical', () => {
    expect(buildMetadata(page, { personal: true, origin: 'https://go.example' })).toMatchObject({ robots: { index: false, follow: false } });
    expect(buildMetadata(page, { personal: true, origin: 'https://go.example' }).alternates).toBeUndefined();
    expect(buildMetadata({ ...page, config: { publish: { visibility: 'unlisted' } } }).robots.index).toBe(false);
  });
  it('uses the approved SEO title / OG fields when set', () => {
    const m = buildMetadata({ ...page, config: { publish: { seoTitle: 'Joe’s Pizza | Austin', ogTitle: 'Order now', ogImage: 'https://cdn.example/og.png', ogDescription: 'Fresh' } } });
    expect(m.title).toBe('Joe’s Pizza | Austin'); expect(m.openGraph).toMatchObject({ title: 'Order now', images: ['https://cdn.example/og.png'] });
    expect(stripPii('call 512-555-0100 now')).toBe('call now');
  });
  it('public path is always the working id link; the saved link name is shown separately', () => {
    // Changed: this used to assert '/p/joes-pizza', but /p/<slug> returns 404 until custom links are served.
    expect(publicPath(page)).toBe('/p/abc12345XY');
    expect(publicPath({ id: 'abc12345XY', config: {} })).toBe('/p/abc12345XY');
    expect(slugPath(page)).toBe('/p/joes-pizza');
    expect(slugPath({ id: 'abc12345XY', config: {} })).toBe('');
  });
  it('endBeforeStart flags an end that is not after the start', () => {
    expect(endBeforeStart('2026-12-24T09:00:00Z', '2026-12-24T08:00:00Z')).toBe(true);
    expect(endBeforeStart('2026-12-24T09:00:00Z', '2026-12-24T09:00:00Z')).toBe(true);
    expect(endBeforeStart('2026-12-24T09:00:00Z', '2026-12-25T09:00:00Z')).toBe(false);
    expect(endBeforeStart('', '2026-12-25T09:00:00Z')).toBe(false);
  });
});

describe('embed and QR (VP-109, 110)', () => {
  it('builds a responsive, sandbox-friendly embed and refuses non-https', () => {
    const h = embedHtml('https://go.example/p/abc12345', { maxWidth: 99999, aspect: '9/16', title: 'A "quoted" <b>' });
    expect(h).toContain('max-width:1920px'); expect(h).toContain('aspect-ratio:9 / 16'); expect(h).toContain('loading="lazy"'); expect(h).toContain('?embed=1');
    expect(h).not.toMatch(/<b>|"quoted"/);
    expect(embedHtml('javascript:alert(1)')).toBe('');
    expect(embedHtml('http://x.example/p/a')).toBe('');
    expect(embedHtml('https://x.example/p/a', { aspect: 'x' })).toContain('16 / 9');
  });
  it('frame-ancestors follows the origin policy', () => {
    expect(allowedFrameAncestors({})).toBe('*');
    expect(allowedFrameAncestors({ embedAnywhere: false, embedOrigins: ['https://blog.example'] })).toBe("'self' https://blog.example");
    expect(allowedFrameAncestors({ visibility: 'private' })).toBe("'none'");
  });
  it('QR encodes only this app\'s published https page URL', () => {
    expect(qrTargetFor('https://go.example/p/joes-pizza?c=secret#x', 'https://go.example')).toBe('https://go.example/p/joes-pizza');
    expect(() => qrTargetFor('http://go.example/p/abc12345', 'https://go.example')).toThrow(/secure/);
    expect(() => qrTargetFor('https://evil.example/p/abc12345', 'https://go.example')).toThrow(/only point at this page/);
    expect(() => qrTargetFor('https://go.example/studio', 'https://go.example')).toThrow(/published page/);
    expect(() => qrTargetFor('https://u:p@go.example/p/abc12345', 'https://go.example')).toThrow();
    expect(() => qrTargetFor('nonsense', 'https://go.example')).toThrow();
  });
});
