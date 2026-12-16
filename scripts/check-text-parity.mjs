/**
 * Real-browser PREVIEW vs EXPORT text-position check. Renders one composition twice with the app's own code (the live Remotion <Player>, and exportPersonalizedVideo = the
 * Remotion web renderer that produces the downloaded MP4), then measures where every line of near-white text lands in each picture and compares them.
 *   node scripts/check-text-parity.mjs [--only name] [--shots dir]     (needs ffmpeg, vite and playwright from node_modules)
 * Component-level, fixture business, solid-colour source video. It says where text lands, not whether the design is pretty.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const dir = join(root, 'scripts/text-parity-check')
const require = createRequire(import.meta.url)
const args = process.argv.slice(2); const arg = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined }
const only = arg('--only'); const shots = arg('--shots') || join(tmpdir(), `pz-parity-${Date.now()}`); mkdirSync(shots, { recursive: true })
const sh = (c, a, o = {}) => execFileSync(c, a, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 29, ...o })
sh(join(root, 'node_modules/.bin/vite'), ['build', '--logLevel', 'error'], { cwd: dir })
const dist = join(dir, 'dist')
sh('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0x203040:s=640x360:r=30:d=5', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', join(dist, 'src.mp4')])
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp4': 'video/mp4', '.png': 'image/png' }
const srv = createServer((q, r) => {
  let f = join(dist, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = join(dist, 'index.html')
  if (!existsSync(f) || statSync(f).isDirectory()) { r.statusCode = 404; return r.end() }
  const b = readFileSync(f); const rg = q.headers.range
  r.setHeader('content-type', types[extname(f)] || 'application/octet-stream'); r.setHeader('accept-ranges', 'bytes')
  if (rg) { const m = /bytes=(\d+)-(\d*)/.exec(rg); const s = +m[1], e = m[2] ? +m[2] : b.length - 1; r.statusCode = 206; r.setHeader('content-range', `bytes ${s}-${e}/${b.length}`); r.setHeader('content-length', e - s + 1); return r.end(b.subarray(s, e + 1)) }
  r.setHeader('content-length', b.length); r.end(b)
})
await new Promise((ok) => srv.listen(0, ok))

// text lines in a 1920x1080 gray picture: bands of rows holding near-white pixels, each with its left and right edge
const lines = (g, W, H) => {
  const out = []; let cur = null
  for (let y = 0; y < H; y++) {
    let lo = -1, hi = -1, n = 0
    for (let x = 0; x < W; x++) if (g[y * W + x] > 235) { if (lo < 0) lo = x; hi = x; n++ }
    if (n >= 2) { if (!cur) cur = { top: y, bottom: y, left: lo, right: hi }; else { cur.bottom = y; cur.left = Math.min(cur.left, lo); cur.right = Math.max(cur.right, hi) } }
    else if (cur) { out.push(cur); cur = null }
  }
  if (cur) out.push(cur)
  return out.filter((l) => l.bottom - l.top >= 6)
}
const DIMS = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350] }
const cases = [
  { name: 'default' },
  { name: 'long-business-name', brand: { businessName: 'Riverside Heating Cooling Plumbing and Electrical Services of Greater Tampa Bay' } },
  { name: 'long-headline', brand: { headline: 'Gentle, affordable dental care for every member of your whole family, every single day of the week' } },
  { name: 'long-url', brand: { website: 'https://www.brightsmile-family-dentistry-and-orthodontics.example.com/new-patient-special' } },
  { name: 'international', brand: { businessName: 'Café Zürich — Ñandú & Søn', headline: 'Sabores de México · Crème brûlée' } },
  { name: 'arabic-rtl', bboxOnly: true, brand: { businessName: 'عيادة الابتسامة المشرقة', headline: 'رعاية لطيفة لكل أفراد العائلة' } },
  { name: 'oswald-brand-font', settings: { brandFonts: { heading: 'brand:Oswald', body: 'brand:Oswald', headingWeight: 700 } } },
  { name: 'wide-font-cinzel', settings: { brandFonts: { heading: 'brand:Cinzel', body: 'brand:Cinzel', headingWeight: 700 } } },
  ...['9:16', '1:1', '4:5'].map((aspect) => ({ name: `aspect-${aspect.replace(':', 'x')}`, aspect, brand: { headline: 'Gentle care for the whole family, all week long' } })),
  ...['product-showcase', 'service-promotion', 'special-offer', 'branded-ending'].map((layout) => ({ name: `layout-${layout}`, layout })),
  { name: 'rotated-headline', layerPatch: { headline: { rotation: 7 } } },
  { name: 'scaled-up-name', layerPatch: { businessName: { scale: 1.6 } } },
  { name: 'moved-centre', layerPatch: { headline: { x: 0.5, y: 0.4 }, businessName: { x: 0.5, y: 0.3 } } },
  { name: 'caption-short', captions: { text: 'Gentle care for the whole family' } },
  { name: 'caption-long-wraps', captions: { text: 'Gentle, affordable dental care for every member of your whole family, every single day of the week, with no surprises' } },
  { name: 'caption-top', captions: { text: 'Book your visit online today', style: { position: 'top' } } },
  { name: 'caption-middle', captions: { text: 'Book your visit online today', style: { position: 'middle' } } },
  { name: 'caption-arabic-rtl', bboxOnly: true, captions: { text: 'رعاية لطيفة لكل أفراد العائلة طوال أيام الأسبوع', language: 'ar' } },
  { name: 'caption-portrait', aspect: '9:16', captions: { text: 'Gentle, affordable dental care for every member of your whole family' } },
  ...['animated-headline', 'lower-third', 'promo-cta', 'full-scene', 'logo-reveal'].flatMap((cat) => [0, 7, 15].map((i) => ({ name: `design-${cat}-${i}`, designCategory: cat, designIndex: i, bboxOnly: true }))),
  ...[0, 5].map((i) => ({ name: `scene-intro-${i}`, designCategory: 'full-scene', designIndex: i, designSlot: 'intro', bboxOnly: true })),
  { name: 'moved-right-edge', layerPatch: { headline: { x: 0.95, y: 0.4 } } },
]
const { chromium } = require('playwright')
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
const results = []
for (const c of cases.filter((c) => !only || c.name === only)) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1920 } })
  await page.goto(`http://localhost:${srv.address().port}/`); await page.waitForFunction('window.ready===true', null, { timeout: 60000 })
  const shown = await page.evaluate((x) => window.preview(x), c)
  const pPng = join(shots, `${c.name}-preview.png`); await page.locator('#stage').screenshot({ path: pPng })
  const ex = await page.evaluate((x) => window.exportCase(x), c); await page.close()
  if (!ex.ok) { results.push({ name: c.name, error: ex.error }); console.log('EXPORT FAILED', c.name, ex.error); continue }
  const mp4 = join(shots, `${c.name}-export.mp4`); writeFileSync(mp4, Buffer.from(ex.b64, 'base64'))
  const ePng = join(shots, `${c.name}-export.png`); sh('ffmpeg', ['-y', '-v', 'error', '-ss', String(75 / 30), '-i', mp4, '-frames:v', '1', ePng])
  const [W, H] = DIMS[c.aspect || '16:9']; const gray = (f) => sh('ffmpeg', ['-v', 'error', '-i', f, '-vf', `scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'])
  const union = (ls) => ls.length ? [{ top: Math.min(...ls.map((l) => l.top)), bottom: Math.max(...ls.map((l) => l.bottom)), left: Math.min(...ls.map((l) => l.left)), right: Math.max(...ls.map((l) => l.right)) }] : []
  // Joined scripts (Arabic) break into several bands at dots and marks, so those cases compare the whole text block instead of line by line.
  const grab = (f) => (c.bboxOnly ? union(lines(gray(f), W, H)) : lines(gray(f), W, H))
  const pl = grab(pPng), el = grab(ePng)
  const diffs = pl.map((l, i) => el[i] ? { line: i, dLeft: el[i].left - l.left, dRight: el[i].right - l.right, dTop: el[i].top - l.top, dBottom: el[i].bottom - l.bottom } : { line: i, missingInExport: true })
  const worst = Math.max(0, ...diffs.flatMap((d) => d.missingInExport ? [999] : [Math.abs(d.dLeft), Math.abs(d.dRight), Math.abs(d.dTop), Math.abs(d.dBottom)]))
  const designOk = !c.designCategory || shown.designShown // a design case only counts when the design really is on screen
  const r = { name: c.name, designId: shown.designId, previewLines: pl.length, exportLines: el.length, sameLineCount: pl.length === el.length, worstEdgeDiffPx: worst, ok: designOk && pl.length === el.length && pl.length > 0 && worst <= 6, preview: pl, export: el }
  results.push(r); console.log(r.ok ? 'ok  ' : 'FAIL', c.name.padEnd(22), `lines preview ${pl.length} / export ${el.length}`, `worst edge diff ${worst}px`, c.designCategory ? (designOk ? `design ${shown.designId}` : 'DESIGN NOT ON SCREEN') : '')
}
await browser.close(); srv.close()
writeFileSync(join(shots, 'parity.json'), JSON.stringify(results, null, 2) + '\n'); console.log('files in', shots)
process.exit(results.every((r) => r.ok) ? 0 : 1)
