// @vitest-environment jsdom
// Guard for the whole Video Pages design library: every design is valid, ids are unique, only registered components are used,
// tokens have fallbacks, and nothing is hard-coded outside what the public page's CSP (middleware.js, lib/pageCsp.js) allows.
import { describe, it, expect, vi } from 'vitest';

vi.hoisted(() => {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  globalThis.matchMedia = globalThis.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
});
import fs from 'node:fs';
import path from 'node:path';
import { renderToString } from 'react-dom/server';
import { Render } from '@puckeditor/core';
import { puckConfig } from '../puck/config.jsx';
import { PageContext } from '../puck/context.js';
import { PUCK_TEMPLATES } from '../puck/designs.js';
import { TEMPLATES, PUBLIC_TOKEN_KEYS, sanitizePuck, defaultConfig, getTemplate } from '../templates.js';

const ROOT = path.resolve(__dirname, '../../../..');
const cspOf = (directive) => {
  const src = fs.readFileSync(path.join(ROOT, 'middleware.js'), 'utf8');
  const m = new RegExp(`"${directive} ([^"]*)"`).exec(src);
  return m ? m[1].replace(/'/g, '').split(/\s+/).filter(Boolean) : [];
};
const IMG_SRC = cspOf('img-src');
const MEDIA_SRC = cspOf('media-src');
/** True when the page CSP lets `url` load as `directive`. Same-origin paths are 'self'. */
const allowed = (list, url) => {
  if (url.startsWith('/') && !url.startsWith('//')) return list.includes('self');
  if (/^data:/i.test(url)) return list.includes('data:');
  if (/^blob:/i.test(url)) return list.includes('blob:');
  if (/^https:\/\//i.test(url)) return list.includes('https:') || list.some((s) => { try { return new URL(s).host === new URL(url).host; } catch { return false; } });
  return false;
};
// Props that load a picture or a clip. Every other string is text or a link the visitor chooses to follow.
const MEDIA_KEY = /^(src|photo|logo|poster|image|img|avatar|cover|background|backgroundImage|bgImage|icon|thumb|thumbnail|video|videoUrl|posterUrl)$/i;
const walk = (node, fn, key = '') => {
  if (Array.isArray(node)) node.forEach((v) => walk(v, fn, key));
  else if (node && typeof node === 'object') Object.entries(node).forEach(([k, v]) => walk(v, fn, k));
  else if (typeof node === 'string') fn(node, key);
};
const blocks = (node, out = []) => {
  if (Array.isArray(node)) node.forEach((v) => blocks(v, out));
  else if (node && typeof node === 'object') {
    if (typeof node.type === 'string' && node.props && typeof node.props === 'object') out.push(node);
    Object.values(node).forEach((v) => blocks(v, out));
  }
  return out;
};
const page = { id: 'abc12345', title: 'Intro', video_url: '', poster_url: null };
const render = (data, tokens = {}) => renderToString(<PageContext.Provider value={{ page, tokens, handlers: {}, preview: false }}><Render config={puckConfig} data={data} /></PageContext.Provider>);

describe('design library', () => {
  it('lists every design once, with unique ids', () => {
    const ids = PUCK_TEMPLATES.map((t) => t.id);
    expect(ids.length).toBeGreaterThanOrEqual(77);
    expect(new Set(ids).size).toBe(ids.length);
    expect(TEMPLATES.length).toBe(PUCK_TEMPLATES.length);
    ids.forEach((id) => expect(id).toMatch(/^puck-[a-z0-9-]+$/));
  });
  it('the picker categories cover every design', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/apps/video-pages/LandingPagePickerModal.tsx'), 'utf8');
    const regs = [...src.matchAll(/match: \(id\) => (\/.+\/)\.test\(id\)/g)].map((m) => new RegExp(m[1].slice(1, m[1].lastIndexOf('/'))));
    expect(regs.length).toBeGreaterThan(3);
    const orphans = PUCK_TEMPLATES.map((t) => t.id).filter((id) => !regs.some((r) => r.test(id)));
    expect(orphans).toEqual([]);
  });

  PUCK_TEMPLATES.forEach((t) => {
    describe(t.id, () => {
      it('has the template fields and a valid theme', () => {
        expect(typeof t.name).toBe('string'); expect(t.name.length).toBeGreaterThan(2);
        expect(typeof t.description).toBe('string'); expect(t.description.length).toBeGreaterThan(5);
        expect(t.puck).toBe(true);
        ['bg', 'text', 'accent'].forEach((k) => expect(String(t.theme?.[k])).toMatch(/^#[0-9a-f]{6}$/i));
        expect(Array.isArray(t.puckData?.content) && t.puckData.content.length).toBeGreaterThan(0);
      });
      it('validates: survives sanitizing with every block, and its config round-trips', () => {
        const clean = sanitizePuck(t.puckData);
        expect(clean).not.toBeNull();
        expect(clean.content.length).toBe(t.puckData.content.length);
        const cfg = defaultConfig(t.id, { title: 'x' });
        expect(cfg.template).toBe(t.id);
        expect(getTemplate(t.id).id).toBe(t.id);
        expect(cfg.puck.content.length).toBe(t.puckData.content.length);
      });
      it('uses only registered components, each with a unique id', () => {
        const all = blocks(t.puckData.content);
        const unknown = [...new Set(all.map((b) => b.type).filter((ty) => !puckConfig.components[ty]))];
        expect(unknown).toEqual([]);
        const ids = all.map((b) => b.props.id).filter(Boolean);
        expect(new Set(ids).size).toBe(ids.length);
        all.forEach((b) => expect(typeof b.props.id, `${b.type} needs props.id`).toBe('string'));
      });
      it('renders without throwing, with and without a contact, and leaves no raw token', () => {
        const contact = { firstname: 'Maya', lastname: 'Lopez', company: 'Brightline', role: 'Owner', city: 'Denver', custom1: 'a', custom2: 'b', custom3: 'c' };
        expect(render(t.puckData, contact)).not.toMatch(/\{\{|\[\[/);
        expect(render(t.puckData, {})).not.toMatch(/\{\{|\[\[/);
      });
      it('every {{token}} is a known token and carries a fallback', () => {
        const OWN = ['sender', 'brand', 'duration']; // filled from the page itself, not from a contact
        const bad = [];
        walk(t.puckData, (s) => { for (const m of s.matchAll(/\{\{([^}]*)\}\}/g)) { const [k, f] = m[1].split('|'); const key = k.trim(); if (!PUBLIC_TOKEN_KEYS.includes(key) && !OWN.includes(key)) bad.push(`unknown ${m[0]}`); else if (PUBLIC_TOKEN_KEYS.includes(key) && !(f || '').trim()) bad.push(`no fallback ${m[0]}`); } });
        expect(bad).toEqual([]);
      });
      it('hard-codes no address the page CSP would block, and no insecure or script URL', () => {
        const bad = [];
        walk(t.puckData, (s, key) => {
          if (/^\s*(javascript|vbscript):/i.test(s) || /^http:\/\//i.test(s.trim())) bad.push(`${key}: ${s.slice(0, 60)}`);
          const v = s.trim();
          if (MEDIA_KEY.test(key) && v && /^(https?:|\/|data:|blob:)/i.test(v) && !/\{\{/.test(v)) {
            const list = /video|poster/i.test(key) && !/poster/i.test(key) ? MEDIA_SRC : IMG_SRC;
            if (!allowed(list, v)) bad.push(`${key}: ${v.slice(0, 60)}`);
          }
        });
        expect(bad).toEqual([]);
      });
      it('every local picture it points at exists in public/', () => {
        const missing = [];
        walk(t.puckData, (s) => { const v = s.trim(); if (/^\/landing-art\/[^\s"']+\.(webp|png|jpe?g|svg|gif)$/i.test(v) && !fs.existsSync(path.join(ROOT, 'public', v))) missing.push(v); });
        expect(missing).toEqual([]);
      });
    });
  });
});
