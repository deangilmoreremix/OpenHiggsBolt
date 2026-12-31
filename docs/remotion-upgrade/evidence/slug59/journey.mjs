// usage: node journey.mjs <mode: abort|serve|stall> <waitSeconds> <tag>
import { launch, BASE, sleep, json } from './harness-lib.mjs'
import fs from 'node:fs'
const [MODE = 'abort', WAIT = '150', TAG = MODE] = process.argv.slice(2)
const FILE = '/home/user/OpenHiggsBolt/.claude/worktrees/agent-slug59/public/media/minimax-h3/videos/luxury-perfume-commercial.webm'
const buf = fs.readFileSync(FILE)
const served = []
const media = (u, req, route) => {
  if (!/supabase\.co\/storage\/v1\/object\/public\/demo-template-videos\/clips\/mmxLegacy\/luxury-perfume-commercial\.webm/.test(u.href)) return null
  return null
}
const T = { name: 'Acme Plumbing', headline: 'Fast, friendly repairs', offer: '20% off this week', cta: 'Call 555-0100' }
const BASEU = BASE
const assets = ['logo.png', 'photo1.jpg', 'photo2.jpg', 'photo3.jpg'].map((f, i) => ({ id: 'a' + i, sourceUrl: `${BASEU}/__fx/${f}`, previewUrl: `${BASEU}/__fx/${f}`, sourceType: 'WEBSITE', category: i === 0 ? 'logo' : 'service', confidence: 0.9, qualityScore: 0.9, relevanceScore: 0.9, selected: true, recommended: true, rejected: false, assignedSection: i === 0 ? 'logo' : 'brand', autoAssigned: true }))
const research = { canonicalUrl: 'https://acme-plumbing.example', finalUrl: 'https://acme-plumbing.example/', reachable: true, title: T.name, description: 'Plumbing', logoUrl: `${BASEU}/__fx/logo.png`, socialLinks: {}, jsonLd: [], openGraph: {}, twitterCard: {}, contactInfo: { phones: ['555-0100'], emails: [], addresses: [] } }
const { browser, ctx, page, log } = await launch({ api: (p, req, route) => {
  if (p === '/api/personalization/research-business') return json(route, { research })
  if (p === '/api/personalization/discover-assets') return json(route, { discoveredAssets: assets, providerUsed: 'FIXTURE', status: 'complete' })
  if (p === '/api/personalization/business-profiles') return json(route, { profiles: [], owner: null })
} })
// the demo's own source clip lives on an external host: serve it locally (mode serve), abort it (abort) or never answer (stall)
await ctx.route(/supabase\.co\/storage\/v1\/object\/public\/demo-template-videos\/clips\/mmxLegacy\/luxury-perfume-commercial\.webm/, async (route) => {
  const req = route.request(); const range = req.headers()['range']
  served.push(`${Date.now() % 1e7} ${req.method()} ${MODE} range=${range ?? '-'}`)
  if (MODE === 'abort') return route.abort()
  if (MODE === 'stall') return new Promise(() => {})
  const cors = { 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Content-Range,Content-Length,Accept-Ranges', 'accept-ranges': 'bytes', 'content-type': 'video/webm' }
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': '*' } })
  const m = range && /bytes=(\d*)-(\d*)/.exec(range)
  if (m) { const s = m[1] ? +m[1] : 0; const e = m[2] ? Math.min(+m[2], buf.length - 1) : buf.length - 1; return route.fulfill({ status: 206, headers: { ...cors, 'content-range': `bytes ${s}-${e}/${buf.length}`, 'content-length': String(e - s + 1) }, body: buf.subarray(s, e + 1) }) }
  return route.fulfill({ status: 200, headers: { ...cors, 'content-length': String(buf.length) }, body: buf })
})
const shot = (n) => page.screenshot({ path: `out/${TAG}-${n}.png` })
const cont = () => page.getByRole('button', { name: /^continue/i }).click()
const steps = []
async function step(name, fn) { try { const d = await fn(); steps.push({ name, ok: true }); console.log('OK', name, JSON.stringify(d ?? '').slice(0, 300)) } catch (e) { steps.push({ name, ok: false, e: String(e.message).slice(0, 300) }); console.log('FAIL', name, String(e.message).slice(0, 300)); await shot('FAIL').catch(() => {}); throw e } }
let result = {}
try {
  await page.addInitScript(() => { localStorage.setItem('smartvideo.bgRemoval.auto', '0') })
  await step('open', async () => { await page.goto(`${BASE}/demo/luxury-perfume-commercial`, { waitUntil: 'domcontentloaded', timeout: 240000 }); await sleep(4000); await page.getByRole('button', { name: /personalize this demo/i }).first().click(); await page.getByPlaceholder('Your business name').waitFor({ timeout: 30000 }) })
  await step('details', async () => {
    await page.getByPlaceholder('Your business name').fill(T.name); await page.getByPlaceholder('https://yourbusiness.com').fill('https://acme-plumbing.example')
    await page.getByRole('button', { name: /find business assets/i }).click()
    await page.getByText('READY FOR YOUR VIDEO', { exact: false }).waitFor({ timeout: 30000 })
    await cont(); await sleep(1500); await shot('1-video-step')
    return (await page.locator('[role=dialog]').first().innerText()).slice(0, 500)
  })
  await step('video->personalize', async () => { await cont(); await page.locator('#guided-headline').waitFor({ timeout: 20000 }); await page.locator('#guided-headline').fill(T.headline); await page.locator('#guided-offer').fill(T.offer); await page.locator('#guided-cta').fill(T.cta); await page.getByRole('button', { name: /preview my video/i }).click(); await sleep(5000); await shot('2-preview') })
  await step('approve', async () => { const b = page.getByRole('button', { name: /approve this personalization/i }); await b.scrollIntoViewIfNeeded(); await b.click(); await page.getByRole('button', { name: /approved/i }).waitFor({ timeout: 10000 }) })
  await step('render', async () => {
    const rights = page.locator('[data-testid=guided-rights-confirm] input'); if (await rights.count()) await rights.check()
    const r = page.getByRole('button', { name: /render branded video/i }); await r.scrollIntoViewIfNeeded(); const t0 = Date.now(); await r.click()
    let seen = null; const end = Date.now() + Number(WAIT) * 1000; const timeline = []
    while (Date.now() < end) {
      await sleep(2000)
      const s = await page.evaluate(() => ({ alert: [...document.querySelectorAll('[role=alert]')].map((e) => e.innerText.trim().slice(0, 300)), prog: document.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow') ?? null, finished: !!document.querySelector('[data-testid=finished-video]'), err: document.querySelector('[data-testid=render-error]')?.innerText?.slice(0, 300) ?? document.body.innerText.match(/(We couldn.t read this video|took too long to load|stopped because it made no progress)[^\n]*/)?.[0] ?? null, msg: document.body.innerText.match(/Rendering your branded video[^\n]*|Preparing your branded video[^\n]*/)?.[0] ?? null }))
      timeline.push([Math.round((Date.now() - t0) / 1000), s.prog, s.msg, s.finished, s.err ? 1 : 0])
      if (s.finished || s.err || s.alert.length) { seen = { at: Math.round((Date.now() - t0) / 1000), ...s }; break }
    }
    await shot('3-end'); result = { seen, timeline: timeline.filter((_, i) => i % 5 === 0 || i === timeline.length - 1), waitedS: Math.round((Date.now() - t0) / 1000) }
    result.bodyTail = (await page.innerText('body')).slice(-600); result.full = await page.innerText('body'); return { seen, waitedS: result.waitedS }
  })
} catch (e) { console.log('ABORT', String(e.message).slice(0, 200)) }
fs.writeFileSync(`out/${TAG}-result.json`, JSON.stringify({ MODE, steps, result, served, pageErrors: log.pageErrors, console: log.console.filter(c => !/ERR_FAILED/.test(c)).slice(0, 12), ai: log.ai, api: log.api }, null, 1))
console.log(JSON.stringify({ result, served, ai: log.ai, pageErrors: log.pageErrors.slice(0,3) }, null, 1).slice(0, 3000))
await browser.close(); process.exit(0)
