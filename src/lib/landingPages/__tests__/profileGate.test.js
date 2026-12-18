// businessProfile.publishable is not dead code: it is the first step of approvedView, which every path from a discovered profile to
// a page goes through. These tests pin that down, and the publish gate (server and editor) now also refuses a customer quote taken
// from the website that the owner has not approved with permission.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeDiscovery, approveProfile, setTestimonialPermission, publishable } from '../enhance/businessProfile.js';
import { approvedView } from '../enhance/approvedView.js';
import { applySiteProfile } from '../enhance/applySiteProfile.js';
import { checkPage, criticalIssues, unapprovedQuotesOnPage } from '../enhance/qualityGate.js';
import { assertPublishable } from '../server/publishGate.js';
import { defaultConfig } from '../templates.js';
import { HttpError } from '../server/errors.js';

const IMG = 'https://img.test/';
const QUOTE_OK = 'Best pasta in Austin, hands down.'; const QUOTE_NO = 'The staff were lovely and kind.';
const profile = () => {
  let p = normalizeDiscovery({
    discoveredAssets: [{ url: IMG + 'owned.jpg', category: 'product' }, { url: IMG + 'third.jpg', category: 'team' }],
    businessProfile: { name: 'Disc Bistro', tagline: 'Handmade pasta', testimonials: [{ quote: QUOTE_OK, by: 'Maya' }, { quote: QUOTE_NO, by: 'Joe' }] },
  }, { websiteUrl: 'https://disc-bistro.test', now: '2026-12-01T00:00:00.000Z' });
  p = approveProfile(p, [...p.testimonials.map((t) => t.id), ...p.assets.map((a) => a.id)]);
  p = setTestimonialPermission(p, p.testimonials.find((t) => t.quote === QUOTE_OK).id, true);
  p.assets = p.assets.map((a) => (/third/.test(a.url) ? { ...a, rights: 'third_party' } : { ...a, rights: 'owned' }));
  return p;
};
const withQuote = (cfg, quote) => ({ ...cfg, puck: { ...cfg.puck, content: [...cfg.puck.content, { type: 'TextBlock', props: { id: 'tb-quote', eyebrow: '', title: 'Kind words', text: quote, align: 'center' } }] } });

describe('publishable() is the gate in front of every page write', () => {
  it('releases only approved, rights-cleared items', () => {
    const pub = publishable(profile());
    expect(pub.testimonials.map((t) => t.quote)).toEqual([QUOTE_OK]);
    expect(pub.assets.map((a) => a.url)).toEqual([IMG + 'owned.jpg']);
  });
  it('approvedView (what buildProposals and "Create from website" read) holds exactly that', () => {
    const v = approvedView(profile());
    expect(v.testimonials.map((t) => t.quote)).toEqual([QUOTE_OK]);
    expect(v.assets.map((a) => a.url)).toEqual([IMG + 'owned.jpg']);
  });
  it('"Create from website" never writes the held quote or the third-party picture into the page', () => {
    const cfg = applySiteProfile(defaultConfig('puck-starter'), profile());
    const text = JSON.stringify(cfg.puck);
    expect(text).not.toContain(QUOTE_NO); expect(text).not.toContain('third.jpg');
  });
  it('every non-test caller of buildProposals / applySiteProfile hands it an approvedView', () => {
    const root = path.resolve(__dirname, '../../..');
    const files = []; const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const f = path.join(d, e.name); if (e.isDirectory()) { if (!/node_modules|__tests__/.test(f)) walk(f); } else if (/\.(js|jsx|ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name) && e.name !== 'profilePatch.js') files.push(f); });   // (profilePatch.js is skipped: it defines buildProposals)
    walk(path.join(root, 'apps/video-pages')); walk(path.join(root, 'lib/landingPages'));
    const calls = [];
    files.forEach((f) => { const t = fs.readFileSync(f, 'utf8'); for (const m of t.matchAll(/\bbuildProposals\(([^,)]*)/g)) if (!/function/.test(t.slice(Math.max(0, m.index - 12), m.index))) calls.push({ f: path.relative(root, f), arg: m[1].trim() }); });
    expect(calls.length).toBeGreaterThan(0);
    calls.forEach((c) => expect(c.arg, c.f).toMatch(/^(approvedView\(|view$)/));
  });
});

describe('publishing is refused for a quote that was not approved with permission', () => {
  it('flags the held quote as critical, and not the permitted one', () => {
    const p = profile(); const base = defaultConfig('puck-starter');
    expect(unapprovedQuotesOnPage(withQuote(base, QUOTE_OK).puck, p)).toEqual([]);
    const hit = unapprovedQuotesOnPage(withQuote(base, `"${QUOTE_NO}" - Joe`).puck, p);
    expect(hit).toHaveLength(1); expect(hit[0].componentId).toBe('tb-quote');
    const report = checkPage({ puck: withQuote(base, QUOTE_NO).puck, page: { video_url: 'https://x.io/v.mp4' }, profile: p });
    expect(criticalIssues(report.issues).map((i) => i.rule)).toEqual(['unconfirmed-quote']);
  });
  it('the server gate throws 422 PUBLISH_BLOCKED for it; once permission is granted it passes', () => {
    const p = profile(); const cfg = { ...withQuote(defaultConfig('puck-starter'), QUOTE_NO), businessProfile: p };
    let err; try { assertPublishable({ config: cfg, page: { video_url: 'https://x.io/v.mp4' } }); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(HttpError); expect(err.status).toBe(422); expect(err.code).toBe('PUBLISH_BLOCKED');
    const granted = setTestimonialPermission(p, p.testimonials.find((t) => t.quote === QUOTE_NO).id, true);
    const approved = { ...granted, testimonials: granted.testimonials.map((t) => ({ ...t, approved: true })) };
    expect(() => assertPublishable({ config: { ...cfg, businessProfile: approved }, page: { video_url: 'https://x.io/v.mp4' } })).not.toThrow();
  });
  it('a page with no saved profile, or quotes the owner wrote, is never blocked by this rule', () => {
    expect(unapprovedQuotesOnPage(withQuote(defaultConfig('puck-starter'), QUOTE_NO).puck, null)).toEqual([]);
    expect(unapprovedQuotesOnPage(withQuote(defaultConfig('puck-starter'), 'Totally different words here.').puck, profile())).toEqual([]);
  });
});
