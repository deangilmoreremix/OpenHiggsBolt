// @vitest-environment jsdom
// VO-10 slice C, end to end on the real page components: the Outreach builder (this prospect's own thumbnail) -> the server's allow-list -> applyVariantToPuck -> the real Puck render.
// With E2E_OUT=<dir> it also writes the rendered pages as HTML so a headless browser can load them (scripts/e2e-outreach-vo10c/render.cjs).
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

vi.hoisted(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
import { renderToString } from 'react-dom/server';
import { Render } from '@puckeditor/core';
import { filterHiddenSections } from '../puck/visibilityRules.js';
import { sanitizeVariant, applyVariantToPuck } from '../enhance/variants.js';
import { buildMetadata } from '../enhance/publishing.js';
import { puckConfig } from '../puck/config.jsx';
import { PageContext } from '../puck/context.js';
import { sanitizePuck } from '../templates.js';
import { buildProspectVariant } from '../../../../apps/video-outreach/src/lib/outreach/prospectPage.js';
import { approvedProfileFor } from '../../../../apps/video-outreach/src/lib/outreach/personalPage.js';
import { shareImageFor, sharePreviewFor, previewMetaTags } from '../../../../apps/video-outreach/src/lib/outreach/thumb/link.js';

const NOW = Date.parse('2026-12-01T12:00:00.000Z');
const GENERIC_POSTER = 'https://cdn.example/generic-poster.jpg';
const data = () => ({
  root: { props: { accent: '#2563eb', background: '#ffffff' } },
  content: [{ type: 'Hero', props: { id: 'hero', headline: 'GENERIC-HEADLINE', subhead: 'generic sub', buttons: [], formFields: [], showForm: 'no' } }],
});
const prospects = {
  ann: { id: 'a', firstName: 'Ann', company: 'Acme Plumbing', website: 'https://acme-plumbing.example', thumb: 'https://cdn.example/thumbs/ann-acme.jpg' },
  bob: { id: 'b', firstName: 'Bob', company: 'Bobs Bakery', website: 'https://bobs-bakery.example', thumb: 'https://cdn.example/thumbs/bob-bakery.jpg' },
  cy: { id: 'c', firstName: 'Cy', company: 'Cy Co', website: 'https://cy-co.example', thumb: '' },
};
const rec = (p) => ({ contactId: p.id, identity: new URL(p.website).hostname, status: 'complete', approved: { businessName: p.company }, overrides: {}, rejectedAssets: [], snapshot: { ref: new URL(p.website).hostname, at: '2026-12-01T10:00:00.000Z' } });
// What the studio builds for this prospect's link only (their own still), what the server stores and re-checks, and what the route renders.
const builtFor = (p) => buildProspectVariant(p, approvedProfileFor(p, rec(p), null, { now: NOW }), { now: NOW, thumbnail: shareImageFor({ contactId: p.id, stillUrl: p.thumb }) }).variant;
const page = { id: 'pg1', video_url: 'https://cdn.example/page.mp4', poster_url: GENERIC_POSTER, title: 'Campaign video' };
const serve = (stored) => {
  const v = sanitizeVariant(stored);
  const puck = Object.keys(v).length ? (sanitizePuck(applyVariantToPuck(data(), v, { now: NOW }).data) || data()) : data();
  const d = filterHiddenSections(puck, { tokens: {}, personalLink: true, now: NOW });
  const poster = v.thumbnail || page.poster_url;
  const html = renderToString(<PageContext.Provider value={{ page: { ...page, poster_url: poster }, tokens: {}, personalLink: true, now: NOW, handlers: {}, preview: false }}><Render config={puckConfig} data={d} /></PageContext.Provider>);
  const og = buildMetadata({ id: 'pg1', title: 'Campaign video', poster_url: page.poster_url, config: {} }, { personal: true, personalImage: v.thumbnail });
  const head = previewMetaTags({ image: og.openGraph.images?.[0] || '', title: og.openGraph.title, description: '', url: 'https://go.example/p/pg1', imageWidth: 960, imageHeight: 540 });
  return { html, head };
};

describe('each prospect\u2019s page shows their own thumbnail and no one else\u2019s', () => {
  const ann = serve(builtFor(prospects.ann)); const bob = serve(builtFor(prospects.bob)); const cy = serve(builtFor(prospects.cy)); const generic = serve({});
  it('the video poster on the page is that prospect\u2019s thumbnail', () => {
    expect(ann.html).toContain(prospects.ann.thumb); expect(bob.html).toContain(prospects.bob.thumb)
    expect(ann.html).not.toContain(prospects.bob.thumb); expect(bob.html).not.toContain(prospects.ann.thumb)
  });
  it('the preview picture of the link is the same thumbnail', () => {
    expect(ann.head).toContain(`content="${prospects.ann.thumb}"`); expect(bob.head).toContain(`content="${prospects.bob.thumb}"`)
    expect(ann.head).not.toContain('bob-bakery'); expect(bob.head).not.toContain('ann-acme')
  });
  it('a prospect with no thumbnail, and the generic page, keep the page\u2019s own picture', () => {
    for (const x of [cy, generic]) { expect(x.html).toContain(GENERIC_POSTER); expect(x.head).toContain(GENERIC_POSTER); expect(x.html + x.head).not.toMatch(/thumbs\//) }
  });
  it('an unsafe stored thumbnail never reaches the page', () => {
    for (const bad of ['javascript:alert(1)', 'http://cdn.example/t.jpg', 'https://cdn.example/t.gif', 'https://cdn.example/t.jpg"onerror="x']) {
      const x = serve({ ...builtFor(prospects.ann), thumbnail: bad }); expect(x.html).not.toContain(bad); expect(x.html).toContain(GENERIC_POSTER); expect(x.html).not.toContain('onerror')
    }
  });
  it('writes the pages for the browser check when E2E_OUT is set', () => {
    if (!process.env.E2E_OUT) return;
    fs.mkdirSync(process.env.E2E_OUT, { recursive: true });
    for (const [name, x] of Object.entries({ ann, bob, cy })) fs.writeFileSync(path.join(process.env.E2E_OUT, `${name}.html`), JSON.stringify(x));
    fs.writeFileSync(path.join(process.env.E2E_OUT, 'expect.json'), JSON.stringify({ ann: prospects.ann.thumb, bob: prospects.bob.thumb, generic: GENERIC_POSTER }));
    expect(fs.existsSync(path.join(process.env.E2E_OUT, 'ann.html'))).toBe(true);
  });
});
