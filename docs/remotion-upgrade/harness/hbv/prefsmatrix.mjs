// Usage: PORT=5181 CHROMIUM_PATH=... node prefsmatrix.mjs <outDir> [name,...] - real exports driven by saved export PREFS, ffprobe'd separately (probefiles.py, alphacheck.py).
import { chromium } from 'playwright'
import fs from 'node:fs'
const [outDir, only] = process.argv.slice(2)
fs.mkdirSync(outDir, { recursive: true })
const c = { id: 'prefs', aspect: '16:9', brand: { businessName: 'Smith & Sons Plumbing', headline: 'Same-day repairs you can trust', offer: '20% off this week', cta: 'Book online today' } }
const cases = [
  ['auto-default', {}],
  ['mp4-h264', { format: 'mp4' }],
  ['mkv-av1', { format: 'mkv', codec: 'av1' }],
  ['webm-transparent', { format: 'webm', transparent: true }],
  ['mkv-transparent', { format: 'mkv', transparent: true }],
  ['mov-h264', { format: 'mov' }],
  ['mp4-h264-2500k-720p', { format: 'mp4', resolution: '720p', bitrateKbps: 2500 }],
  ['auto-hevc', { codec: 'h265' }],
  ['mp4-transparent', { format: 'mp4', transparent: true }],
  ['webm-h264-stored', { format: 'webm', codec: 'h264' }],
]
const want = only ? only.split(',') : cases.map((x) => x[0])
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1000, height: 1000 } })
page.on('pageerror', (e) => console.log('pageerror', e.message))
await page.route('**/*', (r) => (/^(127\.0\.0\.1|localhost)$/.test(new URL(r.request().url()).hostname) || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort()))
await page.goto(`http://localhost:${process.env.PORT ?? 5181}/hb/hb.html`, { waitUntil: 'load', timeout: 180000 })
await page.waitForFunction(() => window.__ready === true, null, { timeout: 180000 })
const cap = await page.evaluate(() => window.__capMatrix()); fs.writeFileSync(`${outDir}/capability-matrix.json`, JSON.stringify(cap, null, 2))
const support = await page.evaluate(() => window.__probeSupport()); fs.writeFileSync(`${outDir}/support-probe.json`, JSON.stringify(support, null, 2))
console.log('support', JSON.stringify(support))
console.log('renderer', JSON.stringify(Object.fromEntries(Object.entries(cap.renderer).map(([k, v]) => [k, v.video]))))
const results = {}
for (const [name, prefs] of cases.filter(([n]) => want.includes(n))) {
  const r = await page.evaluate(([cc, p]) => window.__exportPrefs(cc, p), [c, { resolution: 'source', quality: 'default', ...prefs }])
  const { b64, ...rest } = r
  results[name] = rest
  if (r.ok) fs.writeFileSync(`${outDir}/${name}.${r.ext}`, Buffer.from(b64, 'base64'))
  console.log(name, JSON.stringify({ options: rest.options, ok: rest.ok, ext: rest.ext, bytes: rest.bytes, ms: rest.ms, error: rest.error }))
}
fs.writeFileSync(`${outDir}/results.json`, JSON.stringify(results, null, 2))
await browser.close()
