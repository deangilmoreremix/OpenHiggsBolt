/**
 * Smart Speech: HeadTTS runs from the app's own pinned runtime (public/vendor/headtts/transformers-4.3.1/), not from cdn.jsdelivr.net.
 * Opt-in: SMART_SPEECH_LIVE=1 SS_BASE=http://127.0.0.1:3262 SS_PROFILE=<profile that already holds the Kokoro model> PW_CHROMIUM_PATH=<chrome> \
 *   npx playwright test -c playwright.speech.config.ts e2e/smart-speech-head-runtime.spec.ts
 * One batch of two recipients with HeadTTS. Asserts: both done, the three runtime files requested from the app's own origin and answered 200, 0 jsdelivr requests,
 * the paid-request check ran on a non-empty capture and found nothing, the saved WAVs are not silent. The model comes from the profile (not downloaded again).
 */
import { test, expect, chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { assertNoPaidRequests } from './helpers/paidRequestCheck'

const LIVE = !!process.env.SMART_SPEECH_LIVE
const OUT = process.env.SS_OUT || path.resolve('docs/evidence/smart-speech/head-runtime')
const BASE = process.env.SS_BASE || 'http://127.0.0.1:3262'
const PROFILE = process.env.SS_PROFILE || '/tmp/ss-profile'
const ADA = { id: 'c1', audience: 'business', name: 'Ada Lovelace', businessName: 'Analytical Engines', offer: 'lantern discount' }
const GRACE = { id: 'c2', audience: 'business', name: 'Grace Hopper', businessName: 'Compiler Works', offer: 'walnut discount' }
const RUNTIME = ['transformers.min.js', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']

test.skip(!LIVE, 'live model run: set SMART_SPEECH_LIVE=1')

test('HeadTTS speaks both recipients from the app\'s own runtime: 0 jsdelivr requests, 0 paid requests, audio not silent', async () => {
  fs.mkdirSync(OUT, { recursive: true })
  const px = process.env.HTTPS_PROXY
  const ctx = await chromium.launchPersistentContext(PROFILE, { executablePath: process.env.PW_CHROMIUM_PATH, args: ['--no-sandbox'], ignoreHTTPSErrors: true, viewport: { width: 1280, height: 1000 }, acceptDownloads: true, proxy: px ? { server: px, bypass: '127.0.0.1,localhost' } : undefined })
  try {
    await ctx.addCookies([{ name: '__clerk_db_jwt', value: 'dev_dummy', url: BASE }, { name: '__client_uat', value: '0', url: BASE }])
    await ctx.route('**/clerk.example.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }))
    await ctx.addInitScript(([a, g]) => {
      localStorage.setItem('personalization.selectedFeatures.v1', JSON.stringify({ 'demo-roofing-1': ['spoken-variables', 'batch-queue'] }))
      const extra = { industry: '', location: '', productService: '', ctaHeadline: '', callToAction: '', phone: '', website: '', brandDescription: '', updatedAt: '2026-01-01T00:00:00Z' }
      localStorage.setItem('smartvideo_clients', JSON.stringify({ c1: { ...a, ...extra }, c2: { ...g, ...extra } }))
    }, [ADA, GRACE])
    const page = await ctx.newPage(); page.setDefaultTimeout(240000)
    const urls: string[] = []; const runtime: { url: string; status: number }[] = []; const failed: string[] = []; const dialogs: string[] = []
    ctx.on('request', (r) => urls.push(r.url()))
    ctx.on('requestfailed', (r) => failed.push(`${r.url()} ${r.failure()?.errorText}`))
    ctx.on('response', (r) => { if (/\/vendor\/headtts\/transformers-4\.3\.1\//.test(r.url())) runtime.push({ url: r.url(), status: r.status() }) })
    page.on('dialog', (d) => { dialogs.push(d.message()); void d.accept() })
    await page.goto(`${BASE}/personalization-demo`, { waitUntil: 'domcontentloaded', timeout: 240000 })
    await page.waitForTimeout(8000)
    await page.locator('button', { hasText: 'USE' }).nth(1).click(); await page.waitForTimeout(1500)
    await page.locator('button', { hasText: 'CONTINUE' }).first().click(); await page.waitForTimeout(3000)
    await page.locator('button', { hasText: /continue/i }).first().click(); await page.waitForTimeout(3000)
    await expect(page.getByTestId('batch-panel')).toBeVisible()
    await page.getByTestId('batch-provider').selectOption('headtts')
    if (await page.getByTestId('batch-language').count()) await page.getByTestId('batch-language').selectOption('en')
    await page.getByTestId('batch-voice').selectOption('am_adam')
    await page.getByTestId('batch-script').fill('Hi {{first_name}}, {{business_name}} gets the {{offer}}.')
    if (await page.getByTestId('batch-download').count()) { await page.getByTestId('batch-download').click(); await expect(page.getByTestId('batch-download')).toHaveCount(0, { timeout: 600000 }) }
    await page.getByTestId('batch-start').click()
    await expect(page.getByTestId('batch-summary')).toContainText(/Finished/, { timeout: 900000 })
    const summary = await page.getByTestId('batch-summary').innerText()
    const jobs = await page.getByTestId('batch-job').evaluateAll((els) => els.map((e) => e.textContent || ''))
    const saves = page.getByTestId('batch-save'); const wavs: Record<string, unknown> = {}
    for (let i = 0; i < await saves.count(); i++) {
      const [dl] = await Promise.all([page.waitForEvent('download'), saves.nth(i).click()])
      const who = /Analytical/.test(dl.suggestedFilename()) ? 'ada' : 'grace'; const f = path.join(OUT, `headtts-${who}__en.wav`); await dl.saveAs(f)
      const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', f, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }); const vd = `${r.stdout}\n${r.stderr}` // ffmpeg reports on stderr
      const max = Number(/max_volume: (-?[\d.]+) dB/.exec(vd)?.[1] ?? NaN); const dur = Number(/Duration: (\d+):(\d+):([\d.]+)/.exec(vd)?.slice(1).reduce((s, v, i) => s + Number(v) * [3600, 60, 1][i], 0))
      wavs[who] = { file: path.basename(f), maxVolumeDb: max, durationSec: dur }
      expect(max, `${who} peak level (dB)`).toBeGreaterThan(-30)
      expect(dur, `${who} duration`).toBeGreaterThan(1)
    }
    const verdict = assertNoPaidRequests(urls)
    const own = new URL(BASE).origin
    const asked = RUNTIME.map((n) => runtime.filter((r) => r.url.endsWith('/' + n)))
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ base: BASE, summary, jobs, dialogs, runtime, jsdelivr: urls.filter((u) => /jsdelivr/.test(u)), failed: failed.filter((f) => /headtts|jsdelivr|huggingface/.test(f)), wavs, requestCheck: { captured: verdict.total, hosts: verdict.hosts, paid: verdict.paid, unknownHosts: verdict.unknownHosts }, hosts: [...new Set(urls.map((u) => { try { return new URL(u).host } catch { return u } }))] }, null, 2))
    expect(summary).toMatch(/2 of 2 done/)
    expect(verdict.total, 'requests captured during generation').toBeGreaterThan(0)
    for (const list of asked) { expect(list.length, 'each runtime file requested').toBeGreaterThanOrEqual(1); for (const r of list) { expect(new URL(r.url).origin).toBe(own); expect([200, 304]).toContain(r.status) } }
    expect(urls.filter((u) => /jsdelivr/.test(u)), 'no jsdelivr request').toEqual([])
    expect(failed.filter((f) => /headtts/.test(f))).toEqual([])
    expect(jobs.find((j) => /Analytical/.test(j)) || '').not.toMatch(/grace|compiler|walnut/i)
    expect(jobs.find((j) => /Compiler/.test(j)) || '').not.toMatch(/ada|analytical|lantern/i)
  } finally { await ctx.close() }
})
