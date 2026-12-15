#!/usr/bin/env node
// LOCAL MEASUREMENT of what re-encoding saves on sample pictures (sharp/libvips in this sandbox; not the app's in-browser prep, not a CDN).
// Inputs: the generated gallery pictures from browser-bench.cjs (1600x1067 JPEG q92, noisy so they are a harsh case) plus real files that ship in the repo.
//   node scripts/perf/image-savings.cjs      writes docs/video-pages/browser-results/perf-image-savings.json
// For the app's own photo preparation (crop, resize, compress, transparency kept) run `node scripts/check-image-prep.mjs --write`; its numbers are quoted in the benchmark document.
const fs = require('fs'); const path = require('path'); const os = require('os');
const ROOT = path.resolve(__dirname, '../..'); const OUT = path.join(ROOT, 'docs/video-pages/browser-results/perf-image-savings.json');
let sharp = null; for (const p of ['sharp', ...fs.readdirSync(path.join(ROOT, 'node_modules/.pnpm')).filter((d) => /^sharp@/.test(d)).map((d) => path.join(ROOT, 'node_modules/.pnpm', d, 'node_modules/sharp'))]) { try { sharp = require(p); break; } catch { /* next */ } }
if (!sharp) { console.error('sharp not resolvable'); process.exit(1); }
const gen = path.join(os.tmpdir(), 'vp-perf-assets');
const samples = [];
if (fs.existsSync(gen)) fs.readdirSync(gen).filter((f) => /^g\d+\.jpg$/.test(f)).slice(0, 4).forEach((f) => samples.push({ label: `generated gallery ${f} (1600x1067 q92, noisy)`, file: path.join(gen, f) }));
const real = ['test-assets/sample-person.png', 'public/banner.png', 'public/landing-art'];
real.forEach((r) => { const f = path.join(ROOT, r); if (!fs.existsSync(f)) return; if (fs.statSync(f).isDirectory()) fs.readdirSync(f).filter((x) => /\.(png|jpe?g|webp)$/i.test(x)).slice(0, 4).forEach((x) => samples.push({ label: `repo ${r}/${x}`, file: path.join(f, x) })); else samples.push({ label: `repo ${r}`, file: f }); });
(async () => {
  const rows = [];
  for (const s of samples) {
    const input = fs.readFileSync(s.file); let meta; try { meta = await sharp(input).metadata(); } catch (e) { console.log('skipped (not a readable image):', s.label); rows.skipped = (rows.skipped || []).concat(s.label); continue; } const row = { label: s.label, width: meta.width, height: meta.height, format: meta.format, originalBytes: input.length, variants: {} };
    const enc = async (name, fn) => { const t = process.hrtime.bigint(); const b = await fn(); row.variants[name] = { bytes: b.length, savedPct: +(100 * (1 - b.length / input.length)).toFixed(1), encodeMs: Number((process.hrtime.bigint() - t) / 1000000n) }; };
    const fit = (w) => sharp(input).resize({ width: Math.min(w, meta.width), withoutEnlargement: true });
    await enc('webp-q80-same-size', () => sharp(input).webp({ quality: 80 }).toBuffer());
    await enc('avif-q50-same-size', () => sharp(input).avif({ quality: 50, effort: 4 }).toBuffer());
    await enc('jpeg-mozjpeg-q80-same-size', () => sharp(input).jpeg({ quality: 80, mozjpeg: true }).toBuffer());
    await enc('webp-q80-max-1200w', () => fit(1200).webp({ quality: 80 }).toBuffer());
    await enc('webp-q80-max-800w (phone gallery tile)', () => fit(800).webp({ quality: 80 }).toBuffer());
    rows.push(row); console.log(s.label, row.originalBytes, JSON.stringify(Object.fromEntries(Object.entries(row.variants).map(([k, v]) => [k, v.bytes]))));
  }
  const best = rows.map((r) => ({ label: r.label, original: r.originalBytes, webp1200: r.variants['webp-q80-max-1200w'].bytes }));
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const out = { skipped: rows.skipped || [], label: 'LOCAL MEASUREMENT (sharp in the sandbox; not production, not a CDN)', sharp: sharp.versions, when: new Date().toISOString(), rows, totals: { originalBytes: sum(best.map((b) => b.original)), webp1200Bytes: sum(best.map((b) => b.webp1200)), savedPct: +(100 * (1 - sum(best.map((b) => b.webp1200)) / sum(best.map((b) => b.original)))).toFixed(1) } };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 2)); console.log('totals', JSON.stringify(out.totals)); console.log('wrote', OUT);
})();
