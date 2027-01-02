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

// ---- French and German: the same two scenes plus a third scene of extra amounts (15%, 2,500, 99.99) -------------------------------------------------------------
// A number the model changes must be flagged by the translate-lost alert ("the number X was changed"); a number it keeps (same digits, any grouping) must not be.
const SCENE3 = 'Save 15% on orders over 2,500 dollars, only 99.99 today.'
const NUM = /\d[\d.,\u00a0\u202f]*\d|\d/g
const SPACED = /\d{1,3}(?: \d{3})+(?:[.,]\d+)?/g // French groups thousands with a plain space: "2 500"
const digits = (s: string) => s.replace(/\D/g, '').replace(/^0+(?=\d)/, '')

for (const to of ['fr', 'de'] as const) {
  test(`Translate en to ${to}: scenes stay separate, the business name is verbatim, and every number is kept or flagged`, async () => {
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
      const urls: string[] = []; const dialogs: string[] = []; const failures: string[] = []
      page.on('request', (r) => urls.push(r.url()))
      page.on('response', (r) => { if (/huggingface\.co|hf\.co/.test(r.url()) && r.status() >= 400) failures.push(`HTTP ${r.status()} ${r.url()}`) })
      page.on('dialog', (d) => { dialogs.push(d.message()); void d.accept() })
      await page.goto(`${BASE}/personalization-demo`, { waitUntil: 'domcontentloaded', timeout: 240000 })
      await page.waitForTimeout(8000)
      await page.locator('button', { hasText: 'USE' }).first().click(); await page.waitForTimeout(1500)
      await page.locator('button', { hasText: 'CONTINUE' }).first().click(); await page.waitForTimeout(3000)
      await page.locator('button', { hasText: /continue/i }).first().click(); await page.waitForTimeout(3000)
      await expect(page.getByTestId('translate-panel')).toBeVisible()
      if (!(await page.getByTestId('translate-src').count())) await page.getByTestId('translate-toggle').click()
      await page.getByTestId('translate-from').selectOption('en')
      await page.getByTestId('translate-to').selectOption(to)
      const source = `${SCENE1}\n\n${SCENE2}\n\n${SCENE3}`
      await page.getByTestId('translate-src').fill(source)
      await page.getByTestId('translate-run').click()
      const done = await Promise.race([
        page.getByTestId('translate-out').waitFor({ timeout: 900000 }).then(() => 'out'),
        page.getByTestId('translate-error').waitFor({ timeout: 900000 }).then(() => 'error'),
      ])
      if (done === 'error') throw new Error(`translation error shown for en-${to}: ${await page.getByTestId('translate-error').innerText()} | model host failures: ${failures.join('; ') || 'none'}`)
      const out = await page.getByTestId('translate-out').inputValue()
      const lost = (await page.getByTestId('translate-lost').count()) ? await page.getByTestId('translate-lost').innerText() : ''
      console.log(`[en-${to}] OUTPUT:`, JSON.stringify(out), '| LOST:', JSON.stringify(lost), '| HF failures:', failures.join('; ') || 'none')

      expect(dialogs.some((m) => /download/i.test(m)), 'the download was asked first').toBe(true)
      const scenes = out.split(/\n[ \t]*\n/)
      expect(scenes, 'three scenes, blank lines kept').toHaveLength(3)
      expect(out).not.toMatch(/\n\s*\n\s*\n/)
      expect(scenes[0]).not.toEqual(SCENE1); expect(scenes[1]).not.toEqual(SCENE2); expect(scenes[2]).not.toEqual(SCENE3)
      expect(scenes[0], 'scene 1 holds nothing of scene 2 or 3').not.toMatch(/estimate|team|2[,.\s]?500|99[,.]99|15\s?%/i)
      expect(scenes[1], 'scene 2 holds nothing of scene 1 or 3').not.toMatch(/Analytical|1[,.\s]?234|2[,.\s]?500|99[,.]99|\d/)
      expect(scenes[2], 'scene 3 holds nothing of scene 1 or 2').not.toMatch(/Analytical|1[,.\s]?234|estimate/i)
      expect(scenes[1], 'scene 2 is translated, not left in English').not.toMatch(/Book your|Our team/i)
      expect(scenes[0]).toContain('Analytical Engines')
      expect(out).not.toMatch(/\{\{|\}\}|\[\d+\]/)
      // every number of the source: kept (same digits, any grouping) or named in the alert; a kept number never triggers the alert
      const outNums = [...(out.match(NUM) ?? []), ...(out.match(SPACED) ?? [])]
      const sourceNums = [...new Set(source.replace(/\{\{[^}]+\}\}/g, ' ').match(NUM) ?? [])]
      const changed = sourceNums.filter((n) => !out.includes(n) && !outNums.some((t) => digits(t) === digits(n)))
      console.log(`[en-${to}] numbers in source: ${sourceNums.join(', ')} | changed by the model: ${changed.length ? changed.join(', ') : 'none'}`)
      for (const n of sourceNums) {
        if (changed.includes(n)) expect(lost, `number ${n} changed: flagged`).toContain(`the number ${n} was changed`)
        else expect(lost, `number ${n} kept: not flagged`).not.toContain(`the number ${n} was changed`)
      }
      if (!changed.length) expect(lost, 'nothing changed: no warning').toBe('')
      expect(assertNoPaidRequests(urls, { strictHosts: false }).paid).toEqual([])
    } finally { await ctx.close(); await browser.close() }
  })
}
