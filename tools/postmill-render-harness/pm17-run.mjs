#!/usr/bin/env node
/**
 * PM-17 driver (OpenHiggsBolt): drives the ORIGINAL (patched) Postmill Bulk Create dialog in a real Chromium against the QA host
 * page (pm17.html, served by pm17-vite.config.mjs) which mounts the real host engine. Nothing here renders or uploads anything.
 *
 *   node pm17-run.mjs --out /tmp/pm17-ohb/out --assets /tmp/pm17-ohb/assets --evidence <dir> [--rows 10]
 * Needs: Postmill backend on :3400 and frontend on :4400 (see docs/postmill/evidence/pm17-ohb/README.md), the host vite server on
 * :5800, PLAYWRIGHT_PATH=<repo>/node_modules/playwright.
 */
import { createRequire } from 'node:module'
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync, readdirSync, copyFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d }
const OUT = arg('out', '/tmp/pm17-ohb/out'), ASSETS = arg('assets', '/tmp/pm17-ohb/assets'), EVID = arg('evidence', '/tmp/pm17-ohb/evidence')
const HOST_PORT = arg('host-port', '5800'), PM = arg('postmill', 'http://localhost:4400'), BE = arg('backend', 'http://localhost:3400')
const CANCEL_AFTER = Number(arg('cancel-after', '3')), RELOAD_AFTER = Number(arg('reload-after', '6')), FAIL_ROW = Number(arg('fail-row', '9'))
const HOST = `https://localhost:${HOST_PORT}/tools/postmill-render-harness/pm17.html`
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sha = (b) => createHash('sha256').update(b).digest('hex')
const t0 = Date.now()
const log = (...a) => console.log(`[${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s]`, ...a)
// Network-level paid check: a request to a paid provider's host, or to a same-origin /api/ path (which the real app proxies to MuAPI).
// Module files whose NAME contains "muapi" (src/lib/muapiUpload.ts, loaded as code by the dev server) are not API calls; they are listed separately.
const PAID_HOST_RE = /(^|\.)muapi\.ai$|(^|\.)openai\.com$|(^|\.)beam\.cloud$/i
const isPaidRequest = (u) => { try { const x = new URL(u); return PAID_HOST_RE.test(x.hostname) || (x.origin === `https://localhost:${HOST_PORT}` && x.pathname.startsWith('/api/')) } catch { return false } }

rmSync(join(OUT, 'profile'), { recursive: true, force: true }); rmSync(join(OUT, 'mp4'), { recursive: true, force: true }); rmSync(join(OUT, 'sink'), { recursive: true, force: true })
rmSync(join(OUT, 'host-log.jsonl'), { force: true })
mkdirSync(join(OUT, 'mp4'), { recursive: true }); mkdirSync(join(OUT, 'sink'), { recursive: true }); mkdirSync(EVID, { recursive: true }); mkdirSync(join(EVID, 'screenshots'), { recursive: true })
const shot = async (page, name) => { const p = join(EVID, 'screenshots', name); await page.screenshot({ path: p }); log('screenshot', name); return name }

const report = { startedAt: new Date().toISOString(), steps: {}, notes: [] }
const save = () => writeFileSync(join(OUT, 'pm17-driver-report.json'), JSON.stringify(report, null, 2))
const step = (k, v) => { report.steps[k] = v; save(); log(k, typeof v === 'string' ? v : JSON.stringify(v).slice(0, 220)) }

/** Screenshot of the Postmill page with the dialog scrolled so the progress line and the row list are in view. */
const shotDialog = async (page, name, list = 'top') => {
  await page.evaluate((where) => { const el = [...document.querySelectorAll('div')].find((d) => /(\d+) rendered · \d+ failed/.test(d.textContent || '') && d.children.length === 0) || [...document.querySelectorAll('div')].find((d) => /Rendering videos one at a time|Rendering cancelled|Videos rendered/.test(d.textContent || '') && d.children.length === 0); el?.scrollIntoView({ block: 'start' }); const box = document.querySelector('.divide-y'); if (box) box.scrollTop = where === 'bottom' ? box.scrollHeight : 0 }, list).catch(() => {})
  await page.waitForTimeout(250)
  return shot(page, name)
}

