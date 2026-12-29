/**
 * Smart Speech: Piper's phonemiser runtime (piper_phonemize.wasm/.data) comes from the app's own assets, not from cdn.jsdelivr.net,
 * which sometimes answers 403 with a Cloudflare challenge page and no CORS headers (a cross-origin worker fetch then fails with net::ERR_FAILED).
 * Opt-in: SMART_SPEECH_LIVE=1 SS_BASE=http://127.0.0.1:3261 PW_CHROMIUM_PATH=<chrome> npx playwright test -c playwright.speech.config.ts e2e/smart-speech-piper-runtime.spec.ts
 * Five consecutive FRESH browser contexts (empty OPFS and HTTP cache, so the runtime is really fetched each time). The voice file (about 60 MB, huggingface.co) is
 * downloaded once, kept on disk and served to the next contexts (the host rate-limits repeated downloads); the runtime files are never routed.
 * A sixth context makes the app's own copy fail once with HTTP 503: the retry must recover without a CDN request. (The last-resort CDN path and the refusal of an HTML page are unit tested in piper-asset-fetch.test.js.)
 */
import { test, expect, chromium, type BrowserContext, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { assertNoPaidRequests } from './helpers/paidRequestCheck'

const LIVE = !!process.env.SMART_SPEECH_LIVE
const OUT = process.env.SS_OUT || path.resolve('docs/evidence/smart-speech/piper-runtime')
const BASE = process.env.SS_BASE || 'http://127.0.0.1:3261'
const RUNS = Number(process.env.PIPER_RUNS || 5)
const VOICE_CACHE = process.env.PIPER_VOICE_CACHE || '/tmp/ss-piper-voice-cache'
const ADA = { id: 'c1', audience: 'business', name: 'Ada Lovelace', businessName: 'Analytical Engines', offer: 'lantern discount' }
const GRACE = { id: 'c2', audience: 'business', name: 'Grace Hopper', businessName: 'Compiler Works', offer: 'walnut discount' }
const SCRIPT = 'Hi {{first_name}}, {{business_name}} gets the {{offer}}.'

test.skip(!LIVE, 'live model run: set SMART_SPEECH_LIVE=1')
test.describe.configure({ mode: 'serial' })

async function newContext(): Promise<{ ctx: BrowserContext; close: () => Promise<void> }> {
  const px = process.env.HTTPS_PROXY
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, args: ['--no-sandbox'], proxy: px ? { server: px, bypass: '127.0.0.1,localhost' } : undefined })
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 1000 } })
  await ctx.addCookies([{ name: '__clerk_db_jwt', value: 'dev_dummy', url: BASE }, { name: '__client_uat', value: '0', url: BASE }])
  await ctx.route('**/clerk.example.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }))
  await ctx.addInitScript(([a, g]) => {
    localStorage.setItem('personalization.selectedFeatures.v1', JSON.stringify({ 'demo-roofing-1': ['spoken-variables', 'batch-queue'] }))
    const extra = { industry: '', location: '', productService: '', ctaHeadline: '', callToAction: '', phone: '', website: '', brandDescription: '', updatedAt: '2026-01-01T00:00:00Z' }
    localStorage.setItem('smartvideo_clients', JSON.stringify({ c1: { ...a, ...extra }, c2: { ...g, ...extra } }))
  }, [ADA, GRACE])
  fs.mkdirSync(VOICE_CACHE, { recursive: true })
  await ctx.route(/huggingface\.co\/diffusionstudio\/piper-voices\//, async (route) => {
    const url = route.request().url()
    const f = path.join(VOICE_CACHE, crypto.createHash('sha1').update(url).digest('hex'))
    const headers = { 'content-type': 'application/octet-stream', 'access-control-allow-origin': '*' }
    if (fs.existsSync(f + '.body')) return route.fulfill({ status: 200, headers, body: fs.readFileSync(f + '.body') })
    let last = ''
    for (let a = 0; a < 6; a++) {
      const res = await route.fetch({ timeout: 300000 }).catch((e) => { last = String(e); return null })
      if (res?.ok()) { const body = await res.body(); fs.writeFileSync(f + '.body', body); return route.fulfill({ status: 200, headers: { ...headers, 'content-type': res.headers()['content-type'] || headers['content-type'] }, body }) }
      if (res) last = `HTTP ${res.status()}`
      await new Promise((r) => setTimeout(r, 4000 * (a + 1)))
    }
    console.log('voice file not available:', url, last)
    return route.abort('failed')
  })
  return { ctx, close: async () => { await ctx.close(); await browser.close() } }
}

