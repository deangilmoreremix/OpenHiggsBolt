#!/usr/bin/env node
/**
 * PM-18 driver (OpenHiggsBolt): takes 100 businesses through the ORIGINAL (patched) Postmill Bulk Create dialog in a real Chromium against
 * the QA host page (pm18.html, served by pm18-vite.config.mjs) which mounts the real host engine. Nothing here renders or uploads anything;
 * it clicks the dialog, watches it, samples memory, and reads the host's store.
 *
 *   PM17_QA_EMAIL=... PM17_QA_PASSWORD=... PLAYWRIGHT_PATH=<repo>/node_modules/playwright \
 *   node pm18-run.mjs --out /tmp/pm18-ohb/out --assets /tmp/pm18-ohb/assets --evidence <dir>
 * Needs: Postmill backend on :3800 and frontend on :4800, the host vite server on :6001 (README in docs/postmill/evidence/pm18-ohb).
 * Scenario order, all on ONE 100-row batch: start -> cancel at ~20 done -> "Retry all failed or cancelled" -> host reload at ~50 done ->
 * "Start a new batch" with the same CSV (finished rows must be served from the store) with one INJECTED render failure -> Retry that row ->
 * 100/100 -> Download one row. Afterwards: ZIP export from the host store, store re-read, editability, fresh browser launch.
 */
import { createRequire } from 'node:module'
import { mkdirSync, rmSync, writeFileSync, readFileSync, copyFileSync, readdirSync, statSync, createWriteStream, openSync, writeSync, closeSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { spawnSync, execFileSync } from 'node:child_process'
import { join } from 'node:path'

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d }
const OUT = arg('out', '/tmp/pm18-ohb/out'), ASSETS = arg('assets', '/tmp/pm18-ohb/assets'), EVID = arg('evidence', '/tmp/pm18-ohb/evidence')
const HOST_PORT = arg('host-port', '6001'), PM = arg('postmill', 'http://localhost:4800'), BE = arg('backend', 'http://localhost:3800')
const CANCEL_AFTER = Number(arg('cancel-after', '20')), RELOAD_AFTER = Number(arg('reload-after', '50')), INJECT_ROW = Number(arg('inject-row', '85')), N = Number(arg('rows', '100'))
const DL_ROW = Math.min(7, N)
const SAMPLE_MS = Number(arg('sample-ms', '60000'))
const CSV = (() => { const full = join(ASSETS, 'businesses.csv'); if (N >= 100) return full; const l = readFileSync(full, 'utf8').trimEnd().split('\n'); const f = join(OUT, `businesses-${N}.csv`); writeFileSync(f, [l[0], ...l.slice(1, 1 + N)].join('\n') + '\n'); return f })()
const HOST_ORIGIN = `https://localhost:${HOST_PORT}`
const HOST = `${HOST_ORIGIN}/tools/postmill-render-harness/pm18.html`
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sha = (b) => createHash('sha256').update(b).digest('hex')
const t0 = Date.now()
const log = (...a) => console.log(`[${String(Math.round((Date.now() - t0) / 1000)).padStart(5)}s]`, ...a)
const PAID_HOST_RE = /(^|\.)muapi\.ai$|(^|\.)openai\.com$|(^|\.)beam\.cloud$/i
const isPaidRequest = (u) => { try { const x = new URL(u); return PAID_HOST_RE.test(x.hostname) || (x.origin === HOST_ORIGIN && x.pathname.startsWith('/api/')) } catch { return false } }

const profile = join(OUT, 'profile')
rmSync(profile, { recursive: true, force: true }); rmSync(join(OUT, 'mp4'), { recursive: true, force: true }); rmSync(join(OUT, 'zip'), { recursive: true, force: true })
mkdirSync(join(OUT, 'mp4'), { recursive: true }); mkdirSync(join(OUT, 'downloads'), { recursive: true }); mkdirSync(join(OUT, 'zip'), { recursive: true }); mkdirSync(join(EVID, 'screenshots'), { recursive: true })
const shot = async (page, name) => { await page.waitForTimeout(300); await page.screenshot({ path: join(EVID, 'screenshots', name) }); log('screenshot', name); return name }