// ---- browser ----
const profile = join(OUT, 'profile')
const launch = () => chromium.launchPersistentContext(profile, { headless: true, ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 }, args: ['--no-sandbox', '--no-proxy-server', '--enable-precise-memory-info'] })
let ctx = await launch()
const netRequests = [] // every request of every page in the context (the network-level paid-request count)
const watchContext = (c) => c.on('request', (r) => netRequests.push(r.url()))
watchContext(ctx)

// Postmill session: a real login through the backend's own /auth/login for the local throwaway user (credentials come from the
// environment, PM17_QA_EMAIL / PM17_QA_PASSWORD: the user you registered on the scratch backend; nothing is stored in this file).
const QA_EMAIL = process.env.PM17_QA_EMAIL, QA_PASSWORD = process.env.PM17_QA_PASSWORD
if (!QA_EMAIL || !QA_PASSWORD) throw new Error('set PM17_QA_EMAIL and PM17_QA_PASSWORD (a user registered on the scratch Postmill backend)')
const login = await fetch(`${BE}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin: PM }, body: JSON.stringify({ provider: 'LOCAL', email: QA_EMAIL, password: QA_PASSWORD }) })
const auth = /(?:^|[,\s])auth=([^;]+)/.exec(login.headers.getSetCookie().join('\n'))?.[1]
if (!login.ok || !auth) throw new Error(`Postmill login failed: ${login.status}`)
await ctx.addCookies([{ name: 'auth', value: auth, url: PM }])

const host = ctx.pages()[0] ?? await ctx.newPage()
const hostErrors = []
host.on('pageerror', (e) => hostErrors.push(String(e).slice(0, 300)))
host.on('console', (m) => { if (m.type() === 'error') hostErrors.push(m.text().slice(0, 300)) })
const openHost = async () => {
  await host.goto(HOST)
  await host.waitForFunction(() => window.__pm17 && window.__pm17.status === 'ready', null, { timeout: 240000 })
}
await openHost()
// Warm up (vite dependency optimisation can reload the page once); make sure the page is stable before the run.
await sleep(2000); await openHost()
const hostApi = (fn, arg) => host.evaluate(fn, arg)
const serverLog = async () => (await (await ctx.request.get(`https://localhost:${HOST_PORT}/__pm17/log`)).json())
const inject = async (row) => ctx.request.get(`https://localhost:${HOST_PORT}/__pm17/inject?row=${row}&count=1`)

// ---- Postmill ----
let pm = null
async function openPostmill() {
  const popup = ctx.waitForEvent('page')
  await host.click('#open-postmill')
  pm = await popup
  await pm.waitForLoadState('networkidle')
  await pm.setViewportSize({ width: 1440, height: 900 })
  await pm.waitForTimeout(1500)
  // New Instagram Post design with a {{business_name}} text element (the dialog needs a design to open from).
  await pm.getByText('New Photo', { exact: true }).click()
  await pm.locator('.z-400').getByText('Instagram Post', { exact: true }).click()
  await pm.locator('.z-400 button').filter({ hasText: /^Create/ }).last().click()
  await pm.waitForTimeout(1500)
  await pm.mouse.click(379, 269); await pm.waitForTimeout(300)
  await pm.mouse.click(700, 330); await pm.waitForTimeout(800)
  await pm.mouse.dblclick(717, 338); await pm.waitForTimeout(500)
  await pm.keyboard.press('Control+a'); await pm.keyboard.type('{{business_name}}'); await pm.waitForTimeout(300)
  await pm.mouse.click(950, 700); await pm.waitForTimeout(500)
}
const dialog = () => pm.getByRole('dialog', { name: 'Bulk Create' })
async function openBulkDialog() {
  await pm.getByText('File', { exact: true }).first().click()
  await pm.getByText(/^Bulk Create/).first().click()
  await pm.waitForTimeout(800)
  await dialog().locator('input[name=bulk-output][value=video]').check()
  await dialog().getByLabel('Master video').waitFor({ timeout: 30000 })
}
async function closeDialog() {
  const d = dialog()
  const close = d.getByRole('button', { name: /close/i })
  if (await close.count()) await close.first().click(); else await pm.keyboard.press('Escape')
  await pm.waitForTimeout(800)
  if (await d.count()) { await pm.keyboard.press('Escape'); await pm.waitForTimeout(500) }
}
const uploadCsv = async (file) => { await dialog().locator('input[type=file]').setInputFiles(file); await pm.waitForTimeout(1000) }
const countLine = async () => { const t = await dialog().innerText(); const m = /(\d+) rendered · (\d+) failed · (\d+) waiting/.exec(t); return m ? { rendered: +m[1], failed: +m[2], waiting: +m[3] } : null }
const rowLines = async () => dialog().locator('.divide-y > div').evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()))
const phaseOf = async () => { const t = await dialog().innerText(); return /Videos rendered/.test(t) ? 'finished' : /Rendering cancelled/.test(t) ? 'cancelled' : /Rendering videos one at a time/.test(t) ? 'running' : 'other' }
/** Polls the dialog and records every distinct state (the per-row progress the person sees). */
async function watch(until, { timeoutMs = 600000, label } = {}) {
  const timeline = []; let last = ''; const start = Date.now()
  for (;;) {
    let phase = 'closed', counts = null, rows = []
    try { phase = await phaseOf(); counts = await countLine(); rows = await rowLines() } catch { /* dialog re-rendering */ }
    const sig = JSON.stringify([phase, counts, rows])
    if (sig !== last) { last = sig; timeline.push({ ms: Date.now() - start, phase, counts, rows: rows.map((r) => r.replace(/^Row (\d+) · 16:9 · /, '#$1 ').slice(0, 70)) }) }
    if (await until(phase, counts, rows)) return { timeline, phase, counts, rows }
    if (Date.now() - start > timeoutMs) throw new Error(`timeout waiting in ${label}: ${last.slice(0, 300)}`)
    await sleep(350)
  }
}
const summarizeTimeline = (tl) => tl.map((t) => ({ ms: t.ms, phase: t.phase, counts: t.counts, rendering: t.rows.filter((r) => /\d+%/.test(r) && !/Open video/.test(r)).map((r) => r.slice(0, 40)) }))
const fileRows = (n) => { const lines = readFileSync(join(ASSETS, 'businesses.csv'), 'utf8').trim().split('\n'); const f = join(OUT, `businesses-${n}.csv`); writeFileSync(f, lines.slice(0, n + 1).join('\n') + '\n'); return f }
const renderEvents = async () => (await serverLog()).filter((e) => e.kind === 'render-event').map((e) => e.data)
const persistEvents = async () => (await serverLog()).filter((e) => e.kind === 'persistence-event').map((e) => e.data)

