// Usage: PORT=5524 CHROMIUM_PATH=... node run1.mjs <outDir> <set> [id,id]   preview (Player screenshot at native size) vs exported MP4 frame (ffmpeg)
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { sets } from './cases.mjs'
const [outDir, setName, ids] = process.argv.slice(2)
fs.mkdirSync(outDir, { recursive: true })
let cases = sets[setName]; if (ids) cases = cases.filter((c) => ids.split(',').includes(c.id))
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? undefined })
const page = await browser.newPage({ viewport: { width: 2700, height: 2000 }, deviceScaleFactor: 1 })
page.on('pageerror', (e) => console.log('pageerror', e.message))
const ext = new Set(); page.on('request', (r) => { const u = r.url(); if (!u.startsWith(`http://localhost:${process.env.PORT ?? 5524}`) && !/^(data|blob):/.test(u)) ext.add(u.slice(0, 100)) })
await page.goto(`http://localhost:${process.env.PORT ?? 5524}/hb/hb.html`, { waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__ready === true)
for (const k of cases) {
  const t0 = Date.now()
  await page.evaluate((c) => window.__mount(c), k)
  await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(600)
  const box = await page.evaluate(() => { const p = [...document.querySelectorAll('#root div')].find((d) => d.style.aspectRatio); const r = p.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } })
  await page.screenshot({ path: `${outDir}/${k.id}-preview.png`, clip: { x: box.x, y: box.y, width: box.w, height: box.h } })
  const r = await page.evaluate((c) => window.__exportVideo(c), k)
  if (!r.ok) { console.log(k.id, 'EXPORT FAILED', r.reason, r.error); continue }
  fs.writeFileSync(`${outDir}/_${k.id}.${r.ext}`, Buffer.from(r.b64, 'base64'))
  const fr = k.frame ?? 60
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${outDir}/_${k.id}.${r.ext}`, '-vf', `select=eq(n\\,${fr})`, '-frames:v', '1', `${outDir}/${k.id}-export.png`])
  fs.rmSync(`${outDir}/_${k.id}.${r.ext}`, { force: true })
  console.log(k.id, 'ok', `${Math.round(box.w)}x${Math.round(box.h)}`, `${r.w}x${r.h}`, `${r.ms}ms`, `${Date.now() - t0}ms total`)
}
console.log('external requests:', JSON.stringify([...ext]))
await browser.close()
