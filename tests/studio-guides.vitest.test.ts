import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getAllGuides, getGuideGroups, getGuideBySlug } from '../src/studioGuides/loadGuides.js';
import { GUIDE_CSS, guideHead, renderGuideHtml, renderHubHtml } from '../src/studioGuides/renderGuide.js';
import { SITE_NAME, SITE_ORIGIN, guideUrl, hubUrl } from '../src/studioGuides/studioGuides.core.js';
import sitemap from '../app/sitemap.js';
import studioKb from '../src/data/studioKnowledgeBase.json';

const kbFiles = fs
  .readdirSync(path.join(process.cwd(), 'src/data/askKb'))
  .filter((f) => f.endsWith('.json') && !f.startsWith('_'));

describe('studio guides (public /studios pages)', () => {
  it('keeps publicImages.json in sync with public/studio-guides (run scripts/gen-studio-guide-images.mjs)', () => {
    const dir = path.join(process.cwd(), 'public/studio-guides');
    const onDisk = fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => `/studio-guides/${path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')}`)
      .sort();
    const listed = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/studioGuides/publicImages.json'), 'utf8'));
    expect(listed).toEqual(onDisk);
  });

  const guides = getAllGuides();

  it('has one guide per knowledge file and per studio in studioKnowledgeBase.json', () => {
    expect(guides.length).toBe(kbFiles.length);
    // Every studio in the assistant's knowledge base has a guide; studios that are not in it (for example SmartDownloader) may add more.
    expect(guides.length).toBeGreaterThanOrEqual(studioKb.studios.length);
    const ids = new Set(guides.map((g) => g.studioId));
    for (const s of studioKb.studios) expect(ids.has(s.id), s.id).toBe(true);
  });

  it('gives every guide a unique, URL-safe slug', () => {
    const slugs = guides.map((g) => g.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('gives every guide features, a description and SEO metadata within limits', () => {
    for (const g of guides) {
      expect(g.features.length, g.slug).toBeGreaterThan(0);
      for (const f of g.features) expect(f.definition, `${g.slug}/${f.id}`).not.toBe('');
      expect(new Set(g.features.map((f) => f.id)).size, g.slug).toBe(g.features.length);
      expect(g.seo.description.length, g.slug).toBeLessThanOrEqual(160);
      expect(g.seo.title, g.slug).toContain(SITE_NAME);
    }
  });

  it('places every guide in a hub category', () => {
    const grouped = getGuideGroups().flatMap((c) => c.guides);
    expect(grouped.length).toBe(guides.length);
  });

  it('renders each guide page with its name, features and FAQ', () => {
    for (const g of guides) {
      const html = renderGuideHtml(g, guides.length);
      // The page escapes text (for example "&" becomes "&amp;"), so compare against the escaped form.
      const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      expect(html, g.slug).toContain(esc(g.name));
      for (const f of g.features) expect(html, `${g.slug}/${f.name}`).toContain(esc(f.name));
    }
  });

  it('renders the hub with a link to every guide', () => {
    const html = renderHubHtml(getGuideGroups(), guides.length);
    for (const g of guides) expect(html, g.slug).toContain(`/studios/${g.slug}`);
  });

  it('resolves a guide by slug and returns null for an unknown slug', () => {
    expect(getGuideBySlug(guides[0].slug)?.slug).toBe(guides[0].slug);
    expect(getGuideBySlug('no-such-studio')).toBeNull();
  });

  it('"Open" buttons link to a same-site path, never a protocol-relative "//" URL', () => {
    for (const g of guides) {
      const html = renderGuideHtml(g, guides.length);
      expect(html, g.slug).not.toMatch(/href="\/\//);
      expect(html, g.slug).toContain(`href="/${g.route}"`);
    }
  });

  it('records where each guide was checked: real source files, a verification stamp and the unconfirmed items', () => {
    for (const f of kbFiles) {
      const kb = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/data/askKb', f), 'utf8'));
      expect(kb.sourceFiles.length, f).toBeGreaterThan(0);
      for (const p of kb.sourceFiles) expect(fs.existsSync(path.join(process.cwd(), p)), `${f}: ${p}`).toBe(true);
      expect(kb.verification?.status, f).toBe('code-review');
      expect(kb.verification?.evidence?.length, f).toBeGreaterThan(20);
      expect(kb.verification?.verifiedAt, f).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Array.isArray(kb.notConfirmed), f).toBe(true);
    }
  });

  // SmartAgentSDR has no recorded walkthrough or screenshot yet (it is an add-on shown as a locked preview), so its guide has no video.
  // Remove it from this list once a tour is recorded.
  const NO_TOUR_YET = new Set<string>(['smartsales', 'microdrama', 'smartchat', 'smartreports']); // these have a demo but no narrated how-to yet

  it("plays the studio's own how-to video on every guide, with a real image, all existing in public/", () => {
    for (const g of guides) {
      if (NO_TOUR_YET.has(g.studioId)) {
        expect(g.tour, `${g.slug} now has a video: remove it from NO_TOUR_YET`).toBeNull();
        continue;
      }
      expect(g.tour, `${g.slug} has no how-to video`).not.toBeNull();
      for (const f of [g.tour.video, g.tour.poster, g.overview]) expect(fs.existsSync(path.join(process.cwd(), 'public', f)), `${g.slug}: ${f}`).toBe(true);
      expect(g.tour.video, g.slug).toMatch(/^\/deep-dives\/.+\.mp4$/);
      expect(g.overview, g.slug).not.toBe('/banner.png');
      const html = renderGuideHtml(g, guides.length);
      expect(html, g.slug).toContain(g.tour.video);
      // The tour is the hero video and the promo has its own section, both from this app's own recordings.
      expect(html, g.slug).toContain('id="tour"');
      if (g.promo) {
        for (const f of [g.promo.src, g.promo.poster]) expect(fs.existsSync(path.join(process.cwd(), 'public', f)), `${g.slug}: ${f}`).toBe(true);
        expect(html, g.slug).toContain('id="promo"');
        expect(html, g.slug).toContain(g.promo.src);
      }
      for (const v of g.videos) {
        for (const f of [v.src, v.poster]) expect(fs.existsSync(path.join(process.cwd(), 'public', f)), `${g.slug}: ${f}`).toBe(true);
        expect(v.seconds, `${g.slug}/${v.title}`).toBeGreaterThan(0);
        expect(html, g.slug).toContain(v.src);
      }
    }
  });

  it("adds the studio's short promo wherever one was made", () => {
    const promoFiles = fs.readdirSync(path.join(process.cwd(), 'public/demos')).filter((f) => f.endsWith('.mp4')).map((f) => f.replace('.mp4', ''));
    for (const id of promoFiles.filter((p) => p !== 'tour' && p !== 'personalization')) {
      const g = guides.find((x) => x.studioId === id || (id === 'skills' && x.studioId === 'recipes') || (id === 'agentsdr-promo' && x.studioId === 'agentsdr') || (id === 'caption-studio' && x.studioId === 'clipping'));
      expect(g, `no guide for promo ${id}`).toBeTruthy();
      const onGuide = id === 'caption-studio' ? g.videos.length : g.promo ? 1 : 0;
      expect(onGuide, `${id} promo not on its guide`).toBeGreaterThan(0);
    }
  });

  it("titles each promo with the guide's own name, not the older demo name", () => {
    for (const g of guides) for (const v of g.videos.filter((x) => x.src.startsWith('/demos/') && !/caption/i.test(x.src))) {
      expect(v.title, g.slug).toBe(`${g.name}: quick demo`);
    }
  });

  it('lists the hub and every guide in the sitemap as a full address with a trailing slash', () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toContain(`${SITE_ORIGIN}/studios/`);
    for (const g of guides) expect(urls, g.slug).toContain(`${SITE_ORIGIN}/studios/${g.slug}/`);
    for (const u of urls) expect(u).toMatch(/^https:\/\/[^/]+\/.*\/$/);
  });

  it('gives the hub and every guide one full address with a trailing slash in the canonical link and structured data', () => {
    expect(hubUrl()).toBe(`${SITE_ORIGIN}/studios/`);
    const urlsIn = (v: unknown): string[] => (v && typeof v === 'object' ? Object.entries(v as object).flatMap(([k, x]) => (['url', 'item'].includes(k) && typeof x === 'string' ? [x] : urlsIn(x))) : []);
    const hub = guideHead(null, SITE_ORIGIN, getGuideGroups());
    expect(hub.canonical).toBe(hubUrl());
    expect(hub.image).toMatch(/^https:\/\//);
    const hubUrls = urlsIn(hub.jsonLd);
    expect(hubUrls).toContain(hubUrl());
    for (const g of guides) expect(hubUrls, g.slug).toContain(guideUrl(g.slug));
    for (const g of guides) {
      const head = guideHead(g, SITE_ORIGIN, getGuideGroups());
      expect(head.canonical, g.slug).toBe(guideUrl(g.slug));
      expect(head.image, g.slug).toMatch(/^https:\/\//);
      expect(urlsIn(head.jsonLd), g.slug).toContain(guideUrl(g.slug));
      for (const u of urlsIn(head.jsonLd)) expect(u, g.slug).toMatch(/^https:\/\/[^/]+\//);
    }
  });

  it('uses the SmartVideo GO cyan/violet palette', () => {
    expect(GUIDE_CSS).toContain('#22d3ee');
    expect(GUIDE_CSS).toContain('#a855f7');
    expect(GUIDE_CSS).not.toMatch(/d9ff00|c4e600/i);
  });

  it('never renders an image with an empty or undefined source', () => {
    for (const g of guides) {
      const html = renderGuideHtml(g, guides.length);
      expect(html, g.slug).not.toMatch(/(?:src|href)="(undefined|null|)"/);
    }
  });

  it('uses a studio screenshot as the hero wherever one is on disk', () => {
    const dir = path.join(process.cwd(), 'public/studio-guides/shots');
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.jpg'))) {
      const id = f.replace('.jpg', '');
      const g = guides.find((x) => x.studioId === id);
      expect(g, `no guide for screenshot ${id}`).toBeTruthy();
      expect(g.overview).toBe(`/studio-guides/shots/${f}`);
    }
  });

  it('every feature screenshot in shots.json exists and belongs to a real feature', () => {
    const shots = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/studioGuides/shots.json'), 'utf8'));
    for (const [id, entry] of Object.entries(shots) as [string, any][]) {
      const g = guides.find((x) => x.studioId === id);
      expect(g, `no guide for ${id}`).toBeTruthy();
      for (const [name, s] of Object.entries(entry.features || {}) as [string, any][]) {
        expect(fs.existsSync(path.join(process.cwd(), 'public', s.src)), `${id}/${name}: file missing`).toBe(true);
        const f = g.features.find((x) => x.name === name);
        expect(f, `${id}: no feature named "${name}"`).toBeTruthy();
        expect(f.screenshot, `${id}/${name} not applied`).toBe(s.src);
        expect(s.caption.length).toBeGreaterThan(5);
      }
    }
  });
});
