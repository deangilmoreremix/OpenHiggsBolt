// Usage: PORT=5181 CHROMIUM_PATH=/opt/pw-browsers/chromium node stage.mjs <outDir> [y]
// Measures the 3-line weight-900 italic paragraph-spacing 0.8 headline in: the OverlayEditor stage, the Player (Step 4), and the decoded export frame.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
const [outDir, yArg = '0.88'] = process.argv.slice(2)
fs.mkdirSync(outDir, { recursive: true })
const PORT = process.env.PORT ?? 5181
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 2100, height: 1400 }, deviceScaleFactor: 1 })
page.on('pageerror', (e) => console.log('pageerror', e.message))
await page.route('**/*', (r) => (/^(127\.0\.0\.1|localhost)$/.test(new URL(r.request().url()).hostname) || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort()))
await page.goto(`http://localhost:${PORT}/hbv/stage.html`, { waitUntil: 'load', timeout: 180000 })
await page.waitForFunction(() => window.__ready === true, null, { timeout: 180000 })
const TEXT = 'Fast, friendly repairs\nCall us today\nBook this week'
const results = {}
for (const aspect of ['16:9', '9:16', '1:1']) {
  await page.evaluate((o) => window.__stageMount(o), { aspect, y: Number(yArg), text: TEXT, weight: 900, italic: true, para: 0.8 })
  await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(800)
  const m = await page.evaluate(() => {
    const read = (root, compW) => {
      const r0 = root.getBoundingClientRect(); const rr = { left: r0.left + root.clientLeft, top: r0.top + root.clientTop, width: root.clientWidth }; const k = compW / rr.width // content box (the stage has a 1px border; the editor's factor is clientWidth / comp width)
      const out = []; const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const t = n.textContent.trim(); if (!/^(Fast,|Call|Book)/.test(t)) continue
        const range = document.createRange(); range.selectNodeContents(n); const rs = [...range.getClientRects()].filter((r) => r.width > 0)
        const cs = getComputedStyle(n.parentElement)
        out.push({ text: t.slice(0, 14), fsCss: parseFloat(cs.fontSize), fw: cs.fontWeight, st: cs.fontStyle, top: (Math.min(...rs.map((r) => r.top)) - rr.top) * k, bottom: (Math.max(...rs.map((r) => r.bottom)) - rr.top) * k, left: (Math.min(...rs.map((r) => r.left)) - rr.left) * k, right: (Math.max(...rs.map((r) => r.right)) - rr.left) * k })
      }
      return { widthPx: rr.width, k, rows: out }
    }
    const props = window.__props; const compW = props.settings.width
    const stage = document.querySelector('#ed [aria-label="Video overlay stage"]')
    const player = [...document.querySelectorAll('#pl div')].find((d) => d.style.aspectRatio)
    return { compW, compH: props.settings.height, stage: read(stage, compW), step4: read(player, compW) }
  })
  // stage text is drawn at stage px (not scaled): comp-px font = css font * k; the Player scales by transform so its css font is already comp px.
  const sf = m.stage.k
  const stageFs = m.stage.rows.map((r) => +(r.fsCss * sf).toFixed(2))
  const step4Fs = m.step4.rows.map((r) => r.fsCss)
  const pitch = (rows) => rows.slice(1).map((r, i) => +(r.top - rows[i].top).toFixed(2))
  // export
  const ex = await page.evaluate(() => window.__stageExport())
  if (!ex.ok) { console.log(aspect, 'EXPORT FAILED', ex.error, ex.reason); continue }
  const tag = aspect.replace(':', 'x'); const f = `${outDir}/${tag}.${ex.ext}`
  fs.writeFileSync(f, Buffer.from(ex.b64, 'base64'))
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', f, '-vf', 'select=eq(n\\,30)', '-frames:v', '1', `${outDir}/${tag}-export.png`])
  await page.screenshot({ path: `${outDir}/${tag}-both.png` })
  const py = `
import sys, numpy as np
from PIL import Image
im = np.asarray(Image.open(sys.argv[1]).convert('L')).astype(int)
mask = im > 200   # white text on #101820
fs = float(sys.argv[2])
c0 = int(np.where(mask.any(axis=0))[0][0])
mask = mask[:, c0:c0 + int(0.75 * fs)]   # first letters only (F, C, B: capitals, no descenders) so the pitch is the line pitch
rows = np.where(mask.any(axis=1))[0]
runs = []; s = rows[0]; p = rows[0]
for r in rows[1:]:
    if r - p > 2: runs.append((int(s), int(p))); s = r
    p = r
runs.append((int(s), int(p)))
print(runs)
pitch = [runs[i+1][0] - runs[i][0] for i in range(len(runs) - 1)]
bot = [runs[i+1][1] - runs[i][1] for i in range(len(runs) - 1)]
print(pitch, bot)
`
  const runs = execFileSync('python3', ['-c', py, `${outDir}/${tag}-export.png`, String(step4Fs[0])]).toString().trim()
  results[aspect] = { comp: `${m.compW}x${m.compH}`, stageFs, step4Fs, stagePitch: pitch(m.stage.rows), step4Pitch: pitch(m.step4.rows), stageRows: m.stage.rows.map((r) => [r.text, +r.top.toFixed(1), +r.bottom.toFixed(1), +r.left.toFixed(1), +r.right.toFixed(1)]), step4Rows: m.step4.rows.map((r) => [r.text, +r.top.toFixed(1), +r.bottom.toFixed(1), +r.left.toFixed(1), +r.right.toFixed(1)]), exportInkRuns: runs.split("\n"), stageFw: m.stage.rows[0]?.fw, stageSt: m.stage.rows[0]?.st }
  console.log(aspect, JSON.stringify(results[aspect]))
}
fs.writeFileSync(`${outDir}/stage-results-y${yArg}.json`, JSON.stringify(results, null, 1))
await browser.close()
