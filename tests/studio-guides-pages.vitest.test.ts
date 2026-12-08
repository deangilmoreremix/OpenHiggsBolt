import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GUIDES, GUIDES_BY_CATEGORY, getGuide } from '@/data/studioGuides';
import kb from '@/data/studioKnowledgeBase.json';
import { guideJsonLd, renderGuideHtml, renderHubHtml, GUIDE_CSS } from '@/lib/studioGuidesRender';

describe('public studio guides (/studios)', () => {
  it('has one guide per knowledge-base studio, with unique URL-safe slugs', () => {
    expect(GUIDES).toHaveLength(kb.studios.length);
    const slugs = GUIDES.map((g) => g.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('every guide has features, SEO within limits, a category and a video that exists in public/', () => {
    for (const g of GUIDES) {
      expect(g.features.length, g.slug).toBeGreaterThan(0);
      expect(g.seo.description.length, g.slug).toBeLessThanOrEqual(160);
      expect(new Set(g.features.map((f) => f.id)).size, g.slug).toBe(g.features.length);
      expect(g.video, `${g.slug} has no video`).not.toBeNull();
      for (const f of [g.video!.src, g.video!.poster]) expect(fs.existsSync(path.join('public', f)), `${g.slug}: ${f}`).toBe(true);
    }
    expect(GUIDES_BY_CATEGORY.flatMap((c) => c.guides)).toHaveLength(GUIDES.length);
  });

  it('related studios point at real guides', () => {
    for (const g of GUIDES) for (const r of g.relatedIds) expect(getGuide(r), `${g.slug} -> ${r}`).not.toBeNull();
  });

  it('renders every feature, the video, JSON-LD and links for every guide', () => {
    for (const g of GUIDES) {
      const html = renderGuideHtml(g);
      for (const f of g.features) expect(html, `${g.slug}/${f.id}`).toContain(`id="feature-${f.id}"`);
      expect(html).toContain(g.video!.src);
      const types = guideJsonLd(g, 'https://example.com').map((j) => j['@type']);
      expect(types).toEqual(expect.arrayContaining(['SoftwareApplication', 'BreadcrumbList', 'VideoObject']));
    }
    const hub = renderHubHtml();
    for (const g of GUIDES) expect(hub).toContain(`href="/studios/${g.slug}"`);
  });

  it('escapes content', () => {
    const g = { ...GUIDES[0], name: '<img src=x onerror=alert(1)>', shortDescription: '"><script>x</script>' };
    const html = renderGuideHtml(g);
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<script>x');
  });

  it('uses the SmartVideo GO cyan/violet palette, not the smartvid.app lime', () => {
    expect(GUIDE_CSS).toContain('#22d3ee');
    expect(GUIDE_CSS).not.toContain('#d9ff00');
  });
});