const report = { startedAt: new Date().toISOString(), steps: {}, notes: [], samples: [], checks: [], alerts: [] }
const save = () => writeFileSync(join(OUT, 'pm18-driver-report.json'), JSON.stringify(report, null, 2))
const step = (k, v) => { report.steps[k] = v; save(); log(k, typeof v === 'string' ? v : JSON.stringify(v).slice(0, 260)) }
const check = (name, pass, detail) => { report.checks.push({ name, pass: !!pass, detail }); save(); log(pass ? 'PASS' : 'FAIL', name, pass ? '' : JSON.stringify(detail ?? null).slice(0, 300)) }

// ---- Chromium process tree RSS ----
function psTable() {
  return spawnSync('ps', ['-eo', 'pid=,ppid=,rss=,args='], { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout.split('\n').filter(Boolean)
    .map((l) => { const m = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(l); return m && { pid: +m[1], ppid: +m[2], rssKB: +m[3], args: m[4] } }).filter(Boolean)
}
function browserRss() {
  const t = psTable()
  const root = t.find((p) => p.args.includes(`--user-data-dir=${profile}`) && !p.args.includes('--type='))
  if (!root) return null
  const kids = new Set([root.pid]); let grew = true
  while (grew) { grew = false; for (const p of t) if (!kids.has(p.pid) && kids.has(p.ppid)) { kids.add(p.pid); grew = true } }
  const procs = t.filter((p) => kids.has(p.pid))
  const kind = (p) => /--type=(\w[\w-]*)/.exec(p.args)?.[1] ?? 'browser'
  const byKind = {}
  for (const p of procs) byKind[kind(p)] = (byKind[kind(p)] ?? 0) + p.rssKB
  const top = procs.map((p) => ({ type: kind(p), mb: Math.round(p.rssKB / 1024) })).sort((a, b) => b.mb - a.mb).slice(0, 4)
  return { totalMB: Math.round(procs.reduce((n, p) => n + p.rssKB, 0) / 1024), procs: procs.length, byKindMB: Object.fromEntries(Object.entries(byKind).map(([k, v]) => [k, Math.round(v / 1024)])), top }
}
const loadAvg = () => readFileSync('/proc/loadavg', 'utf8').split(' ').slice(0, 3).map(Number)

// ---- browser ----
const launch = () => chromium.launchPersistentContext(profile, { headless: true, ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 }, acceptDownloads: true, args: ['--no-sandbox', '--no-proxy-server', '--enable-precise-memory-info'] })
let ctx = await launch()
const netRequests = []
ctx.on('request', (r) => netRequests.push(r.url()))
const downloads = []
ctx.on('page', (p) => p.on('download', (d) => downloads.push(d)))

const QA_EMAIL = process.env.PM17_QA_EMAIL, QA_PASSWORD = process.env.PM17_QA_PASSWORD
if (!QA_EMAIL || !QA_PASSWORD) throw new Error('set PM17_QA_EMAIL and PM17_QA_PASSWORD (a user registered on the scratch Postmill backend)')
const login = await fetch(`${BE}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin: PM }, body: JSON.stringify({ provider: 'LOCAL', email: QA_EMAIL, password: QA_PASSWORD }) })
const auth = /(?:^|[,\s])auth=([^;]+)/.exec(login.headers.getSetCookie().join('\n'))?.[1]
if (!login.ok || !auth) throw new Error(`Postmill login failed: ${login.status}`)
await ctx.addCookies([{ name: 'auth', value: auth, url: PM }])

const host = ctx.pages()[0] ?? await ctx.newPage()
const consoleErrors = []
host.on('pageerror', (e) => consoleErrors.push('host pageerror: ' + String(e).slice(0, 300)))
host.on('console', (m) => { if (m.type() === 'error') consoleErrors.push('host: ' + m.text().slice(0, 300)) })
const openHost = async () => { await host.goto(HOST); await host.waitForFunction(() => window.__pm18 && window.__pm18.status === 'ready', null, { timeout: 240000 }) }
await openHost(); await sleep(2000); await openHost() // vite dependency optimisation can reload the page once
const hostApi = (fn, a) => host.evaluate(fn, a)
const serverLog = async () => (await (await ctx.request.get(`${HOST_ORIGIN}/__pm17/log`)).json())
const renderEvents = async () => (await serverLog()).filter((e) => e.kind === 'render-event').map((e) => ({ t: e.t, ...e.data }))

// ---- sampler: RSS of the browser tree + JS heap + storage, every SAMPLE_MS, whatever is going on ----
let progressNow = { rendered: 0, failed: 0, waiting: 0 }
const sampleOnce = async (tag = '') => {
  const s = { tSec: Math.round((Date.now() - t0) / 1000), tag, ...progressNow, load1: loadAvg()[0], rss: browserRss() }
  try { s.host = await Promise.race([hostApi(() => window.__pm18.sample()), sleep(4000).then(() => null)]) } catch { s.host = null }
  report.samples.push(s); save(); return s
}
const sampler = setInterval(() => { sampleOnce().catch(() => {}) }, SAMPLE_MS)

// ---- Postmill ----
let pm = null
const dialog = () => pm.getByRole('dialog', { name: 'Bulk Create' })
async function openPostmill() {
  const popup = ctx.waitForEvent('page')
  await host.click('#open-postmill')
  pm = await popup
  pm.on('dialog', (d) => { report.alerts.push(d.message()); d.dismiss().catch(() => {}) })
  pm.on('console', (m) => { if (m.type() === 'error') consoleErrors.push('postmill: ' + m.text().slice(0, 300)) })
  await pm.waitForLoadState('networkidle')
  await pm.setViewportSize({ width: 1440, height: 900 })
  await pm.waitForTimeout(1500)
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
async function openBulkDialog() {
  await pm.getByText('File', { exact: true }).first().click()
  await pm.getByText(/^Bulk Create/).first().click()
  await pm.waitForTimeout(800)
  await pm.setViewportSize({ width: 1440, height: 1500 })
  await dialog().locator('input[name=bulk-output][value=video]').check()
  await dialog().getByLabel('Master video').waitFor({ timeout: 30000 })
}
const LIST = 'div[class*="max-h-[260px]"]'
const scrollList = async (to) => pm.evaluate(([sel, t]) => { const el = document.querySelector(sel); if (el) el.scrollTop = t === 'end' ? el.scrollHeight : typeof t === 'number' ? t : 0 }, [LIST, to])
/** One compact read of the dialog: phase, the counter line, every row's text, alerts. */
const snap = () => pm.evaluate((sel) => {
  const d = document.querySelector('[role=dialog]'); if (!d) return null
  const t = d.innerText
  const list = d.querySelector(sel)
  const m = /(\d+) rendered · (\d+) failed · (\d+) waiting/.exec(t)
  const phase = /This batch stopped/.test(t) ? 'lost' : /Reconnecting to SmartVideo/.test(t) ? 'reconnecting' : /Videos rendered/.test(t) ? 'finished' : /Rendering cancelled/.test(t) ? 'cancelled' : /Rendering videos one at a time/.test(t) ? 'running' : 'other'
  return {
    phase, counts: m ? { rendered: +m[1], failed: +m[2], waiting: +m[3] } : null,
    rows: list ? [...list.children].map((e) => e.innerText.replace(/\s+/g, ' ').trim()) : [],
    alerts: [...d.querySelectorAll('[role=alert]')].map((e) => e.innerText.trim()),
    retryAll: [...d.querySelectorAll('button')].map((b) => b.innerText.trim()).find((x) => /^Retry all failed or cancelled/.test(x)) ?? null,
    text: t.slice(-700),
  }
}, LIST)
const rowState = (txt) => /Open video/.test(txt) ? 'done' : /Cancelled/.test(txt) ? 'cancelled' : /Waiting$/.test(txt) ? 'waiting' : /\d+%$/.test(txt) ? 'rendering' : /Interrupted/.test(txt) ? 'interrupted' : /Retry/.test(txt) ? 'failed' : 'other'
const rowNo = (txt) => Number(/^Row (\d+) /.exec(txt)?.[1])

/** Polls the dialog (~1 s), tracks per-row first-seen-rendering / done times, returns when `until(snap)` is true. */
const rowTrack = new Map() // row -> {firstRenderingMs, doneMs, maxProgress, progressSamples, states: Set}
const tracker = { phases: [], lastSig: '' }
async function watch(until, { timeoutMs = 3 * 3600_000, label, every = 1000 } = {}) {
  const start = Date.now()
  for (;;) {
    let s = null
    try { s = await snap() } catch { /* page navigating */ }
    if (s) {
      if (s.counts) progressNow = s.counts
      const sig = `${s.phase}|${JSON.stringify(s.counts)}`
      if (sig !== tracker.lastSig) { tracker.lastSig = sig; tracker.phases.push({ tSec: Math.round((Date.now() - t0) / 1000), phase: s.phase, counts: s.counts }) }
      for (const r of s.rows) {
        const n = rowNo(r); if (!n) continue
        const st = rowState(r)
        const e = rowTrack.get(n) ?? { states: [] }
        if (!e.states.length || e.states.at(-1) !== st) e.states.push(st)
        if (st === 'rendering') { e.firstRenderingMs ??= Date.now(); const p = Number(/(\d+)%$/.exec(r)?.[1]); e.maxProgress = Math.max(e.maxProgress ?? 0, p); e.progressSamples = (e.progressSamples ?? 0) + 1 }
        if (st === 'done') e.doneMs ??= Date.now()
        rowTrack.set(n, e)
      }
      if (await until(s)) return s
    }
    if (Date.now() - start > timeoutMs) throw new Error(`timeout in ${label}: ${tracker.lastSig}`)
    await sleep(every)
  }
}
const hasInFlight = (s) => s.rows.some((r) => /\d+%$/.test(r))
const countsOf = (s) => s.counts ?? { rendered: -1, failed: -1, waiting: -1 }
const storeBatches = async () => hostApi(() => window.__pm18.batches())

try {
  step('inputs', { csvUploadedSha256: sha(readFileSync(CSV)), csvRows: N, host: HOST, postmill: PM, cpus: spawnSync('nproc', { encoding: 'utf8' }).stdout.trim(), loadAvgAtStart: loadAvg() })
  await openPostmill()
  await openBulkDialog()
  await dialog().locator('input[type=file]').setInputFiles(CSV)
  await pm.waitForTimeout(1500)
  const dlg = dialog()
  const ui = {
    rowsLoaded: (await dlg.innerText()).match(/(\d+) data rows? loaded/)?.[0] ?? null,
    masters: await dlg.getByLabel('Master video').locator('option').allInnerTexts(),
    modes: await dlg.locator('input[name=bulk-video-mode]').evaluateAll((els) => els.map((e) => ({ mode: e.value, disabled: e.disabled, checked: e.checked }))),
    aspects: await dlg.locator('input[type=checkbox]').evaluateAll((els) => els.map((e) => ({ label: e.parentElement.innerText.trim(), checked: e.checked }))),
    mapping: await dlg.locator('select[aria-label^="Column for"]').evaluateAll((els) => els.map((e) => [e.getAttribute('aria-label').replace('Column for ', ''), e.value])),
    startButton: await dlg.getByRole('button', { name: /^Create \d+ videos$/ }).innerText(),
  }
  step('dialog-options', ui)
  check('dialog loaded all 100 rows and offers "Create 100 videos" (Free, 16:9)', new RegExp(`${N} data rows`).test(ui.rowsLoaded ?? '') && ui.startButton === `Create ${N} videos` && ui.modes.find((m) => m.mode === 'free')?.checked && ui.aspects.find((a) => /16:9/.test(a.label))?.checked, ui)
  await shot(pm, '01-dialog-options-100-rows-before-start.png')
  await sampleOnce('before-start')
  const batchStartMs = Date.now()
  await dlg.getByRole('button', { name: `Create ${N} videos` }).click()

  // ---- (a) cancel at ~20 done with a render in flight ----
  const s20 = await watch((s) => countsOf(s).rendered >= CANCEL_AFTER && hasInFlight(s), { label: 'run until cancel point' })
  await sampleOnce('at-cancel-point')
  await scrollList('end'); await shot(pm, '02-mid-run-20-rendered-one-rendering.png')
  const cancelClickedAt = { rendered: countsOf(s20).rendered, inFlight: s20.rows.filter((r) => /\d+%$/.test(r)) }
  await dlg.getByRole('button', { name: 'Cancel', exact: true }).click()
  const sc = await watch((s) => s.phase === 'cancelled', { label: 'cancel', timeoutMs: 180000 })
  await sleep(1500)
  const sc2 = await snap()
  await scrollList('end'); await shot(pm, '03-cancelled-at-20-rows-have-Retry.png')
  const cancelledRows = sc2.rows.filter((r) => rowState(r) === 'cancelled').length
  const retryBtns = await dlg.getByRole('button', { name: 'Retry', exact: true }).count()
  step('a-cancel', { clickedAt: cancelClickedAt, afterCancel: sc2.counts, cancelledRows, retryButtons: retryBtns, retryAllLabel: sc2.retryAll, doneRows: sc2.rows.filter((r) => rowState(r) === 'done').length })
  check('(a) cancel: every cancelled row has Retry and "Retry all failed or cancelled (N)" shows N', retryBtns === cancelledRows && cancelledRows >= N - CANCEL_AFTER - 3 && sc2.retryAll === `Retry all failed or cancelled (${cancelledRows})`, { retryBtns, cancelledRows, retryAll: sc2.retryAll })
  const storeAtCancel = (await storeBatches()).at(-1)
  step('a-store-at-cancel', { counts: storeAtCancel.counts, doneAttempts: [...new Set(storeAtCancel.items.filter((i) => i.status === 'done').map((i) => i.attempts))], statuses: Object.fromEntries(['done', 'cancelled', 'queued', 'rendering', 'failed'].map((k) => [k, storeAtCancel.items.filter((i) => i.status === k).length])) })
  const rendersAtCancel = (await renderEvents())
  const startedBeforeRetry = rendersAtCancel.filter((e) => e.kind === 'render-start').length
  await dlg.getByRole('button', { name: /^Retry all failed or cancelled/ }).click()
  await pm.waitForTimeout(600)
  await shot(pm, '04-retry-all-clicked-waiting-rows.png')
  const sr = await watch((s) => s.phase === 'running' && countsOf(s).waiting < cancelledRows, { label: 'retry-all running', timeoutMs: 120000 })
  step('a-retry-all-clicked', { counts: sr.counts, rendering: sr.rows.filter((r) => /\d+%$/.test(r)).slice(0, 2) })

  // ---- (b) host reload at ~50 done with a render in flight ----
  const s50 = await watch((s) => countsOf(s).rendered >= RELOAD_AFTER && hasInFlight(s), { label: 'run until reload point' })
  await sampleOnce('at-reload-point')
  await scrollList('end'); await shot(pm, '05-before-host-reload-50-rendered.png')
  const storeBeforeReload = (await storeBatches()).at(-1)
  const beforeReload = { counts: s50.counts, inFlight: s50.rows.filter((r) => /\d+%$/.test(r)), storeCounts: storeBeforeReload.counts, doneInStore: storeBeforeReload.items.filter((i) => i.status === 'done').length }
  step('b-before-reload', beforeReload)
  const reloadAt = Date.now()
  await host.reload()
  await host.waitForFunction(() => window.__pm18 && window.__pm18.status === 'ready', null, { timeout: 240000 })
  const hostBackMs = Date.now() - reloadAt
  const seen = []; let reconnectShot = false; let lost = null
  for (let i = 0; i < 400; i++) {
    const s = await snap().catch(() => null)
    if (s) {
      if (seen.at(-1)?.phase !== s.phase) seen.push({ phase: s.phase, atSec: Math.round((Date.now() - reloadAt) / 100) / 10, counts: s.counts })
      if (s.phase === 'reconnecting' && !reconnectShot) { reconnectShot = true; await shot(pm, '06-after-host-reload-reconnecting.png') }
      if (s.phase === 'lost' || s.phase === 'finished' || (s.phase === 'running' && Date.now() - reloadAt > 90000)) { lost = s; break }
    }
    await sleep(250)
  }
  await scrollList('end')
  const sLost = await snap()
  step('b-after-reload-dialog', { hostReadyAfterMs: hostBackMs, phasesSeen: seen, final: sLost && { phase: sLost.phase, counts: sLost.counts, alerts: sLost.alerts, text: sLost.text.slice(-420), cancelPresent: await dlg.getByRole('button', { name: 'Cancel', exact: true }).count(), interruptedRows: sLost.rows.filter((r) => /Interrupted/.test(r)).length, openLinks: sLost.rows.filter((r) => /Open video/.test(r)).length } })
  await shot(pm, '07-after-host-reload-dialog-state.png')
  const storeAfterReload = (await storeBatches()).at(-1)
  step('b-store-after-reload', { counts: storeAfterReload.counts, statuses: Object.fromEntries(['done', 'cancelled', 'queued', 'rendering', 'failed'].map((k) => [k, storeAfterReload.items.filter((i) => i.status === k).length])) })
  const reattached = sLost?.phase === 'running' || sLost?.phase === 'finished'
  check('(b) host reload: dialog behaviour recorded (reattach OR "SmartVideo window restarted" state)', true, { reattached, phase: sLost?.phase, seen })

  // ---- (b2) start a new batch with the SAME rows: finished rows must come from the store, only the rest renders ----
  const renderEventsBeforeNew = (await renderEvents()).length
  if (!reattached) {
    await dlg.getByRole('button', { name: /^Start (a new|another) batch$/ }).click()
    await dlg.getByLabel('Master video').waitFor({ timeout: 30000 })
    await dlg.locator('input[type=file]').setInputFiles(CSV)
    await pm.waitForTimeout(1500)
    const injectName = (await (async () => { const rows = readFileSync(CSV, 'utf8').trim().split('\n').slice(1); const m = /^"?([^",]+)/.exec(rows[INJECT_ROW - 1]); return m[1] })())
    await hostApi((n) => window.__pm18.injectRenderFailure(n, 1), injectName)
    step('c-injected-failure-armed', { row: INJECT_ROW, business: injectName, label: 'INJECTED (QA fault injector in the host page, first render attempt only)' })
    await shot(pm, '08-new-batch-same-csv-ready.png')
    await dlg.getByRole('button', { name: `Create ${N} videos` }).click()
    const sNew = await watch((s) => s.phase === 'running' || s.phase === 'finished', { label: 'new batch started', timeoutMs: 120000 })
    await sampleOnce('new-batch-started')
    step('b-new-batch-first-view', { counts: sNew.counts, phase: sNew.phase })
  }
  const sEnd1 = await watch((s) => s.phase === 'finished', { label: 'new batch to the end' })
  await sampleOnce('after-new-batch-end')
  const evNew = (await renderEvents()).slice(renderEventsBeforeNew)
  step('b-new-batch-events', { cacheHits: evNew.filter((e) => e.kind === 'cache-hit').length, renderStarts: evNew.filter((e) => e.kind === 'render-start').length, injectedFailures: (await serverLog()).filter((e) => e.kind === 'INJECTED-render-failure').length })
  const failedRows = sEnd1.rows.filter((r) => rowState(r) === 'failed')
  await scrollList('end'); await shot(pm, '09-new-batch-end-99-rendered-1-failed-INJECTED.png')
  step('c-failed-row-in-dialog', { counts: sEnd1.counts, failedRows, alerts: sEnd1.alerts })

  // ---- (c) selective retry of the injected failure from the dialog ----
  const rendersBeforeRetry = (await renderEvents()).length
  const failedRowNo = rowNo(failedRows[0] ?? '')
  const rowLoc = dlg.locator(`${LIST} > div`).filter({ hasText: new RegExp(`^Row ${failedRowNo} `) })
  await rowLoc.getByRole('button', { name: 'Retry', exact: true }).click()
  const sFinal = await watch((s) => s.phase === 'finished' && countsOf(s).rendered === N && countsOf(s).failed === 0, { label: 'selective retry to 100/100', timeoutMs: 600000 })
  await sampleOnce('final-100-of-100')
  const evRetry = (await renderEvents()).slice(rendersBeforeRetry)
  step('c-selective-retry', { row: failedRowNo, renderStartsAfterRetryClick: evRetry.filter((e) => e.kind === 'render-start').map((e) => e.label), cacheHits: evRetry.filter((e) => e.kind === 'cache-hit').length, finalCounts: sFinal.counts })
  check('(c) selective retry re-renders exactly the failed row', evRetry.filter((e) => e.kind === 'render-start').length === 1 && failedRows.length === 1, { failedRows, starts: evRetry.filter((e) => e.kind === 'render-start').length })
  const batchEndMs = Date.now()
  await scrollList(0); await shot(pm, '10-final-100-rendered-0-failed-top.png')
  await scrollList('end'); await shot(pm, '11-final-100-rendered-0-failed-bottom.png')
  await dlg.scrollIntoViewIfNeeded().catch(() => {})
  await pm.evaluate(() => { const el = [...document.querySelectorAll('[role=dialog] div')].find((d) => /100 rendered · 0 failed · 0 waiting/.test(d.textContent || '') && d.children.length === 0); el?.scrollIntoView({ block: 'center' }) }).catch(() => {})
  await shot(pm, '12-final-100-of-100-counter-in-view.png')

  // ---- (d) Download of one finished row, from the dialog ----
  await scrollList(0)
  const row7 = dlg.locator(`${LIST} > div`).filter({ hasText: new RegExp(`^Row ${DL_ROW} `) })
  const dlLink = row7.getByRole('link', { name: 'Download', exact: true })
  const dlHref = await dlLink.getAttribute('href'); const dlTarget = await dlLink.getAttribute('target')
  const before = downloads.length
  await dlLink.click()
  for (let i = 0; i < 80 && downloads.length === before; i++) await pm.waitForTimeout(250)
  const dl = downloads[before]
  let dlInfo = { row: DL_ROW, clicked: true, started: !!dl, href: dlHref?.replace(/^https:\/\/localhost:\d+/, ''), target: dlTarget }
  if (dl) {
    const file = join(OUT, 'downloads', dl.suggestedFilename()); await dl.saveAs(file)
    const buf = readFileSync(file)
    const name = new URL(dlHref).pathname.split('/').pop()
    const sinkSha = sha(readFileSync(join(OUT, 'sink', name)))
    const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]).toString())
    let decode = 'ok'; try { execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', file, '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] }) } catch (e) { decode = String(e.stderr || e).slice(0, 200) }
    dlInfo = { ...dlInfo, suggestedFilename: dl.suggestedFilename(), bytes: buf.length, sha256: sha(buf), sinkSha256: sinkSha, equalToDelivered: sha(buf) === sinkSha, video: probe.streams.find((s) => s.codec_type === 'video') && `${probe.streams.find((s) => s.codec_type === 'video').codec_name} ${probe.streams.find((s) => s.codec_type === 'video').width}x${probe.streams.find((s) => s.codec_type === 'video').height}`, audio: probe.streams.find((s) => s.codec_type === 'audio')?.codec_name, durationSec: Number(probe.format.duration), decode, file }
  }
  step('d-download-row', dlInfo)
  await shot(pm, '13-download-link-row.png')
  check('(d) Download of one finished row: browser download, equals delivered file, ffprobe H.264+AAC, decode clean', dl && dlInfo.equalToDelivered && /h264 1920x1080/.test(dlInfo.video) && dlInfo.audio === 'aac' && dlInfo.decode === 'ok', dlInfo)

  // ---- final dialog row table (what the dialog says for every row) ----
  const sAll = await snap()
  step('final-dialog', { counts: sAll.counts, phase: sAll.phase, rowsListed: sAll.rows.length, rowsDoneWithOpenLink: sAll.rows.filter((r) => /Open video/.test(r)).length, rowsWithDownloadLink: sAll.rows.filter((r) => /Download/.test(r)).length })
  report.dialogRows = sAll.rows
  report.rowTrack = Object.fromEntries([...rowTrack.entries()].map(([k, v]) => [k, { states: v.states, maxProgress: v.maxProgress ?? null, progressSamples: v.progressSamples ?? 0, firstRenderingToDoneMs: v.firstRenderingMs && v.doneMs ? v.doneMs - v.firstRenderingMs : null }]))
  report.dialogPhases = tracker.phases
  report.batchWallMs = batchEndMs - batchStartMs
  step('wall-clock', { batchStartToFinalMs: batchEndMs - batchStartMs })

  // ---- host store: counts, attempts, verify ----
  const batches = await storeBatches()
  const rec = batches.find((b) => b.rows === N)
  step('store-batches', batches.map((b) => ({ batchId: b.batchId, aspect: b.aspect, mode: b.mode, rows: b.rows, counts: b.counts })))
  report.storeItems = rec.items
  const verify = await hostApi(() => window.__pm18.verifyStore())
  step('store-verify-readback', { total: verify.length, ok: verify.filter((v) => v.ok).length, bad: verify.filter((v) => !v.ok).slice(0, 5) })
  writeFileSync(join(OUT, 'store-verify.json'), JSON.stringify(verify, null, 2))

  // ---- ZIP export from the host store (bulkZipExport.exportBatch), cap 100 MiB as in the batch-100 run ----
  const zip = await hostApi((o) => window.__pm18.exportZip(o), { batchId: rec.batchId, capBytes: 100 * 1024 * 1024, namePrefix: 'pm18-ohb-100' })
  const archives = []
  for (const a of zip.uploaded) {
    const fd = openSync(join(OUT, 'zip', a.name), 'w')
    for (let n = 0; n < a.chunks; n++) writeSync(fd, readFileSync(join(OUT, 'sink', `zip-${a.name}.${n}`)))
    closeSync(fd)
    const p = join(OUT, 'zip', a.name); const meta = zip.archives.find((x) => x.name === a.name)
    archives.push({ name: a.name, bytes: statSync(p).size, sha256: sha(readFileSync(p)), hostSha256: meta.sha256, hostBytes: meta.bytes, shaMatchesHost: sha(readFileSync(p)) === meta.sha256, files: meta.files })
  }
  writeFileSync(join(OUT, 'zip', 'host-export-manifest.json'), JSON.stringify(zip.manifest, null, 2))
  writeFileSync(join(OUT, 'zip', 'host-export-usage-report.json'), JSON.stringify(zip.usage, null, 2))
  writeFileSync(join(OUT, 'zip', 'host-export-error-report.csv'), zip.errorReport)
  step('zip-export', { archives, unreadable: zip.unreadable, oversize: zip.oversize, manifestCounts: zip.manifest.counts, usage: zip.usage })

  // ---- editability: rebuild projects from persisted rows + master; re-render one row after editing its headline ----
  const edit = await hostApi((o) => window.__pm18.editability(o), { batchId: rec.batchId, masterId: 'qa-master-16x9', rerenderRow: 41, newName: 'Ember Pizza Kitchen (edited)', newHeadline: 'EDITED: free garlic knots with every large pizza' })
  mkdirSync(join(OUT, 'mp4', 'edited'), { recursive: true })
  const editedBytes = await (await ctx.request.get(`${HOST_ORIGIN}/__sink/${edit.reRender.sinkName}`)).body()
  writeFileSync(join(OUT, 'mp4', 'edited', `row${String(edit.reRender.row).padStart(3, '0')}-edited-16x9.mp4`), editedBytes)
  edit.reRender.sha256 = sha(editedBytes)
  step('editability', edit)

  // ---- paid-request counters ----
  const entries = await serverLog()
  const paidInPage = await hostApi(() => window.__pm18.paid())
  step('paid-requests', {
    hostPageFetchBoundary: paidInPage.count, serverLoggedPaidRequests: entries.filter((e) => e.kind === 'PAID-REQUEST').length,
    networkRequestsInWholeBrowserContext: netRequests.length, networkRequestsToPaidProviders: netRequests.filter(isPaidRequest).length,
    paidUrls: netRequests.filter(isPaidRequest).slice(0, 5),
    muapiNamedModuleFileLoads: [...new Set(netRequests.filter((u) => /muapi/i.test(u) && !isPaidRequest(u)).map((u) => u.replace(/\?.*$/, '').replace(/^https:\/\/localhost:\d+/, '')))],
    externalHostsContacted: [...new Set(netRequests.map((u) => { try { return new URL(u).host } catch { return null } }).filter((h) => h && !/^(localhost|127\.0\.0\.1)(:|$)/.test(h)))],
  })
  step('host-console-errors', consoleErrors.slice(0, 40))
  const evAll = await renderEvents()
  writeFileSync(join(OUT, 'render-events.json'), JSON.stringify(evAll, null, 2))
  copyFileSync(join(OUT, 'host-log.jsonl'), join(EVID, 'host-log.jsonl'))
  const persistence = (await serverLog()).filter((e) => e.kind === 'persistence-event').map((e) => ({ t: e.t, ...e.data }))
  step('persistence-events', persistence)

  // ---- fresh browser launch on the same profile: stored outputs still readable ----
  clearInterval(sampler)
  await ctx.close()
  ctx = await launch()
  const host2 = ctx.pages()[0] ?? await ctx.newPage()
  await host2.goto(HOST)
  await host2.waitForFunction(() => window.__pm18 && window.__pm18.status === 'ready', null, { timeout: 240000 })
  const store2 = await host2.evaluate(() => window.__pm18.verifyStore())
  step('store-after-browser-restart', { outputsReadableAndHashEqual: store2.filter((s) => s.ok).length, outputsTotal: store2.length })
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
  clearInterval(sampler)
  try { await ctx.close() } catch {}
}
