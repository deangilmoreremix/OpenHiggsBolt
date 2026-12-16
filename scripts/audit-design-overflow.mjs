/**
 * Renders every registered design (on-screen, opening scene) with a normal and a very long business name in the real Remotion Player and reports text that
 * leaves the frame or is cut off with an ellipsis.  node scripts/audit-design-overflow.mjs [--limit N] [--out file.json]
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join, resolve, extname } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const root = resolve(fileURLToPath(new URL('..', import.meta.url))), dir = join(root, 'scripts/design-overflow-audit')
const require = createRequire(import.meta.url)
const args = process.argv.slice(2); const arg = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined }
const limit = arg('--limit') ? +arg('--limit') : Infinity, outFile = arg('--out')
const sh = (c, a, o = {}) => execFileSync(c, a, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28, ...o })
sh(join(root, 'node_modules/.bin/vite'), ['build', '--logLevel', 'error'], { cwd: dir })
const dist = join(dir, 'dist')
sh('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0x203040:s=640x360:r=30:d=5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', join(dist, 'src.mp4')])
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp4': 'video/mp4' }
const srv = createServer((q, r) => { let f = join(dist, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/') f = join(dist, 'index.html'); if (!existsSync(f) || statSync(f).isDirectory()) { r.statusCode = 404; return r.end() } const b = readFileSync(f); r.setHeader('content-type', types[extname(f)] || 'application/octet-stream'); r.setHeader('content-length', b.length); r.end(b) })
await new Promise((ok) => srv.listen(0, ok))
const { chromium } = require('playwright')
const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
page.on('pageerror', () => {})
await page.goto(`http://localhost:${srv.address().port}/`); await page.waitForFunction('window.ready===true', null, { timeout: 60000 })
const designs = (await page.evaluate(() => window.designs())).slice(0, limit)
const NORMAL = { businessName: 'Bright Smile Dental', headline: 'Gentle care for the whole family', offer: 'Free first check-up', cta: 'Book online today' }
const LONG = { businessName: 'Riverside Heating Cooling Plumbing and Electrical Services of Greater Tampa Bay', headline: 'Gentle, affordable dental care for every member of your whole family, every single day of the week', offer: 'Free first check-up and cleaning for every new patient this month', cta: 'Book your appointment online today' }
const results = []
for (const [i, d] of designs.entries()) {
  const row = { id: d.id, category: d.category }
  for (const [label, brand] of [['normal', NORMAL], ['long', LONG]]) {
    try { row[label] = await page.evaluate(([id, b]) => window.audit(id, 'overlay', b, 75), [d.id, brand]) } catch (e) { row[label] = { error: String(e).slice(0, 120) } }
  }
  results.push(row)
  if (i % 50 === 0) console.log(`${i + 1}/${designs.length}`)
}
await browser.close(); srv.close()
const bad = (r, k) => r[k] && !r[k].error && (r[k].outsideFrame.length || r[k].truncated.length)
const summary = { designs: results.length, notShown: results.filter((r) => r.normal && !r.normal.error && !r.normal.designShown).length, errors: results.filter((r) => r.normal?.error || r.long?.error).length,
  overflowNormal: results.filter((r) => bad(r, 'normal')).length, overflowLong: results.filter((r) => bad(r, 'long')).length }
console.log(JSON.stringify(summary))
if (outFile) writeFileSync(outFile, JSON.stringify({ summary, results }, null, 1) + '\n')
