import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXTRA_APPS, OUTCOME_PATHS, STUDIO_GOALS, outcomeTiles, outcomesHead, renderOutcomesHtml } from '../src/studioGuides/outcomes.js';
import { getAllDemos } from '../src/studioGuides/loadDemoPages.js';
import { getAllGuides, getGuideGroups } from '../src/studioGuides/loadGuides.js';
import { TAB_LABELS } from '../components/studioMenuGroups.js';
import sitemap from '../app/sitemap.js';

const guides = getAllGuides();
const demos = getAllDemos();
const tiles = outcomeTiles(guides, demos);
const html = renderOutcomesHtml(tiles, guides.length, getGuideGroups(), guides, demos);

describe('/outcomes', () => {
  it('lists every studio in the menu under a goal', () => {
    const listed = STUDIO_GOALS.flatMap((g) => g.studios);
    expect([...new Set(listed)].sort()).toEqual(Object.keys(TAB_LABELS).sort());
    for (const id of listed) expect(html, id).toContain(`href="${tiles[id].href}"`);
  });

  it('explains how each outcome is reached, what it needs, what you get and its limits', () => {
    expect(Object.keys(OUTCOME_PATHS).sort()).toEqual(STUDIO_GOALS.map((g) => g.id).sort());
    for (const goal of STUDIO_GOALS) {
      const p = OUTCOME_PATHS[goal.id];
      expect(p.steps.length, goal.id).toBeGreaterThanOrEqual(3);
      expect(p.steps.length, goal.id).toBeLessThanOrEqual(5);
      const used = p.steps.flatMap(([ids]) => ids);
      for (const id of goal.studios) expect(used, `${goal.id} steps miss ${id}`).toContain(id);
      for (const id of used) expect(goal.studios.includes(id) || id in EXTRA_APPS, `${goal.id}: ${id}`).toBe(true);
      for (const [ids, does, hands] of p.steps) for (const v of [ids.length, does, hands]) expect(v, goal.id).toBeTruthy();
      for (const key of ['need', 'get', 'limits']) expect(p[key]?.length, `${goal.id} ${key}`).toBeGreaterThan(0);
    }
    for (const title of ['How you get there', 'What you need', 'What you walk away with', "What it won't do"]) expect(html.split(title).length - 1, title).toBe(STUDIO_GOALS.length);
  });

  it('puts a watch button on the steps, pointing at a demo that exists', () => {
    const links = [...html.matchAll(/data-watch href="\/demos\/([^/]+)\/#demo-video"/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(30);
    for (const id of links) expect(demos.map((d) => d.id)).toContain(id);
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
