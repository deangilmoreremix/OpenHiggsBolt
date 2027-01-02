/**
 * Smart Speech: the Translate control translates a script scene by scene, in a real browser, with the free on-device model (OPUS-MT en-es).
 * Opt-in (downloads the model, about 110 MB, once per fresh context):
 *   SMART_SPEECH_LIVE=1 SS_BASE=http://127.0.0.1:3751 PW_CHROMIUM_PATH=<chrome> npx playwright test -c playwright.speech.config.ts e2e/smart-speech-translate-scenes.spec.ts
 * Asserted from the UI: the blank line between the two scenes survives, each scene is translated on its own, the business name (a protected variable)
 * comes back untouched, and the price 1,234.50 is either still there (same digits) or the panel says "the number ... was changed" instead of offering it as good.
 */
import { test, expect, chromium } from '@playwright/test'
import { assertNoPaidRequests } from './helpers/paidRequestCheck'

const LIVE = !!process.env.SMART_SPEECH_LIVE
const BASE = process.env.SS_BASE || 'http://127.0.0.1:3751'
const ADA = { id: 'c1', audience: 'business', name: 'Ada Lovelace', businessName: 'Analytical Engines', offer: 'lantern discount' }
const SCENE1 = 'Hello {{first_name}}, we made this video for {{business_name}}. The full service costs 1,234.50 dollars.'
const SCENE2 = 'Book your free estimate today. Our team will call you tomorrow.'

test.skip(!LIVE, 'live model run: set SMART_SPEECH_LIVE=1')

test('Translate keeps the blank line between scenes, translates each scene, keeps the business name and checks the price', async () => {
  const px = process.env.HTTPS_PROXY
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH, args: ['--no-sandbox'], proxy: px ? { server: px, bypass: '127.0.0.1,localhost' } : undefined })
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 1000 } })
  try {
    await ctx.addCookies([{ name: '__clerk_db_jwt', value: 'dev_dummy', url: BASE }, { name: '__client_uat', value: '0', url: BASE }])
    await ctx.route('**/clerk.example.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }))
    await ctx.addInitScript(([a]) => {
      localStorage.setItem('personalization.selectedFeatures.v1', JSON.stringify({ 'demo-roofing-1': ['translate'] }))
      const extra = { industry: '', location: '', productService: '', ctaHeadline: '', callToAction: '', phone: '', website: '', brandDescription: '', updatedAt: '2026-01-01T00:00:00Z' }
      localStorage.setItem('smartvideo_clients', JSON.stringify({ c1: { ...a, ...extra } }))
    }, [ADA])
    const page = await ctx.newPage(); page.setDefaultTimeout(240000)
    const urls: string[] = []; const dialogs: string[] = []
    page.on('request', (r) => urls.push(r.url()))
    page.on('dialog', (d) => { dialogs.push(d.message()); void d.accept() })
    await page.goto(`${BASE}/personalization-demo`, { waitUntil: 'domcontentloaded', timeout: 240000 })
    await page.waitForTimeout(8000)
    await page.locator('button', { hasText: 'USE' }).first().click(); await page.waitForTimeout(1500)
    await page.locator('button', { hasText: 'CONTINUE' }).first().click(); await page.waitForTimeout(3000)
    await page.locator('button', { hasText: /continue/i }).first().click(); await page.waitForTimeout(3000)
    await expect(page.getByTestId('translate-panel')).toBeVisible()
    if (!(await page.getByTestId('translate-src').count())) await page.getByTestId('translate-toggle').click()
    await page.getByTestId('translate-from').selectOption('en')
    await page.getByTestId('translate-to').selectOption('es')
    await page.getByTestId('translate-src').fill(`${SCENE1}\n\n${SCENE2}`)
    await page.getByTestId('translate-run').click()
    const done = await Promise.race([
      page.getByTestId('translate-out').waitFor({ timeout: 900000 }).then(() => 'out'),
      page.getByTestId('translate-error').waitFor({ timeout: 900000 }).then(() => 'error'),
    ])
    if (done === 'error') throw new Error('translation error shown: ' + (await page.getByTestId('translate-error').innerText()))
    const out = await page.getByTestId('translate-out').inputValue()
    const lost = (await page.getByTestId('translate-lost').count()) ? await page.getByTestId('translate-lost').innerText() : ''
    console.log('OUTPUT:', JSON.stringify(out), 'LOST:', lost, 'DIALOG:', dialogs.join('|').slice(0, 120))

    expect(dialogs.some((m) => /one-time 110 MB download/.test(m)), 'the download was asked first').toBe(true)
    // blank line survives: exactly two scenes, joined by a blank line
    const scenes = out.split(/\n[ \t]*\n/)
    expect(scenes, 'two scenes, one blank line').toHaveLength(2)
    expect(out).not.toMatch(/\n\s*\n\s*\n/)
    // each scene translated on its own: not the English source, and scene 2 content never leaked into scene 1
    expect(scenes[0]).not.toEqual(SCENE1); expect(scenes[1]).not.toEqual(SCENE2)
    expect(scenes[0]).not.toMatch(/estimate|estimaci|llamar|llamar[aá]|ma[nñ]ana/i)
    expect(scenes[1]).not.toMatch(/Analytical|dólares|dolares|1[,.]234/)
    expect(scenes[1]).toMatch(/gratis|gratuit|presupuesto|estimaci/i)
    // the business name is protected: back verbatim in scene 1, no leftover placeholder or braces
    expect(scenes[0]).toContain('Analytical Engines')
    expect(out).not.toMatch(/\{\{|\}\}|\[\d+\]/)
    // the price: same digits kept, or the changed number is flagged and the result is not offered as good
    const kept = (out.match(/\d[\d.,\u00a0\u202f]*\d/g) ?? []).some((t) => t.replace(/\D/g, '') === '123450')
    if (kept) expect(lost, 'price kept: no warning').toBe('')
    else expect(lost, 'price changed: flagged').toMatch(/the number 1,234\.50 was changed/)
    expect(assertNoPaidRequests(urls, { strictHosts: false }).paid).toEqual([])
  } finally { await ctx.close(); await browser.close() }
})