try {
  step('inputs', { csvOriginalSha256: '1ec64c9b67ef331801fb3cd5e1f3c76ffa4df6826b5c034aed36a5572c344db5', csvUploadedSha256: sha(readFileSync(join(ASSETS, 'businesses.csv'))), host: HOST, postmill: PM })
  await openPostmill()
  await openBulkDialog()
  await uploadCsv(join(ASSETS, 'businesses.csv'))
  const dlg = dialog()

  // ---- A. options UI and start ----
  const ui = {
    rowsLoaded: (await dlg.innerText()).match(/(\d+) data rows? loaded/)?.[0] ?? null,
    masters: await dlg.getByLabel('Master video').locator('option').allInnerTexts(),
    modes: await dlg.locator('input[name=bulk-video-mode]').evaluateAll((els) => els.map((e) => ({ mode: e.value, disabled: e.disabled, checked: e.checked }))),
    aspects: await dlg.locator('input[type=checkbox]').evaluateAll((els) => els.map((e) => ({ label: e.parentElement.innerText.trim(), checked: e.checked }))),
    mapping: await dlg.locator('select[aria-label^="Column for"]').evaluateAll((els) => els.map((e) => [e.getAttribute('aria-label').replace('Column for ', ''), e.value])),
    startButton: await dlg.getByRole('button', { name: /^Create \d+ videos$/ }).innerText(),
  }
  step('dialog-options', ui)
  await shot(pm, '01-dialog-options-before-start.png')
  await dlg.getByRole('button', { name: /^Create \d+ videos$/ }).click()
  const run1 = await watch(async (_p, c) => !!c && c.rendered >= CANCEL_AFTER, { label: 'first run until cancel point' })
  await shotDialog(pm, '02-mid-run-rendering.png')
  await dlg.getByRole('button', { name: 'Cancel', exact: true }).click()
  const cancelled = await watch(async (p) => p === 'cancelled', { label: 'cancel', timeoutMs: 120000 })
  await shotDialog(pm, '03-cancelled-mid-batch.png')
  step('cancel', { requestedAtRendered: run1.counts, afterCancel: cancelled.counts, rowStates: cancelled.rows.map((r) => r.replace(/^Row (\d+) · 16:9 · /, '#$1 ').slice(0, 60)), timeline: summarizeTimeline(run1.timeline).slice(-6) })

  // ---- B. start again (same rows): only the remainder renders; reload the host page mid-batch ----
  await dlg.getByRole('button', { name: 'Start another batch' }).click(); await pm.waitForTimeout(1500)
  await uploadCsv(join(ASSETS, 'businesses.csv'))
  const rendersBefore = (await renderEvents()).length
  await dlg.getByRole('button', { name: /^Create \d+ videos$/ }).click()
  const run2 = await watch(async (_p, c, rows) => !!c && c.rendered >= RELOAD_AFTER && rows.some((r) => /\d+%/.test(r) && !/Open video/.test(r)), { label: 'second run until reload point' })
  await shotDialog(pm, '04-restarted-before-host-reload.png')
  const renderingNow = run2.rows.filter((r) => /\d+%/.test(r) && !/Open video/.test(r))
  const storeBeforeReload = await hostApi(async () => (await window.__pm17.listBatches()))
  step('restart-before-reload', { counts: run2.counts, rendering: renderingNow, storeBeforeReload })
  await host.reload()
  await host.waitForFunction(() => window.__pm17 && window.__pm17.status === 'ready', null, { timeout: 240000 })
  await sleep(1500)
  await shotDialog(pm, '05-dialog-after-host-reload.png')
  const stuck = { phase: await phaseOf(), counts: await countLine(), rows: (await rowLines()).slice(-4).map((r) => r.slice(0, 60)) }
  step('after-host-reload-dialog-state', stuck)
  // What the person can do in that dead dialog: Cancel (the reloaded host no longer knows the batch).
  await dialog().getByRole('button', { name: 'Cancel', exact: true }).click().catch(() => {})
  await pm.waitForTimeout(2000)
  step('after-host-reload-cancel-click', { phase: await phaseOf(), alert: await dialog().getByRole('alert').allInnerTexts(), counts: await countLine() })
  await shotDialog(pm, '05b-dialog-after-host-reload-cancel-click.png')

  // ---- C. reopen the dialog; recovery from the batch store; one row's delivery fails (injected sink fault) -> per-row Retry ----
  await closeDialog()
  await openBulkDialog()
  await uploadCsv(join(ASSETS, 'businesses.csv'))
  await inject(FAIL_ROW)
  const rendersBeforeRecovery = (await renderEvents()).length
  await dialog().getByRole('button', { name: /^Create \d+ videos$/ }).click()
  const run3 = await watch(async (p, c) => p === 'finished' && !!c, { label: 'recovery run' })
  await shotDialog(pm, '06-recovered-after-reload-one-row-failed.png', 'bottom')
  const ev3 = (await renderEvents()).slice(rendersBeforeRecovery)
  const pe = await persistEvents()
  step('recovery-run', {
    counts: run3.counts, failedRows: run3.rows.filter((r) => /Retry|failed|saved/i.test(r)).map((r) => r.slice(0, 120)),
    renderEventsThisRun: ev3.map((e) => `${e.kind}:${e.label}`), persistenceEvents: pe.filter((e) => e.kind === 'batch-open'),
  })

  // ---- D. selective retry of the one failed row, from the dialog ----
  const retryButtons = await dialog().getByRole('button', { name: 'Retry' }).count()
  const beforeRetry = (await renderEvents()).length
  await dialog().getByRole('button', { name: 'Retry' }).first().click()
  const run4 = await watch(async (p, c) => p === 'finished' && !!c && c.failed === 0, { label: 'retry' })
  await shotDialog(pm, '07a-final-10-rendered-rows-1-7.png', 'top'); await shotDialog(pm, '07b-final-10-rendered-rows-4-10.png', 'bottom')
  const retryEvents = (await renderEvents()).slice(beforeRetry)
  step('selective-retry', { retryButtonsShown: retryButtons, counts: run4.counts, renderEventsAfterRetryClick: retryEvents.map((e) => `${e.kind}:${e.label}`) })

  // ---- E. open/download links from the dialog ----
  const links = await dialog().locator('a:has-text("Open video")').evaluateAll((els) => els.map((a) => ({ href: a.href, row: a.closest('div').innerText.replace(/\s+/g, ' ').slice(0, 60) })))
  step('dialog-links', { count: links.length, sample: links.slice(0, 2), targets: await dialog().locator('a:has-text("Open video")').evaluateAll((els) => els.map((a) => a.target)).then((t) => [...new Set(t)]) })
  const [viewer] = await Promise.all([ctx.waitForEvent('page'), dialog().locator('a:has-text("Open video")').nth(2).click()])
  await viewer.waitForLoadState('load'); await viewer.waitForTimeout(1500)
  const vInfo = await viewer.evaluate(() => { const v = document.querySelector('video'); return v ? { duration: v.duration, w: v.videoWidth, h: v.videoHeight, readyState: v.readyState } : null })
  await viewer.screenshot({ path: join(EVID, 'screenshots', '08-open-video-link-opens-playable-video.png') }); log('screenshot 08')
  step('open-link-in-browser', { url: viewer.url().replace(/.*\/__sink\//, '/__sink/'), video: vInfo })
  await viewer.close()
  mkdirSync(join(OUT, 'mp4', '16x9'), { recursive: true })
  for (const l of links) {
    const row = Number(/Row (\d+)/.exec(l.row)?.[1])
    const resp = await ctx.request.get(l.href)
    const buf = await resp.body()
    const name = `row${String(row).padStart(2, '0')}-16x9.mp4`
    writeFileSync(join(OUT, 'mp4', '16x9', name), buf)
    l.file = name; l.bytes = buf.length; l.sha256 = sha(buf); l.status = resp.status()
  }
  step('downloaded-16x9', links.map((l) => ({ row: l.file, status: l.status, bytes: l.bytes, sha256: l.sha256, url: l.href.replace(/.*\/__sink\//, '/__sink/') })))

  // ---- F. 9:16 for 2 rows, through the dialog ----
  await dialog().getByRole('button', { name: 'Start another batch' }).click(); await pm.waitForTimeout(1500)
  await uploadCsv(fileRows(2))
  await dialog().locator('label:has-text("16:9") input').uncheck()
  await dialog().locator('label:has-text("9:16") input').check()
  const startTxt = await dialog().getByRole('button', { name: /^Create \d+ videos$/ }).innerText()
  await shot(pm, '09-916-options.png')
  await dialog().getByRole('button', { name: /^Create \d+ videos$/ }).click()
  const run5 = await watch(async (p, c) => p === 'finished' && !!c, { label: '9:16 run' })
  await shotDialog(pm, '10-916-finished.png')
  const links916 = await dialog().locator('a:has-text("Open video")').evaluateAll((els) => els.map((a) => ({ href: a.href, row: a.closest('div').innerText.replace(/\s+/g, ' ').slice(0, 60) })))
  mkdirSync(join(OUT, 'mp4', '9x16'), { recursive: true })
  for (const l of links916) { const row = Number(/Row (\d+)/.exec(l.row)?.[1]); const buf = await (await ctx.request.get(l.href)).body(); l.file = `row${String(row).padStart(2, '0')}-9x16.mp4`; writeFileSync(join(OUT, 'mp4', '9x16', l.file), buf); l.bytes = buf.length; l.sha256 = sha(buf) }
  step('aspect-9x16', { startButton: startTxt, counts: run5.counts, rows: run5.rows.map((r) => r.slice(0, 70)), files: links916.map((l) => ({ file: l.file, bytes: l.bytes, sha256: l.sha256 })) })

  // ---- G. editability: rebuild from the persisted record, prove equality, re-render one row with changed text ----
  const batches = await hostApi(() => window.__pm17.listBatches())
  const rec = (await Promise.all(batches.map((b) => hostApi((id) => window.__pm17.loadBatch(id), b.batchId)))).find((b) => b.aspect === '16:9' && b.items.length === 10)
  const edit = await hostApi((o) => window.__pm17.editability(o), { batchId: rec.batchId, masterId: 'qa-master-16x9', rerenderRow: 4, newName: 'Pixel Perfect Print (edited)', newHeadline: 'EDITED: free proof with every print order' })
  const editedBytes = await (await ctx.request.get(`https://localhost:${HOST_PORT}/__sink/${edit.reRender.sinkName}`)).body()
  mkdirSync(join(OUT, 'mp4', 'edited'), { recursive: true }); writeFileSync(join(OUT, 'mp4', 'edited', 'row05-edited-16x9.mp4'), editedBytes)
  edit.reRender.sha256 = sha(editedBytes)
  step('editability', edit)
  step('batch-record-16x9', { batchId: rec.batchId, aspect: rec.aspect, mode: rec.mode, durationSec: rec.durationSec, items: (await hostApi((id) => window.__pm17.loadBatch(id), rec.batchId)).items.map((i) => ({ row: i.rowIndex + 1, label: i.label, status: i.status, attempts: i.attempts, interruptions: i.interruptions, renderMs: i.renderMs, bytes: i.output?.bytes, sha256: i.output?.sha256, durationSec: i.output?.durationSec, width: i.output?.width, height: i.output?.height })) })

  // ---- H. paid counters ----
  const entries = await serverLog()
  const paidInPage = await hostApi(() => window.__pm17.paid())
  step('paid-requests', {
    hostPageFetchCountAfterReload: paidInPage.count, serverLoggedPaidRequests: entries.filter((e) => e.kind === 'PAID-REQUEST').length,
    networkRequestsInWholeBrowserContext: netRequests.length, networkRequestsToPaidProviders: netRequests.filter(isPaidRequest).length,
    muapiNamedModuleFileLoads: [...new Set(netRequests.filter((u) => /muapi/i.test(u) && !isPaidRequest(u)).map((u) => u.replace(/\?.*$/, '').replace(/^https:\/\/localhost:\d+/, '')))],
    externalHostsContacted: [...new Set(netRequests.map((u) => { try { return new URL(u).host } catch { return null } }).filter((h) => h && !/^(localhost|127\.0\.0\.1)(:|$)/.test(h)))],
  })
  const finalEvents = await renderEvents()
  step('render-ms-per-successful-render', finalEvents.filter((e) => e.kind === 'render-end' && e.ok).map((e) => ({ label: e.label, aspect: e.aspect, ms: e.ms, bytes: e.bytes })))
  step('render-events-total', { renders: finalEvents.filter((e) => e.kind === 'render-end').length, cacheHits: finalEvents.filter((e) => e.kind === 'cache-hit').length, failedRenders: finalEvents.filter((e) => e.kind === 'render-end' && !e.ok).length })
  step('host-console-errors', hostErrors.slice(0, 20))
  const sinkFiles = await (await ctx.request.get(`https://localhost:${HOST_PORT}/__pm17/sink`)).json()
  writeFileSync(join(OUT, 'sink-listing.json'), JSON.stringify(sinkFiles, null, 2))
  copyFileSync(join(OUT, 'host-log.jsonl'), join(EVID, 'host-log.jsonl'))

  // ---- I. fresh browser launch on the same profile: saved outputs still readable and equal to what was delivered ----
  await ctx.close()
  ctx = await launch(); watchContext(ctx)
  const host2 = ctx.pages()[0] ?? await ctx.newPage()
  await host2.goto(HOST)
  await host2.waitForFunction(() => window.__pm17 && window.__pm17.status === 'ready', null, { timeout: 240000 })
  const store2 = await host2.evaluate(() => window.__pm17.verifyStore())
  const delivered = new Map(links.map((l) => [l.file, l.sha256]))
  const rec2 = store2.filter((s) => s.batchId === rec.batchId)
  step('store-after-browser-restart', {
    batches: [...new Set(store2.map((s) => s.batchId))].length, outputsReadable: store2.filter((s) => s.ok).length, outputsTotal: store2.length,
    batch16x9: rec2.map((s) => ({ row: s.row, ok: s.ok, sha256: s.sha256, equalsDelivered: delivered.get(`row${String(s.row).padStart(2, '0')}-16x9.mp4`) === s.sha256 })),
  })
  report.finishedAt = new Date().toISOString()
  save()
} catch (e) {
  report.error = String(e && e.stack || e)
  save()
  try { if (pm) await shot(pm, 'ERROR-postmill.png') } catch {}
  try { await shot(host, 'ERROR-host.png') } catch {}
  console.error('FAIL', e)
  process.exitCode = 1
} finally {
  try { await ctx.close() } catch {}
}
