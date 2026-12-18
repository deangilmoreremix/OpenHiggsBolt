#!/usr/bin/env node
// Draws one headline through the app's own brand-font code in a real Chromium and compares the pixels.
// It proves three things the unit tests cannot: the weight and italic of a brand font really change what is drawn; a weight or an italic
// the font does not ship is NOT faked by the browser (the snapped value is drawn instead); and nothing is fetched from the network.
//
//   node scripts/check-font-render.mjs            exit 1 if any check fails
//
// Needs `esbuild` and `playwright` (both are already dependencies). A module that cannot be resolved is stubbed, which is only ever
// the case in a stripped-down checkout; the font code itself is never stubbed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pz = path.join(root, 'src/shared/personalization');
const esbuild = require('esbuild');
const { chromium } = require('playwright');

const FONTS = ['Inter', 'Poppins', 'Oswald', 'Anton']; // variable+italic, static+italic, variable roman-only, one weight only
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'font-render-'));

fs.writeFileSync(path.join(work, 'entry.ts'), `
import { loadBrandFont, brandFontId, brandFontStack } from '${pz}/templates/brandFont'
import { snapTypography } from '${pz}/templates/fontFaces'
const TEXT = 'Brand Headline Wgq 0123'
async function draw(name: string, weight: number, style: 'normal' | 'italic') {
  const id = brandFontId(name)
  await loadBrandFont(id, { weights: [400, 700], italic: true })
  const c = document.createElement('canvas'); c.width = 1100; c.height = 110
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
  ctx.fillStyle = '#000'; ctx.textBaseline = 'middle'
  ctx.font = (style === 'italic' ? 'italic ' : '') + weight + ' 64px ' + brandFontStack(id, 'sans-serif')
  ctx.fillText(TEXT, 20, 55)
  const px = ctx.getImageData(0, 0, c.width, c.height).data
  let h = 2166136261
  for (let i = 0; i < px.length; i += 4) { h ^= px[i]; h = Math.imul(h, 16777619) }
  // The primary family alone: the stack's fallback face is deliberately not loaded in italic.
  const loaded = document.fonts.check((style === 'italic' ? 'italic ' : '') + weight + ' 64px "Capite ' + name + '"', TEXT)
  return { hash: (h >>> 0).toString(16), width: Math.round(ctx.measureText(TEXT).width), loaded }
}
;(window as any).run = async (names: string[]) => {
  const out: any[] = []
  for (const name of names) {
    const snap = snapTypography(name, 700, 'italic')!
    out.push({ name, snap, w400: await draw(name, 400, 'normal'), w700: await draw(name, 700, 'normal'), w700i: await draw(name, 700, 'italic'), snapped: await draw(name, snap.weight, snap.style) })
  }
  return out
}
`);
fs.writeFileSync(path.join(work, 'index.html'), '<!doctype html><html><body><script src="bundle.js"></script></body></html>');

await esbuild.build({
  entryPoints: [path.join(work, 'entry.ts')], bundle: true, outfile: path.join(work, 'bundle.js'), loader: { '.ts': 'ts', '.tsx': 'tsx' }, jsx: 'automatic',
  nodePaths: (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean),
  define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error',
  plugins: [{
    name: 'stub-unresolvable', setup(b) {
      b.onResolve({ filter: /^[^./]/ }, (a) => {
        if (a.path.startsWith('/') || a.path.startsWith('node:')) return;
        try { require.resolve(a.path, { paths: [a.resolveDir, root] }); return; } catch { return { path: a.path, namespace: 'stub' }; }
      });
      b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'const p = new Proxy(function(){}, { get: (t,k)=> k==="__esModule"?false:p, apply: ()=>p }); module.exports = p;', loader: 'js' }));
    },
  }],
});

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 400 } });
const problems = [];
const network = [];
page.on('pageerror', (e) => problems.push(`page error: ${String(e).slice(0, 200)}`));
page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) network.push(r.url()); });
await page.goto('file://' + path.join(work, 'index.html'));
await page.waitForFunction(() => typeof window.run === 'function');
const rows = await page.evaluate((names) => window.run(names), FONTS);
await browser.close();
fs.rmSync(work, { recursive: true, force: true });

const ok = (cond, msg) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`); if (!cond) problems.push(msg); };
for (const r of rows) {
  const same = (a, b) => r[a].hash === r[b].hash;
  ok(r.w400.loaded && r.w700.loaded && r.snapped.loaded, `${r.name}: the face it draws is loaded`);
  ok(!same('w400', 'w700'), `${r.name}: weight 700 draws differently from 400`);
  if (r.name === 'Inter' || r.name === 'Poppins') {
    ok(r.snap.weight === 700 && r.snap.style === 'italic', `${r.name}: a site's bold italic is kept (ships italic)`);
    ok(!same('w700', 'w700i') && same('snapped', 'w700i'), `${r.name}: the real italic face is drawn, and differs from upright`);
  }
  if (r.name === 'Oswald') {
    ok(r.snap.style === 'normal' && r.snap.styleAdjusted, 'Oswald: has no italic, so the site\'s italic is drawn upright');
    ok(same('snapped', 'w700') && !same('snapped', 'w700i'), 'Oswald: the browser\'s fake slant is not used');
  }
  if (r.name === 'Anton') {
    ok(r.snap.weight === 400 && r.snap.weightAdjusted, 'Anton: has one weight, so 700 is drawn at 400');
    ok(same('snapped', 'w400') && !same('snapped', 'w700'), 'Anton: the browser\'s fake bold is not used');
  }
}
ok(network.length === 0, `no network requests while drawing${network.length ? ': ' + network.slice(0, 3).join(', ') : ''}`);
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nAll font render checks passed.');
process.exit(problems.length ? 1 : 0);
