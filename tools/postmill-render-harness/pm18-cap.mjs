#!/usr/bin/env node
/**
 * PM-18 helper: confirms what the ORIGINAL Bulk Create dialog does with more rows than its cap. Uploads a 201-row and a 200-row CSV
 * (the first rows of businesses.csv repeated with distinct names), reads the dialog's message and screenshots it. Renders nothing.
 *   PM17_QA_EMAIL=.. PM17_QA_PASSWORD=.. PLAYWRIGHT_PATH=.. node pm18-cap.mjs --assets /tmp/pm18-ohb/assets --out /tmp/pm18-ohb/cap --evidence <dir>
 */
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d }
const OUT = arg('out', '/tmp/pm18-ohb/cap'), ASSETS = arg('assets', '/tmp/pm18-ohb/assets'), EVID = arg('evidence', '/tmp/pm18-ohb/evidence')
const PM = arg('postmill', 'http://localhost:4800'), BE = arg('backend', 'http://localhost:3800'), HOST = `https://localhost:${arg('host-port', '6001')}/tools/postmill-render-harness/pm18.html`
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright')
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true }); mkdirSync(join(EVID, 'screenshots'), { recursive: true })
const lines = readFileSync(join(ASSETS, 'businesses.csv'), 'utf8').trimEnd().split('\n')
const mk = (n) => { const body = Array.from({ length: n }, (_, i) => lines[1 + (i % 100)]); const f = join(OUT, `rows-${n}.csv`); writeFileSync(f, [lines[0], ...body].join('\n') + '\n'); return f }
const ctx = await chromium.launchPersistentContext(join(OUT, 'profile'), { headless: true, ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 }, args: ['--no-sandbox', '--no-proxy-server'] })
const login = await fetch(`${BE}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin: PM }, body: JSON.stringify({ provider: 'LOCAL', email: process.env.PM17_QA_EMAIL, password: process.env.PM17_QA_PASSWORD }) })
await ctx.addCookies([{ name: 'auth', value: /(?:^|[,\s])auth=([^;]+)/.exec(login.headers.getSetCookie().join('\n'))[1], url: PM }])
const host = ctx.pages()[0] ?? await ctx.newPage()
const open = async () => { await host.goto(HOST); await host.waitForFunction(() => window.__pm18?.status === 'ready', null, { timeout: 240000 }) }
await open(); await new Promise((r) => setTimeout(r, 2000)); await open()
const popup = ctx.waitForEvent('page'); await host.click('#open-postmill'); const pm = await popup
await pm.waitForLoadState('networkidle'); await pm.setViewportSize({ width: 1440, height: 900 }); await pm.waitForTimeout(1500)
await pm.getByText('New Photo', { exact: true }).click(); await pm.locator('.z-400').getByText('Instagram Post', { exact: true }).click()
await pm.locator('.z-400 button').filter({ hasText: /^Create/ }).last().click(); await pm.waitForTimeout(1500)
await pm.mouse.click(379, 269); await pm.waitForTimeout(300); await pm.mouse.click(700, 330); await pm.waitForTimeout(800)
await pm.mouse.dblclick(717, 338); await pm.waitForTimeout(500); await pm.keyboard.press('Control+a'); await pm.keyboard.type('{{business_name}}'); await pm.mouse.click(950, 700); await pm.waitForTimeout(500)
await pm.getByText('File', { exact: true }).first().click(); await pm.getByText(/^Bulk Create/).first().click(); await pm.waitForTimeout(800)
const d = pm.getByRole('dialog', { name: 'Bulk Create' })
await d.locator('input[name=bulk-output][value=video]').check(); await d.getByLabel('Master video').waitFor({ timeout: 30000 })
const res = {}
for (const n of [201, 200]) {
  await d.locator('input[type=file]').setInputFiles(mk(n)); await pm.waitForTimeout(1500)
  const t = await d.innerText()
  res[n] = { rowsLoaded: /(\d+) data rows? loaded/.exec(t)?.[0] ?? null, capMessage: /limited to \d+ data rows\./.exec(t)?.[0] ?? null, alerts: await d.getByRole('alert').allInnerTexts(), createButton: (await d.getByRole('button', { name: /^Create \d+ videos$/ }).allInnerTexts())[0] ?? null }
  await pm.screenshot({ path: join(EVID, 'screenshots', `14-row-cap-${n}-rows.png`) })
}
writeFileSync(join(OUT, 'cap-report.json'), JSON.stringify(res, null, 2)); console.log(JSON.stringify(res, null, 1))
await ctx.close()
