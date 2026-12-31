// @vitest-environment jsdom
// VO-10 slice B, end to end on the real page components: the Outreach builder (approved variables only) -> the server's allow-list -> applyVariantToPuck -> the real Puck render.
// With E2E_OUT=<dir> it also writes the rendered pages as HTML so a headless browser can load them (scripts/e2e-outreach-vo10b/render.cjs).
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

vi.hoisted(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
import { renderToString } from 'react-dom/server';
import { Render } from '@puckeditor/core';
import { filterHiddenSections } from '../puck/visibilityRules.js';
import { sanitizeVariant, applyVariantToPuck } from '../enhance/variants.js';
import { puckConfig } from '../puck/config.jsx';
import { PageContext } from '../puck/context.js';
import { sanitizePuck } from '../templates.js';
import { buildProspectVariant } from '../../../../apps/video-outreach/src/lib/outreach/prospectPage.js';
import { approvedProfileFor } from '../../../../apps/video-outreach/src/lib/outreach/personalPage.js';
import { approveVar, rejectVar } from '../../../../apps/video-outreach/src/lib/outreach/research/approvedVars.js';

const data = () => ({
  root: { props: { accent: '#2563eb', background: '#ffffff' } },
  content: [
    { type: 'Hero', props: { id: 'hero', headline: 'GENERIC-HEADLINE', subhead: 'generic sub', buttons: [], formFields: [], showForm: 'no' } },
    { type: 'ContactDetails', props: { id: 'cd', title: 'Contact us', name: '', protect: 'no', items: [{ kind: 'phone', label: 'Phone', text: 'SENDER-PHONE-0000', to: 'tel:+10000000000' }] } },
  ],
});
const NOW = Date.parse('2026-12-01T12:00:00.000Z'); const T = '2026-12-01T10:00:00.000Z';
const rec = () => ({ contactId: '1', identity: 'acme-plumbing.example', status: 'complete', approved: { businessName: 'Acme Plumbing' }, overrides: {}, rejectedAssets: [], snapshot: { ref: 'acme-plumbing.example', at: T } });
const prospect = { id: '1', firstName: 'Ann', company: 'Acme Plumbing', website: 'https://acme-plumbing.example' };
const src = (u) => ({ sourceUrl: `https://acme-plumbing.example/${u}`, readAt: T });

// What the server does for one personal link: the stored variant is re-sanitized, applied to a copy of the page, then rendered.
const serve = (stored) => {
  const v = sanitizeVariant(stored);
  const puck = Object.keys(v).length ? (sanitizePuck(applyVariantToPuck(data(), v, { now: NOW }).data) || data()) : data();
  const d = filterHiddenSections(puck, { tokens: {}, personalLink: true, now: NOW });
  return renderToString(<PageContext.Provider value={{ page: { id: 'p1', video_url: 'https://cdn.test/page.mp4', title: 't' }, tokens: {}, personalLink: true, now: NOW, handlers: {}, preview: false }}><Render config={puckConfig} data={d} /></PageContext.Provider>);
};
const variantFor = (r) => buildProspectVariant(prospect, approvedProfileFor(prospect, r, null, { now: NOW }), { now: NOW }).variant;
const ok = (x) => { expect(x.ok, x.reason).toBe(true); return x.research; };

describe('the approved price on a hero whose label already has text (the default template)', () => {
  const withLabel = () => { const d = data(); d.content[0].props.chip = 'Hi there!'; d.content[0].props.bullets = [{ text: 'Takes two minutes' }]; return d; };
  const page = (v) => { const puck = sanitizePuck(applyVariantToPuck(withLabel(), v, { now: NOW }).data) || withLabel(); return renderToString(<PageContext.Provider value={{ page: { id: 'p1', video_url: 'https://cdn.test/page.mp4', title: 't' }, tokens: {}, personalLink: true, now: NOW, handlers: {}, preview: false }}><Render config={puckConfig} data={puck} /></PageContext.Provider>); };
  it('renders as escaped text next to the sender\'s own label and bullet, and not when expired', () => {
    const html = page({ price: '$1,200.00', priceMethod: 'researched', priceReadAt: new Date(NOW - 3600000).toISOString() });
    expect(html).toContain('Price: $1,200.00'); expect(html).toContain('Hi there!'); expect(html).toContain('Takes two minutes');
    expect(page({ price: '$1,200.00', priceMethod: 'researched', priceReadAt: new Date(NOW - 2 * 86400000).toISOString() })).not.toContain('1,200');
    expect(page({})).not.toContain('Price:');
    const x = page({ price: '<script>alert(1)</script>$7', priceMethod: 'typed' });
    expect(x).not.toContain('<script>'); expect(x).toContain('$7');
  });
});

describe('a personalised page shows approved variables only', () => {
  let a = { 1: rec() };
  a = ok(approveVar(a, '1', 'price', { value: '$1,200.00', ...src('p') }));
  a = ok(approveVar(a, '1', 'phone', { value: '+1 813 555 0100', ...src('contact') }));
  a = ok(approveVar(a, '1', 'email', { value: 'info@acme-plumbing.example', typed: true }));
  a = ok(approveVar(a, '1', 'brandColor', { value: '#0a5d3a', ...src('brand') }));
  a = ok(approveVar(a, '1', 'headline', { value: 'Plumbing done right', ...src('') }));
  // approved only partly: the address was rejected, the call-to-action text never looked at
  a = ok(rejectVar(a, '1', 'address', { value: '12 Main St, Tampa FL', ...src('contact') }));
  const htmlA = serve(variantFor(a['1']));
  const htmlNone = serve(variantFor(rec()));
  const htmlBare = serve({});

  it('the approved price, contact facts, headline and colour are on the page, with tel: and mailto: links made from the validated values', () => {
    expect(htmlA).toContain('$1,200.00'); expect(htmlA).toContain('Plumbing done right');
    expect(htmlA).toContain('+1 813 555 0100'); expect(htmlA).toContain('href="tel:+18135550100"');
    expect(htmlA).toContain('info@acme-plumbing.example'); expect(htmlA).toContain('href="mailto:info@acme-plumbing.example"');
    expect(htmlA).toContain('#0a5d3a');
    expect(htmlA).not.toContain('SENDER-PHONE-0000');
  });
  it('the rejected address and the never-approved call-to-action text and links are absent', () => {
    expect(htmlA).not.toContain('12 Main St'); expect(htmlA).not.toMatch(/Main St|Tampa/);
    expect(htmlA).not.toMatch(/\[add:/); // a published page never shows a gap marker
  });
  it('a prospect with nothing approved gets the generic page: none of the values appear', () => {
    for (const html of [htmlNone, htmlBare]) {
      for (const m of ['$1,200', '555 0100', 'info@acme', 'Plumbing done right', '#0a5d3a']) expect(html).not.toContain(m);
      expect(html).toContain('SENDER-PHONE-0000');
    }
  });
  it('writes the pages for the browser check when E2E_OUT is set', () => {
    if (!process.env.E2E_OUT) return;
    fs.mkdirSync(process.env.E2E_OUT, { recursive: true });
    for (const [name, html] of Object.entries({ approved: htmlA, none: htmlNone })) fs.writeFileSync(path.join(process.env.E2E_OUT, `${name}.html`), html);
    expect(fs.existsSync(path.join(process.env.E2E_OUT, 'approved.html'))).toBe(true);
  });
});
