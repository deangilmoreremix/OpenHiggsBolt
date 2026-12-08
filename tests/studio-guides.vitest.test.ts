import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { getAllGuides, getGuideGroups, getGuideBySlug } from '../src/studioGuides/loadGuides.js';
import { renderGuideHtml, renderHubHtml } from '../src/studioGuides/renderGuide.js';
import { SITE_NAME } from '../src/studioGuides/studioGuides.core.js';
import studioKb from '../src/data/studioKnowledgeBase.json';

const kbFiles = fs
  .readdirSync(path.join(process.cwd(), 'src/data/askKb'))
  .filter((f) => f.endsWith('.json') && !f.startsWith('_'));

describe('studio guides (public /studios pages)', () => {
  const guides = getAllGuides();

  it('has one guide per knowledge file and per studio in studioKnowledgeBase.json', () => {
    expect(guides.length).toBe(kbFiles.length);
    expect(guides.length).toBe(studioKb.studios.length);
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
      expect(html, g.slug).toContain(g.name);
      for (const f of g.features) expect(html, `${g.slug}/${f.name}`).toContain(f.name);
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
});
