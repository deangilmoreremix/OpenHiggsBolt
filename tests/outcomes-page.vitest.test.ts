import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { STUDIO_GOALS, outcomeTiles, outcomesHead, renderOutcomesHtml } from '../src/studioGuides/outcomes.js';
import { getAllDemos } from '../src/studioGuides/loadDemoPages.js';
import { getAllGuides, getGuideGroups } from '../src/studioGuides/loadGuides.js';
import { TAB_LABELS } from '../components/studioMenuGroups.js';
import sitemap from '../app/sitemap.js';

const guides = getAllGuides();
const demos = getAllDemos();
const tiles = outcomeTiles(guides, demos);
const html = renderOutcomesHtml(tiles, guides.length, getGuideGroups());

describe('/outcomes', () => {
  it('lists every studio in the menu under a goal', () => {
    const listed = STUDIO_GOALS.flatMap((g) => g.studios);
    expect([...listed].sort()).toEqual(Object.keys(TAB_LABELS).sort());
    for (const id of listed) expect(html, id).toContain(`href="${tiles[id].href}"`);
  });

  it('has no broken link or image', () => {
    const pages = new Set([
      '/', '/studio', '/sign-up', '/studios/', '/demos/', '/outcomes/', '/terms', '/privacy', '/support',
      ...guides.map((g) => `/studios/${g.slug}/`),
      ...demos.map((d) => `/demos/${d.id}/`),
      // Only studios with neither a guide nor a demo page link into the app.
      ...Object.values(tiles).filter((t) => t.action === 'Open the studio').map((t) => `/studio/${t.id}`),
    ]);
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThan(40);
    for (const href of hrefs) {
      if (href.startsWith('#')) expect(html, href).toContain(`id="${href.slice(1)}"`);
      else expect(pages.has(href.split('#')[0]), href).toBe(true);
    }
    for (const [, src] of html.matchAll(/src="([^"]+)"/g)) expect(fs.existsSync(path.join(process.cwd(), 'public', src)), src).toBe(true);
  });

  it('has search metadata and a sitemap entry', () => {
    expect(outcomesHead(tiles).canonical).toBe('https://go.smartvid.app/outcomes/');
    expect(sitemap().map((e) => e.url)).toContain('https://go.smartvid.app/outcomes/');
  });
});