async function openBatch(page: Page) {
  page.setDefaultTimeout(240000)
  page.on('dialog', (d) => { void d.accept() })
  await page.goto(`${BASE}/personalization-demo`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  await page.waitForTimeout(8000)
  await page.locator('button', { hasText: 'USE' }).nth(1).click(); await page.waitForTimeout(1500)
  await page.locator('button', { hasText: 'CONTINUE' }).first().click(); await page.waitForTimeout(3000)
  await page.locator('button', { hasText: /continue/i }).first().click(); await page.waitForTimeout(3000)
  await expect(page.getByTestId('batch-panel')).toBeVisible()
  await page.getByTestId('batch-provider').selectOption('piper')
  if (await page.getByTestId('batch-language').count()) await page.getByTestId('batch-language').selectOption('en')
  await page.getByTestId('batch-voice').selectOption('en_US-ryan-medium')
  await page.getByTestId('batch-script').fill(SCRIPT)
}

async function runOnce(label: string, setup?: (ctx: BrowserContext) => Promise<void>) {
  const { ctx, close } = await newContext()
  try {
    await setup?.(ctx)
    const page = await ctx.newPage()
    const urls: string[] = []; const failed: { url: string; why: string }[] = []; const responses: { url: string; status: number }[] = []
    ctx.on('request', (r) => urls.push(r.url()))
    ctx.on('requestfailed', (r) => failed.push({ url: r.url(), why: r.failure()?.errorText || '' }))
    ctx.on('response', (r) => { if (/piper_phonemize|piper-wasm/.test(r.url())) responses.push({ url: r.url(), status: r.status() }) })
    await openBatch(page)
    if (await page.getByTestId('batch-download').count()) { await page.getByTestId('batch-download').click(); await expect(page.getByTestId('batch-download')).toHaveCount(0, { timeout: 600000 }) }
    const t0 = Date.now()
    await page.getByTestId('batch-start').click()
    await expect(page.getByTestId('batch-summary')).toContainText(/Finished/, { timeout: 900000 })
    const summary = await page.getByTestId('batch-summary').innerText()
    const jobs = await page.getByTestId('batch-job').evaluateAll((els) => els.map((e) => e.textContent || ''))
    return { label, seconds: (Date.now() - t0) / 1000, summary, jobs, urls, failed, responses, page }
  } finally { await close().catch(() => undefined) }
}

const results: unknown[] = []
test.afterAll(() => { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ base: BASE, results }, null, 2)) })

for (let i = 1; i <= RUNS; i++) {
  test(`fresh context ${i}: both recipients speak with Piper, the runtime comes from the app's own origin and nothing from jsdelivr is requested`, async () => {
    const r = await runOnce(`fresh-${i}`)
    const runtime = r.urls.filter((u) => /piper_phonemize/.test(u))
    const cdn = r.urls.filter((u) => /jsdelivr/.test(u))
    const verdict = assertNoPaidRequests(r.urls.filter((u) => !/jsdelivr/.test(u)))
    results.push({ label: r.label, seconds: r.seconds, summary: r.summary, runtimeRequests: runtime, jsdelivr: cdn, runtimeResponses: r.responses, failed: r.failed.filter((f) => /piper|jsdelivr/.test(f.url)), requestCheck: { captured: verdict.total, paid: verdict.paid, hosts: verdict.hosts } })
    expect(r.summary).toMatch(/2 of 2 done/)
    expect(runtime.length, 'runtime files requested in a fresh context').toBeGreaterThanOrEqual(2)
    for (const u of runtime) expect(new URL(u).origin).toBe(new URL(BASE).origin)
    expect(cdn, 'no jsdelivr request at all').toEqual([])
    expect(r.failed.filter((f) => /piper_phonemize|piper-wasm/.test(f.url))).toEqual([])
    expect(r.jobs.find((j) => /Analytical/.test(j)) || '').not.toMatch(/grace|compiler|walnut/i)
    expect(r.jobs.find((j) => /Compiler/.test(j)) || '').not.toMatch(/ada|analytical|lantern/i)
  })
}

test('a transient 503 on the app\'s own runtime file is retried, still without any CDN request', async () => {
  let hits = 0
  const r = await runOnce('own-503-once', async (ctx) => {
    await ctx.route(/piper_phonemize.*\.wasm/, (route) => (++hits === 1 ? route.fulfill({ status: 503, body: 'busy' }) : route.continue()))
  })
  results.push({ label: r.label, summary: r.summary, ownWasmRequests: hits, jsdelivr: r.urls.filter((u) => /jsdelivr/.test(u)) })
  expect(hits).toBeGreaterThanOrEqual(2)
  expect(r.summary).toMatch(/2 of 2 done/)
  expect(r.urls.filter((u) => /jsdelivr/.test(u))).toEqual([])
})
