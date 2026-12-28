/**
 * Smart Speech: personalized batch speech with every free engine, in a real browser. Opt-in (downloads real models):
 *   SMART_SPEECH_LIVE=1 SS_OUT=<dir> SS_PROFILE=<scratch dir> SS_BASE=http://127.0.0.1:3261 PW_CHROMIUM_PATH=<chrome> npx playwright test -c <config> e2e/smart-speech-batch-live.spec.ts
 * One persistent browser profile, so each model is downloaded once and later runs reuse it. The page needs the dummy sign-in variables the other
 * personalization checks use (the dev server only has to start). Whisper agreement is checked afterwards, outside this spec, on the saved WAVs.
 */
import { test, expect, chromium, type BrowserContext, type Page } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { assertNoPaidRequests, checkRequests } from './helpers/paidRequestCheck'

const LIVE = !!process.env.SMART_SPEECH_LIVE
const OUT = process.env.SS_OUT || path.resolve('docs/evidence/smart-speech/batch-live')
const BASE = process.env.SS_BASE || 'http://127.0.0.1:3261'
const PROFILE = process.env.SS_PROFILE || '/tmp/ss-profile'
// SS_WARM=1: the profile already holds the Supertonic model (398 MB, not downloaded again for a re-run), so even its first run must ask for nothing
const WARM = !!process.env.SS_WARM

const ADA = { id: 'c1', audience: 'business', name: 'Ada Lovelace', businessName: 'Analytical Engines', offer: 'lantern discount' }
const GRACE = { id: 'c2', audience: 'business', name: 'Grace Hopper', businessName: 'Compiler Works', offer: 'walnut discount' }
const LEAK: Record<string, RegExp> = { ada: /grace|compiler|walnut/i, grace: /ada|analytical|lantern/i }
const PAID_ROUTE = /\/api\/[^?]*(tts|voice|speech|eleven|openai|beam|minimax|synth|audio)/i

interface Run { engine: string; language: string; voice: string; script: string; expected: Record<string, string>; label: string; first?: boolean }
const EN = 'Hi {{first_name}}, {{business_name}} gets the {{offer}}.'
const FR = 'Bonjour {{first_name}}, {{business_name}} reçoit la {{offer}}.'
const evidence: Record<string, unknown> = {}
let ctx: BrowserContext
const hostsAll = new Map<string, number>()
const apiCalls: string[] = []

function probe(file: string) {
  const ff = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]).toString())
  const s = ff.streams[0]
  return { codec: s.codec_name, sampleRate: s.sample_rate, channels: s.channels, durationSec: +Number(ff.format.duration).toFixed(2) }
}
const vol = (file: string) => {
  const out = String(spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)
  return { mean: Number(/mean_volume: (-?[\d.]+) dB/.exec(out)?.[1]), max: Number(/max_volume: (-?[\d.]+) dB/.exec(out)?.[1]) }
}

