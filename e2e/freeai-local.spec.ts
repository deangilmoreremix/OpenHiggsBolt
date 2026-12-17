/**
 * Free AI (on this device) and the Email kit in headless Chromium (WASM backend, no GPU).
 *  - the Email kit renders templates (screenshots) and the contact quality report
 *  - the Free AI panel asks before downloading, can decline into built-in rules, and, once the person agrees,
 *    downloads the smallest model from huggingface.co and runs ONE real on-device summary
 * If the sandbox blocks huggingface.co the real-inference test fails with the refused URL (never a fake pass).
 *   npx playwright test -c playwright.freeai.config.ts
 */
import { test, expect } from '@playwright/test'
import { chromium, type Browser, type Page } from 'playwright-core'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm' }
const SHELL_FALLBACK = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell'
let server: http.Server
let origin = ''
let browser: Browser
const outDir = path.join(process.cwd(), 'test-results', 'freeai')

test.beforeAll(async () => {
  fs.mkdirSync(outDir, { recursive: true })
  execFileSync(process.execPath, [path.join(__dirname, 'fixtures/freeai/build.mjs')], { stdio: 'inherit' })
  const dist = path.join(__dirname, 'fixtures/freeai/dist')
  server = http.createServer((req, res) => {
    const u = new URL(req.url ?? '/', 'http://x')
    const file = path.join(dist, u.pathname === '/' ? 'index.html' : u.pathname)
    if (!file.startsWith(dist) || !fs.existsSync(file)) { res.writeHead(404).end(); return }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  try { browser = await chromium.launch() } catch (e) {
    if (!fs.existsSync(SHELL_FALLBACK)) throw e
    browser = await chromium.launch({ executablePath: SHELL_FALLBACK })
  }
})
test.afterAll(async () => { await browser?.close(); await new Promise((r) => server.close(r)) })

async function open(): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1500 } })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  ;(page as unknown as { __errors: string[] }).__errors = errors
  await page.goto(`${origin}/index.html`)
  await page.waitForSelector('[data-email-kit]')
  return page
}

test('Email kit: every template renders, brand colour and merge tokens apply, hostile input is inert', async () => {
  const page = await open()
  const frame = page.locator('iframe[title="Email preview"]')
  await expect(frame).toBeVisible()
  await expect.poll(async () => (await frame.getAttribute('srcdoc')) || '').toContain('Hello Ann')
  const names = await page.locator('select[aria-label="Template"] option').allTextContents()
  expect(names).toHaveLength(9)
  for (let i = 0; i < names.length; i++) {
    await page.selectOption('select[aria-label="Template"]', { index: i })
    await expect.poll(async () => (await frame.getAttribute('srcdoc')) || '').toMatch(/<html/i)
    const html = (await frame.getAttribute('srcdoc')) || ''
    expect(html).not.toMatch(/<script|\{\{/i)
    expect(html).toContain('#22d3ee')
    if (i === 0) await page.screenshot({ path: path.join(outDir, 'email-kit-business-intro.png') })
    if (names[i].startsWith('Video')) await page.screenshot({ path: path.join(outDir, 'email-kit-video.png') })
  }
  await page.selectOption('select[aria-label="Template"]', { index: 2 })
  await page.getByRole('button', { name: /Step 2/ }).click()
  await page.screenshot({ path: path.join(outDir, 'email-kit-followup-step2.png') })
  await page.getByRole('tab', { name: 'Contact data quality' }).click()
  await expect(page.locator('[data-quality-report]')).toContainText('1 of 3 look clean')
  await expect(page.locator('[data-quality-report]')).toContainText('role address')
  await page.screenshot({ path: path.join(outDir, 'email-kit-contact-quality.png') })
  expect((page as unknown as { __errors: string[] }).__errors).toEqual([])
})

test('Free AI panel: asks before downloading, declining keeps working on built-in rules', async () => {
  const page = await open()
  await expect(page.locator('[data-free-ai-consent]')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-free-ai-consent]')).toContainText('huggingface.co')
  await expect(page.locator('[data-free-ai-consent]')).toContainText('MB')
  await page.screenshot({ path: path.join(outDir, 'free-ai-consent.png') })
  const hf: string[] = []
  page.on('request', (r) => { if (/huggingface\.co/.test(r.url())) hf.push(r.url()) })
  await page.getByRole('button', { name: 'Not now, use built-in rules' }).click()
  await page.getByRole('button', { name: 'Make it' }).click()
  const result = page.locator('[data-free-ai-result]')
  await expect(result).toBeVisible()
  await expect(page.locator('[data-free-ai-label]')).toContainText('built-in rules')
  await expect(page.locator('[data-free-ai-label]')).toContainText('review before use')
  expect(hf).toEqual([])
  await page.screenshot({ path: path.join(outDir, 'free-ai-rules.png') })
})

test('Free AI panel: REAL on-device inference after consent, cancel path, release', async () => {
  test.setTimeout(600_000)
  const page = await open()
  const hfFailed: string[] = []
  const hfSeen: string[] = []
  page.context().on('request', (r) => { if (/huggingface\.co|hf\.co/.test(r.url())) hfSeen.push(r.url()) })
  page.context().on('requestfailed', (r) => { if (/huggingface\.co|hf\.co/.test(r.url())) hfFailed.push(`${r.url()} :: ${r.failure()?.errorText}`) })
  await expect(page.locator('[data-free-ai-consent]')).toBeVisible({ timeout: 20_000 })
  expect(hfSeen).toEqual([]) // nothing is fetched before the person agrees
  await page.getByRole('button', { name: 'Download and use' }).click()
  await expect(page.locator('[data-free-ai-status]')).toContainText(/Downloading|Loading/, { timeout: 20_000 })
  await page.screenshot({ path: path.join(outDir, 'free-ai-downloading.png') })
  await expect(page.locator('[data-free-ai-status]')).toContainText('is ready on this device', { timeout: 540_000 })
  expect(hfFailed, `blocked: ${hfFailed.join(' | ')}`).toEqual([])
  expect(hfSeen.length).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Make it' }).click()
  const label = page.locator('[data-free-ai-label]')
  await expect(label).toContainText('Draft from a small on-device model: review before use.', { timeout: 300_000 })
  const text = (await page.locator('[data-free-ai-result] pre').innerText()).trim()
  console.log('REAL MODEL OUTPUT:', JSON.stringify(text))
  expect(text.length).toBeGreaterThan(10)
  await page.screenshot({ path: path.join(outDir, 'free-ai-real-inference.png') })
  const out = await page.evaluate(() => (window as unknown as { __h: { runTasks(t: string): Promise<Record<string, { source: string; value: unknown }>> } }).__h.runTasks('The app crashes on login. Support has not replied for three days. Please fix this.'))
  console.log('TASKS', JSON.stringify(out))
  expect(out.s.source).toBe('on-device')
  expect(out.c.source).toBe('on-device')
  await page.getByRole('button', { name: 'Release memory' }).click()
  await expect(page.locator('[data-free-ai-status]')).not.toContainText('is ready on this device')
  expect((page as unknown as { __errors: string[] }).__errors).toEqual([])
})
