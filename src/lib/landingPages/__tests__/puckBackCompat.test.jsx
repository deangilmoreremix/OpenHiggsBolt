// @vitest-environment jsdom
// Backward compatibility of the Video Pages Puck editor: every shipped design and a few older page shapes still go through
// the current save/load path (sanitizeConfig / sanitizePuck), Puck's own resolve step and Render (the component the published
// page /p/[slug] uses) without error, and keep their component ids and types. No versioned migration is needed: nothing about
// the stored shape changed (new sections are additive component types; unknown props were always carried through as data).
import { describe, it, expect, vi } from 'vitest';

vi.hoisted(() => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  globalThis.matchMedia = globalThis.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
});
import { renderToString } from 'react-dom/server';
import { Render, resolveAllData, migrate } from '@puckeditor/core';
import { puckConfig } from '../puck/config.jsx';
import { PageContext } from '../puck/context.js';
import { TEMPLATES, defaultConfig, sanitizeConfig, sanitizePuck } from '../templates.js';
import { componentsOf } from '../enhance/profilePatch.js';

const page = { id: 'abc12345', title: 'Intro', video_url: 'https://x.supabase.co/storage/v1/object/public/uploads/u/clip.mp4', poster_url: null };
const html = (data) => renderToString(<PageContext.Provider value={{ page, tokens: {}, handlers: {}, preview: false }}><Render config={puckConfig} data={data} /></PageContext.Provider>);
const idsOf = (data) => componentsOf(data).map((c) => `${c.type}#${c.props?.id}`);

describe('every shipped design survives the current pipeline', () => {
  it('there are designs to test, and their ids are unique', () => {
    expect(TEMPLATES.length).toBeGreaterThan(70);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
  });
  TEMPLATES.forEach((t) => {
    it(`${t.id}: sanitize keeps ids and types, resolve and Render work`, async () => {
      const cfg = defaultConfig(t.id);
      expect(cfg.template).toBe(t.id);
      expect(idsOf(cfg.puck)).toEqual(idsOf(t.puckData));
      // a saved page is sanitized again on every load and publish: that is a no-op for a design
      expect(sanitizeConfig(cfg).puck).toEqual(cfg.puck);
      expect(sanitizePuck(cfg.puck)).toEqual(cfg.puck);
      componentsOf(cfg.puck).forEach((c) => expect(puckConfig.components[c.type], `${t.id}: ${c.type} is registered`).toBeTruthy());
      const resolved = await resolveAllData(cfg.puck, puckConfig);
      expect(idsOf(resolved)).toEqual(idsOf(t.puckData));
      expect(() => html(cfg.puck)).not.toThrow();
    });
  });
});

describe('older and minimal page shapes', () => {
  const hero = (props = {}) => ({ type: 'Hero', props: { id: 'h1', headline: 'Hello', ...props } });
  const shapes = {
    'a Hero with only a headline (no arrays, no root, no zones)': { content: [hero()] },
    'no root.props': { content: [hero(), { type: 'Footer', props: { id: 'f1', text: 'Bye' } }], root: {} },
    'root with a legacy title instead of props': { content: [hero()], root: { title: 'Old page' } },
    'null arrays inside components': { content: [hero({ bullets: null, buttons: null, formFields: null }), { type: 'NavBar', props: { id: 'n1', brand: 'B', links: null } }], root: { props: {} } },
    'a Grid with an empty slot and a card list': { content: [{ type: 'Grid', props: { id: 'g1', columns: 2, items: [{ type: 'FaqCard', props: { id: 'q1', title: 'FAQ', items: [{ q: 'Q?', a: 'A.' }] } }] } }], root: { props: { accent: '#112233' } } },
    'a root accent that is not a colour': { content: [hero()], root: { props: { accent: 'url(javascript:1)', background: 'red;x:y' } } },
    'extra unknown props on known components': { content: [hero({ somethingOld: { a: 1 }, legacyColor: '#fff' })], root: { props: {} } },
  };
  Object.entries(shapes).forEach(([name, puck]) => {
    it(name, async () => {
      const ids = idsOf(puck);
      const cfg = sanitizeConfig({ template: TEMPLATES[0].id, puck });
      expect(idsOf(cfg.puck)).toEqual(ids);
      expect(sanitizeConfig(cfg)).toEqual(cfg);   // idempotent
      const resolved = await resolveAllData(cfg.puck, puckConfig);
      expect(idsOf(resolved)).toEqual(ids);
      const out = html(cfg.puck);
      expect(out).toContain('pk-page');
      expect(out).not.toMatch(/javascript:|url\(javascript/i);
    });
  });
  it('a page saved before Puck editing (no puck key) and an unknown template id still sanitize without throwing', () => {
    const old = { template: 'sales', headline: 'Watch this', cta: { label: 'Call', url: 'javascript:alert(1)' }, form: { enabled: true, fields: [{ key: 'name', label: 'Name' }] } };
    const cfg = sanitizeConfig(old);
    expect(cfg.cta.url).toBe('');
    expect(TEMPLATES.map((t) => t.id)).toContain(cfg.template);   // falls back to a shipped design
    expect(() => sanitizeConfig(null)).not.toThrow();
    expect(() => sanitizeConfig('nonsense')).not.toThrow();
  });
  it('a component type that no longer exists does not break the page or lose the others', () => {
    const puck = { content: [hero(), { type: 'RetiredSection', props: { id: 'r1' } }, { type: 'Footer', props: { id: 'f1', text: 'Bye' } }], root: { props: {} } };
    const cfg = sanitizeConfig({ template: TEMPLATES[0].id, puck });
    expect(idsOf(cfg.puck)).toEqual(['Hero#h1', 'RetiredSection#r1', 'Footer#f1']);
    expect(() => html(cfg.puck)).not.toThrow();
    expect(html(cfg.puck)).toContain('Bye');
  });
  it("Puck's own migrate() accepts the old root shape and keeps every component id", () => {
    const m = migrate({ content: [hero()], root: { title: 'Old page' } }, puckConfig);
    expect(m.content.map((c) => c.props.id)).toEqual(['h1']);
  });
  it('the new sections are additive: a design without them is untouched, one with them keeps their ids', () => {
    const puck = { content: [{ type: 'ProfileCards', props: { id: 'pc-services', role: 'services', title: 'Services', items: [{ title: 'A', url: 'javascript:1', image: 'http://x/y.png', onclick: 'x()' }] } }, { type: 'ImageGallery', props: { id: 'ig-gallery', images: [{ src: 'https://x.test/a.jpg', alt: 'A' }, { src: 'javascript:1' }] } }], root: { props: {} } };
    const cfg = sanitizeConfig({ template: TEMPLATES[0].id, puck });
    expect(idsOf(cfg.puck)).toEqual(['ProfileCards#pc-services', 'ImageGallery#ig-gallery']);
    expect(cfg.puck.content[0].props.items).toEqual([{ image: '', imageAlt: '', title: 'A', text: '', meta: '', url: '', linkLabel: '' }]);
    expect(cfg.puck.content[1].props.images).toEqual([{ src: 'https://x.test/a.jpg', alt: 'A', caption: '' }]);
    expect(sanitizeConfig(cfg)).toEqual(cfg);
    expect(html(cfg.puck)).toContain('pk-pcards');
  });
});
