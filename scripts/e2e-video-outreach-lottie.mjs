// A Lottie file is JSON, but lottie-web runs a property's "x" as JavaScript (After Effects expressions). The author of a video project chooses
// the file (animated sticker, custom button), so opening it must not run the author's code on this site's origin, where the session lives.
// Real browser, the studio's own preview player and sticker renderer, served by its own Vite config. Nothing outside this machine is contacted.
// Run: node scripts/e2e-video-outreach-lottie.mjs   (PW_CHROMIUM_PATH points at a Chromium build when the Playwright-pinned one is not installed)
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASE = '/video-outreach-app/'
const attack = (name) => `(function(){var w=[]['constructor']['constructor']('return this')();(w.__RAN=w.__RAN||[]).push('${name}:'+w.localStorage.getItem('visitor-session'))})();var $bm_rt=value`
/** A square that moves from left to right; `x` is put on the properties lottie-web would evaluate it on. */
const animation = (x, rgb) => {
  const still = (k) => ({ a: 0, k, x })
  const ks = { o: still(100), r: still(0), a: still([0, 0, 0]), s: still([100, 100, 100]), p: { a: 1, x, k: [{ t: 0, s: [50, 100, 0], i: { x: [0.67], y: [1] }, o: { x: [0.33], y: [0] } }, { t: 60, s: [150, 100, 0] }] } }
  return { v: '5.7.0', fr: 30, ip: 0, op: 60, w: 200, h: 200, assets: [], layers: [{ ty: 4, ind: 1, ip: 0, op: 60, st: 0, sr: 1, bm: 0, ks, shapes: [{ ty: 'gr', it: [{ ty: 'rc', s: still([80, 80]), p: still([0, 0]), r: still(0) }, { ty: 'fl', c: { a: 0, k: [...rgb, 1] }, o: still(100), r: 1 }, { ty: 'tr', p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(100) }] }] }] }
}
const files = { 'string.json': animation(attack('string'), [1, 0, 0]), 'array.json': animation([attack('array')], [0, 1, 0]), 'button.json': animation(attack('button'), [0, 0, 1]) }

let failed = 0
const check = (name, ok, got) => { if (!ok) failed += 1; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  got ${JSON.stringify(got)}`}`) }

const server = await createServer({ configFile: path.join(root, 'apps/video-outreach/vite.config.mjs'), logLevel: 'error', server: { host: '127.0.0.1', port: Number(process.env.PORT || 3597), strictPort: true, hmr: false } })
await server.listen()
const origin = `http://127.0.0.1:${server.config.server.port}`
const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {})
try {
  const ctx = await browser.newContext()
  await ctx.route((u) => u.origin !== origin, (r) => {
    const u = new URL(r.request().url())
    const f = u.hostname === 'lottie.test' && files[u.pathname.slice(1)]
    return f ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(f) }) : r.abort()
  })
  await ctx.route(`${origin}${BASE}lottie-test.html`, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>t</title><div id="player" style="width:640px;height:360px"></div>' }))
  await ctx.addInitScript(() => localStorage.setItem('visitor-session', 'visitor-session-secret'))
  const open = async () => { const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('page error:', e.message)); await p.goto(`${origin}${BASE}lottie-test.html`); return p }
  // The first import can make Vite re-optimise its dependencies and reload the page, so load everything once first.
  const warm = await open()
  await warm.evaluate(async (b) => { await import(`${b}src/lib/editor/addons/index.js`); await import(`${b}src/lib/editor/remotion/previewEngine.jsx`); await import(`${b}src/lib/editor/addons/overlayRender.js`) }, BASE).catch(() => {})
  await warm.waitForTimeout(8000)

  const player = await open()
  await player.evaluate(async (b) => {
    await import(`${b}src/lib/editor/addons/index.js`)
    const { timelineToComposition } = await import(`${b}src/lib/editor/remotion/timelineToComposition.js`)
    const { createPreviewEngine } = await import(`${b}src/lib/editor/remotion/previewEngine.jsx`)
    const sticker = (id, f) => ({ id, type: 'text', items: [{ id, type: 'overlay-sticker', start: 0, end: 2, addon: { kind: 'lottie', src: `https://lottie.test/${f}` } }] })
    const out = timelineToComposition({ timelineSeconds: 2, tracks: [sticker(2, 'string.json'), sticker(3, 'array.json'), { id: 4, type: 'text', items: [{ id: 4, type: 'click-to-call', start: 0, end: 2, animation: 'custom', lottieSrc: 'https://lottie.test/button.json', style: {} }] }] })
    createPreviewEngine(document.getElementById('player'), { model: out.model || out })
  }, BASE)
  for (const [name, fill] of [['string', 'rgb(255,0,0)'], ['array', 'rgb(0,255,0)'], ['button', 'rgb(0,0,255)']]) {
    const drawn = await player.waitForFunction((c) => [...document.querySelectorAll('svg path')].some((p) => (p.getAttribute('fill') || '').replace(/\s/g, '') === c), fill, { timeout: 30000 }).then(() => true, () => false)
    check(`preview player still draws the ${name} animation`, drawn, false)
  }
  await player.waitForTimeout(1000)
  const ran = await player.evaluate(() => [...new Set(window.__RAN || [])])
  check('preview player runs no expression', ran.length === 0, ran)

  const editor = await open()
  const got = await editor.evaluate(async (b) => {
    await import(`${b}src/lib/editor/addons/index.js`)
    const { buildOverlayElement, finishOverlayElement } = await import(`${b}src/lib/editor/addons/overlayRender.js`)
    const at = {}
    for (const f of ['string.json', 'array.json']) {
      const el = buildOverlayElement({ id: f, type: 'overlay-sticker', addon: { kind: 'lottie', src: `https://lottie.test/${f}` } }, {})
      document.body.append(el)
      await finishOverlayElement(el)
      const pos = (n) => { el._lottie.goToAndStop(n, true); return el.querySelector('svg g g')?.getAttribute('transform') || '' }
      at[f] = [pos(0), pos(30)]
    }
    return { at, ran: [...new Set(window.__RAN || [])] }
  }, BASE)
  check('sticker in the editor runs no expression', got.ran.length === 0, got.ran)
  check('sticker in the editor still moves', Object.values(got.at).every(([a, b]) => a.includes(',50,100)') && b.includes(',100,100)')), got.at)
} finally {
  await browser.close()
  await server.close()
}
process.exit(failed ? 1 : 0)