async function openBatch(): Promise<{ page: Page; dialogs: string[]; posts: { task?: string; voice?: string; language?: string; text?: string }[]; reqs: string[]; allUrls: string[] }> {
  const page = await ctx.newPage(); page.setDefaultTimeout(240000)
  const dialogs: string[] = []; const reqs: string[] = []; const allUrls: string[] = []; const posts: { task?: string; voice?: string; language?: string; text?: string }[] = []
  page.on('dialog', async (d) => { dialogs.push(d.message().slice(0, 200)); if (WARM && /398 MB/.test(d.message())) await d.dismiss(); else await d.accept() }) // WARM: never start the 398 MB download again
  page.on('request', (r) => {
    const u = r.url(); if (u.startsWith('data:') || u.startsWith('blob:')) return
    allUrls.push(u)
    const url = new URL(u); hostsAll.set(url.host, (hostsAll.get(url.host) || 0) + 1)
    if (/^(127\.0\.0\.1|localhost)/.test(url.host)) { if (url.pathname.startsWith('/api/')) apiCalls.push(url.pathname) } else reqs.push(url.host + url.pathname)
  })
  await page.exposeFunction('__ssPost', (m: string) => { try { posts.push(JSON.parse(m)) } catch { /* ignore */ } })
  await page.addInitScript(() => {
    const orig = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (msg: unknown, ...rest: never[]) {
      try {
        const m = msg as { task?: string; input?: { voice?: string; language?: string; text?: string }; voice?: string; text?: string; input_?: unknown; data?: { input?: string; voice?: string; language?: string } }
        const i = m?.input && typeof m.input === 'object' ? m.input : m?.data && typeof m.data === 'object' ? { voice: m.data.voice, language: m.data.language, text: (m.data as { input?: string | string[] }).input as never } : null
        if (i && (i.voice || i.text)) (window as unknown as { __ssPost: (s: string) => void }).__ssPost(JSON.stringify({ task: m.task, voice: i.voice, language: i.language, text: Array.isArray(i.text) ? (i.text as string[]).join(' ') : i.text }))
      } catch { /* ignore */ }
      return (orig as (...a: unknown[]) => void).call(this, msg, ...rest)
    } as never
  })
  await page.goto(`${BASE}/personalization-demo`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  await page.waitForTimeout(8000)
  await page.locator('button', { hasText: 'USE' }).nth(1).click(); await page.waitForTimeout(1500)
  await page.locator('button', { hasText: 'CONTINUE' }).first().click(); await page.waitForTimeout(3000)
  await page.locator('button', { hasText: /continue/i }).first().click(); await page.waitForTimeout(3000)
  await expect(page.getByTestId('batch-panel')).toBeVisible()
  return { page, dialogs, posts, reqs, allUrls }
}

async function configure(page: Page, r: Run) {
  await page.getByTestId('batch-provider').selectOption(r.engine)
  if (await page.getByTestId('batch-language').count()) await page.getByTestId('batch-language').selectOption(r.language)
  await page.getByTestId('batch-voice').selectOption(r.voice)
  await page.getByTestId('batch-script').fill(r.script)
}

async function saveWavs(page: Page, tag: string) {
  const saves = page.getByTestId('batch-save'); const files: Record<string, string> = {}
  for (let i = 0; i < await saves.count(); i++) {
    const [dl] = await Promise.all([page.waitForEvent('download'), saves.nth(i).click()])
    const who = /Analytical/.test(dl.suggestedFilename()) ? 'ada' : 'grace'
    const f = path.join(OUT, `${tag}-${who}__${/__fr/.test(tag) ? 'fr' : 'en'}.wav`)
    await dl.saveAs(f); files[who] = f
  }
  return files
}

test.describe.configure({ mode: 'serial' })
test.skip(!LIVE, 'live model run: set SMART_SPEECH_LIVE=1')

test.beforeAll(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  const px = process.env.HTTPS_PROXY
  ctx = await chromium.launchPersistentContext(PROFILE, {
    executablePath: process.env.PW_CHROMIUM_PATH, args: ['--no-sandbox'], ignoreHTTPSErrors: true, viewport: { width: 1280, height: 1000 },
    proxy: px ? { server: px, bypass: '127.0.0.1,localhost' } : undefined,
  })
  await ctx.addCookies([{ name: '__clerk_db_jwt', value: 'dev_dummy', url: BASE }, { name: '__client_uat', value: '0', url: BASE }])
  await ctx.route('**/clerk.example.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }))
  await ctx.addInitScript(([a, g]) => {
    localStorage.setItem('personalization.selectedFeatures.v1', JSON.stringify({ 'demo-roofing-1': ['spoken-variables', 'batch-queue'] }))
    localStorage.setItem('smartvideo_clients', JSON.stringify({ c1: { ...a, industry: '', location: '', productService: '', ctaHeadline: '', callToAction: '', phone: '', website: '', brandDescription: '', updatedAt: '2026-01-01T00:00:00Z' }, c2: { ...g, industry: '', location: '', productService: '', ctaHeadline: '', callToAction: '', phone: '', website: '', brandDescription: '', updatedAt: '2026-01-02T00:00:00Z' } }))
  }, [ADA, GRACE])
})

test.afterAll(async () => {
  // runs can be split across invocations (one engine at a time): merge into the file the earlier ones wrote
  const file = path.join(OUT, 'results.json')
  const prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { hosts: {}, apiCalls: [] }
  const hosts: Record<string, number> = { ...prev.hosts }
  for (const [h, n] of hostsAll) hosts[h] = (hosts[h] || 0) + n
  fs.writeFileSync(file, JSON.stringify({ ...prev, ...evidence, hosts, apiCalls: [...new Set([...(prev.apiCalls || []), ...apiCalls])] }, null, 2))
  await ctx?.close()
})

/** One full batch (both recipients) through the batch panel. `first`: the model is not in the profile yet, so a download is asked. */
async function batch(r: Run, opts: { cancelDuringDownload?: boolean; save?: boolean } = {}) {
  const { page, dialogs, posts, reqs, allUrls } = await openBatch()
  await configure(page, r)
  const card = await page.getByTestId('batch-engine-card').innerText()
  const downloadButton = await page.getByTestId('batch-download').count()
  const result: Record<string, unknown> = { label: r.label, engine: r.engine, language: r.language, voice: r.voice, card, downloadButtonShown: downloadButton > 0 }
  if (downloadButton) { await page.getByTestId('batch-download').click(); await expect(page.getByTestId('batch-download')).toHaveCount(0, { timeout: 600000 }) }
  await page.getByTestId('batch-start').click()
  if (opts.cancelDuringDownload) {
    await expect(page.getByTestId('batch-jobs')).toContainText(/Downloading/, { timeout: 120000 })
    await page.getByTestId('batch-cancel').click()
    await expect(page.getByTestId('batch-summary')).toContainText(/Cancelled/)
    result.cancelled = { summary: await page.getByTestId('batch-summary').innerText(), saveButtons: await page.getByTestId('batch-save').count(), statuses: await page.getByTestId('batch-job').evaluateAll((e) => e.map((x) => x.getAttribute('data-status'))), downloadedFlag: await page.evaluate(() => localStorage.getItem('smartSpeech.headOk')) }
    expect((result.cancelled as { saveButtons: number }).saveButtons).toBe(0)
    expect((result.cancelled as { statuses: string[] }).statuses.every((s) => s !== 'done')).toBe(true)
    await page.getByTestId('batch-retry').click()
  }
  await expect(page.getByTestId('batch-summary')).toContainText(/Finished/, { timeout: 900000 })
  if (!/2 of 2 done/.test(await page.getByTestId('batch-summary').innerText())) throw new Error('batch failed: ' + (await page.getByTestId('batch-jobs').innerText()).replace(/\n+/g, ' | '))
  const jobs = await page.getByTestId('batch-job').evaluateAll((els) => els.map((e) => e.textContent || ''))
  result.jobs = jobs; result.dialogs = dialogs
  result.requestedTexts = posts.filter((p) => p.text).map((p) => p.text)
  result.workerCalls = posts.filter((p) => p.voice).map((p) => ({ task: p.task, voice: p.voice, language: p.language }))
  const hf = reqs.filter((u) => /^(huggingface\.co|[^/]*\.hf\.co)\//.test(u)); result.modelRequests = hf.length; result.onnxRequests = hf.filter((u) => /^huggingface\.co\/.*\.onnx(\?|$)/.test(u)).length; // a model file is always asked for at huggingface.co first, then redirected to the CDN
  result.huggingFaceRequests = hf
  result.piperRuntimeRequests = allUrls.filter((u) => /piper_phonemize|piper-wasm/.test(u)).map((u) => u.split('/').at(-1))
  result.hostsThisPage = [...new Set(reqs.map((u) => u.split('/')[0]))]
  // The paid-request check runs HERE, on the requests this page made while it generated the speech (same test, same page): it fails on an
  // empty capture, on any paid speech endpoint, and on any host outside the free allow-list.
  const verdict = assertNoPaidRequests(allUrls)
  result.requestCheck = { captured: verdict.total, hosts: verdict.hosts, paid: verdict.paid, unknownHosts: verdict.unknownHosts }
  expect(verdict.total, 'requests captured during generation').toBeGreaterThan(0)
  const adaJob = jobs.find((j) => /Analytical/.test(j)) || ''; const graceJob = jobs.find((j) => /Compiler/.test(j)) || ''
  expect(adaJob).not.toMatch(LEAK.ada); expect(graceJob).not.toMatch(LEAK.grace)
  expect(adaJob).toMatch(/Ada/); expect(graceJob).toMatch(/Grace/)
  for (const p of posts.filter((x) => x.text)) { const t = p.text!; if (/Ada|Analytical|lantern/i.test(t)) expect(t).not.toMatch(LEAK.ada); if (/Grace|Compiler|walnut/i.test(t)) expect(t).not.toMatch(LEAK.grace) }
  if (r.engine !== 'kokoro') expect((posts.filter((p) => p.voice).every((p) => p.voice === r.voice))).toBe(true)
  if (r.engine === 'supertonic') expect(posts.filter((p) => p.language).every((p) => p.language === r.language)).toBe(true)
  await page.getByTestId('batch-jobs').scrollIntoViewIfNeeded()
  if (opts.save !== false) {
    const tag = `${r.label}`
    const files = await saveWavs(page, tag); result.wavs = {}
    for (const [who, f] of Object.entries(files)) { const p = probe(f); (result.wavs as Record<string, unknown>)[who] = { file: path.basename(f), codec: p.codec, sampleRate: p.sampleRate, channels: p.channels, durationSec: p.durationSec, ...vol(f) }; expect(vol(f).max).toBeGreaterThan(-30) }
    fs.writeFileSync(path.join(OUT, `${tag}-samples.json`), JSON.stringify(Object.fromEntries(Object.entries(r.expected)), null, 2))
    await page.screenshot({ path: path.join(OUT, `${tag}.png`), timeout: 120000 }).catch(() => undefined)
  }
  evidence[r.label + (opts.save === false ? '-reuse' : '')] = result
  await page.close()
  return result
}

const exp = (en: boolean) => (en
  ? { 'ada__en': 'Hi Ada, Analytical Engines gets the lantern discount.', 'grace__en': 'Hi Grace, Compiler Works gets the walnut discount.' }
  : { 'ada__fr': 'Bonjour Ada, Analytical Engines reçoit la lantern discount.', 'grace__fr': 'Bonjour Grace, Compiler Works reçoit la walnut discount.' })

const KOKORO: Run = { engine: 'kokoro', language: 'en', voice: 'am_michael', script: EN, expected: exp(true), label: 'kokoro' }
const SUPER: Run = { engine: 'supertonic', language: 'en', voice: 'F1', script: EN, expected: exp(true), label: 'supertonic' }
const SUPER_FR: Run = { engine: 'supertonic', language: 'fr', voice: 'F2', script: FR, expected: exp(false), label: 'supertonic__fr' }
const PIPER: Run = { engine: 'piper', language: 'en', voice: 'en_US-ryan-medium', script: EN, expected: exp(true), label: 'piper' }
const HEAD: Run = { engine: 'headtts', language: 'en', voice: 'am_adam', script: EN, expected: exp(true), label: 'headtts' }

test('Kokoro: first run asks for the model (button), second run does not and downloads nothing again', async () => {
  const a = await batch(KOKORO); expect(a.downloadButtonShown).toBe(true)
  const b = await batch(KOKORO, { save: false }); expect(b.downloadButtonShown).toBe(false); expect(b.dialogs).toEqual([]); expect(b.modelRequests).toBe(0)
})

test('Supertonic English: the 398 MB download is asked once', async () => {
  const a = await batch(SUPER)
  if (WARM) { expect(a.dialogs).toEqual([]); expect(a.onnxRequests).toBe(0) } else { expect((a.dialogs as string[]).length).toBe(1); expect((a.dialogs as string[])[0]).toMatch(/398 MB/) }
})

test('Supertonic French, F2: same cached model, no question, no model file fetched again (only the small F2 voice style)', async () => {
  const b = await batch(SUPER_FR); expect(b.dialogs).toEqual([]); expect(b.onnxRequests).toBe(0)
  expect((b.huggingFaceRequests as string[]).every((u) => /voice_styles/.test(u))).toBe(true)
})

test('Piper: one run asks once, the next run is cached', async () => {
  const a = await batch(PIPER); expect((a.dialogs as string[]).length).toBe(1)
  const b = await batch(PIPER, { save: false }); expect(b.dialogs).toEqual([]); expect(b.modelRequests).toBe(0)
  // the phonemiser runtime is the app's own copy: never a jsdelivr request, and once it is kept (browser cache / OPFS) the next run asks for nothing
  for (const r of [a, b]) expect((r.piperRuntimeRequests as string[]).filter((u) => /piper-wasm/.test(u))).toEqual([])
  expect(b.piperRuntimeRequests).toEqual([])
})

test('HeadTTS: cancel during the download leaves no downloaded flag, Retry completes, the next run is cached', async () => {
  const a = await batch(HEAD, { cancelDuringDownload: true }); expect((a.dialogs as string[]).length).toBe(1)
  expect((a.cancelled as { downloadedFlag: string | null }).downloadedFlag).toBeNull()
  const b = await batch(HEAD, { save: false }); expect(b.dialogs).toEqual([]); expect(b.onnxRequests).toBe(0) // only the small voice file is fetched again
})

test('only free hosts were contacted and no paid route was hit (accumulated over the runs of this invocation)', () => {
  // Per-run checks are asserted inside batch(), in the same test as the generation. This one covers the whole invocation and fails when no run captured anything.
  const urls = [...hostsAll.keys()].map((h) => `https://${h}/`)
  expect(urls.length, 'hosts captured by the generation runs in this invocation').toBeGreaterThan(0)
  assertNoPaidRequests([...urls, ...apiCalls.map((p) => `http://127.0.0.1${p}`)])
  expect(apiCalls.filter((p) => PAID_ROUTE.test(p))).toEqual([])
})

test('negative control: a request to a paid speech host made on the page is captured and flagged by the same checker', async () => {
  const page = await ctx.newPage(); const urls: string[] = []
  page.on('request', (r) => urls.push(r.url()))
  await ctx.route('https://api.elevenlabs.io/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' })) // never reaches the network
  await page.goto(`${BASE}/personalization-demo`, { waitUntil: 'domcontentloaded', timeout: 240000 })
  // the app's own CSP may refuse a fetch before it is sent, so the control is a real navigation (always a captured request); the route answers it, nothing leaves the machine
  await page.goto('https://api.elevenlabs.io/v1/text-to-speech/test', { waitUntil: 'domcontentloaded', timeout: 60000 })
  expect(checkRequests(urls).ok).toBe(false)
  expect(checkRequests(urls).paid.join(' ')).toMatch(/elevenlabs/)
  expect(() => assertNoPaidRequests(urls)).toThrow(/Paid speech request/)
  evidence.negativeControl = { captured: urls.length, flagged: checkRequests(urls).paid }
  await ctx.unroute('https://api.elevenlabs.io/**'); await page.close()
})
