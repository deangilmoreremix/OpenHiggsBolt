#!/usr/bin/env node
/**
 * SmartVideo GO AI — production landing page canary with automatic rollback.
 *
 * Purpose:
 *   The production landing page has been taken down multiple times by CLI
 *   deploys that published a raw `.next` directory. Documentation alone does
 *   not stop that. This canary closes the loop:
 *
 *     1. Check the critical production routes.
 *     2. If they are healthy -> record the current live deploy as known-good.
 *     3. If they are broken -> walk the Netlify deploy history backwards,
 *        find the most recent deploy that actually serves the site, and
 *        roll production back to it. Then re-verify.
 *
 * It works for ANY cause of breakage (bad CLI deploy, bad GitHub push,
 * missing env vars), not just the one that started this.
 *
 * Usage:
 *   node scripts/landing-page-canary.mjs              # check + auto-rollback
 *   node scripts/landing-page-canary.mjs --check-only # report, never roll back
 *
 * Requires the Netlify CLI to be authenticated (it is used for the deploy
 * history and the rollback). No token is ever read or printed by this script.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const SITE_ID = process.env.NETLIFY_SITE_ID || '76f606a3-8546-440f-8469-33a0236a8a23'
const PROD_URL = process.env.NETLIFY_SITE_URL || 'https://go.smartvid.app'
const STATE_DIR = join(process.cwd(), 'monitoring')
const STATE_FILE = join(STATE_DIR, 'last-known-good-deploy.json')
const LOG_FILE = join(STATE_DIR, 'health-log.jsonl')
const CHECK_ONLY = process.argv.includes('--check-only')

const CRITICAL_ROUTES = [
  { label: 'Landing page /', route: '/', method: 'GET', expect: (r) => r.status === 200 && r.body.length > 1000 },
  { label: '/personalization-demo', route: '/personalization-demo', method: 'GET', expect: (r) => r.status === 200 },
  { label: '/studio', route: '/studio', method: 'GET', expect: (r) => [200, 302, 307, 308].includes(r.status) },
  {
    label: 'API /api/personalization/find-businesses',
    route: '/api/personalization/find-businesses',
    method: 'POST',
    body: JSON.stringify({ niche: 'plumber', location: 'Portland, OR' }),
    expect: (r) => r.status !== 404,
  },
  {
    label: 'API /api/personalization/discover-assets',
    route: '/api/personalization/discover-assets',
    method: 'POST',
    body: JSON.stringify({ websiteUrl: 'https://example.com' }),
    expect: (r) => r.status !== 404,
  },
  { label: 'API /api/v1/account/balance', route: '/api/v1/account/balance', method: 'GET', expect: (r) => r.status !== 404 },
]

function log(level, message, extra = {}) {
  const entry = { ts: new Date().toISOString(), level, message, ...extra }
  console.log(`[canary] ${entry.ts} ${level.toUpperCase()} ${message}`)
  try {
    if (!existsSync(STATE_DIR)) mkdirSync(STATE_DIR, { recursive: true })
    writeFileSync(LOG_FILE, JSON.stringify(entry) + '\n', { flag: 'a' })
  } catch {
    /* logging must never break the canary */
  }
}

async function fetchRoute(base, spec) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 30000)
  try {
    const res = await fetch(base + spec.route, {
      method: spec.method,
      headers: spec.body ? { 'Content-Type': 'application/json' } : undefined,
      body: spec.body,
      redirect: 'manual',
      signal: controller.signal,
    })
    const body = await res.text()
    return { status: res.status, body, ok: res.ok }
  } catch (err) {
    return { status: 0, body: '', ok: false, error: err.message }
  } finally {
    clearTimeout(timer)
  }
}

async function checkBase(base) {
  const results = []
  for (const spec of CRITICAL_ROUTES) {
    const r = await fetchRoute(base, spec)
    const pass = r.status !== 0 && spec.expect(r)
    results.push({ label: spec.label, route: spec.route, method: spec.method, status: r.status, pass })
  }
  return { base, results, healthy: results.every((r) => r.pass) }
}

function netlifyApi(method, data) {
  return execFileSync(
    'netlify',
    ['api', method, '--data', JSON.stringify(data)],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }
  )
}

function listDeploys(perPage = 25) {
  const out = netlifyApi('listSiteDeploys', { site_id: SITE_ID, per_page: perPage })
  return JSON.parse(out)
}

function readState() {
  if (!existsSync(STATE_FILE)) return null
  try {
    return JSON.parse(readFileSync(STATE_FILE, 'utf8'))
  } catch {
    return null
  }
}

function writeState(state) {
  if (!existsSync(STATE_DIR)) mkdirSync(STATE_DIR, { recursive: true })
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n')
}

function rollbackTo(deployId) {
  log('warn', `Rolling production back to deploy ${deployId}`)
  netlifyApi('rollbackSiteDeploy', { site_id: SITE_ID, deploy_id: deployId })
  log('info', `Rollback to ${deployId} requested`)
}

async function main() {
  log('info', `Canary check starting against ${PROD_URL}`)

  const current = await checkBase(PROD_URL)
  for (const r of current.results) {
    log(r.pass ? 'info' : 'error', `${r.label}: ${r.method} ${r.route} -> HTTP ${r.status}`, { pass: r.pass })
  }

  if (current.healthy) {
    const state = readState()
    let deployId = state?.deployId
    try {
      const deploys = listDeploys(5)
      deployId = deploys[0]?.id || deployId
    } catch {
      /* keep previous state */
    }
    writeState({
      deployId,
      deployUrl: PROD_URL,
      checkedAt: new Date().toISOString(),
      healthy: true,
    })
    log('info', 'Production is HEALTHY. Landing page and critical routes are serving.')
    process.exit(0)
  }

  log('error', 'Production is UNHEALTHY — the landing page or a critical route is broken.')

  if (CHECK_ONLY) {
    log('info', '--check-only set: not rolling back.')
    process.exit(1)
  }

  // ── Find the most recent deploy that actually serves the site ─────────────
  let deploys = []
  try {
    deploys = listDeploys(30)
  } catch (err) {
    log('error', `Could not list deploys: ${err.message}`)
    process.exit(1)
  }

  const candidates = deploys
    .filter((d) => d.state === 'ready' && d.deploy_url)
    .filter((d) => d.deploy_url !== PROD_URL)

  log('info', `Scanning ${candidates.length} recent deploys for a healthy one...`)

  for (const candidate of candidates) {
    const probe = await checkBase(candidate.deploy_url.replace(/^http:/, 'https:'))
    const healthy = probe.healthy
    log(healthy ? 'info' : 'warn', `  ${candidate.id} -> ${healthy ? 'HEALTHY' : 'broken'}`)
    if (healthy) {
      rollbackTo(candidate.id)
      // Give Netlify a moment to cut over before re-verifying.
      await new Promise((r) => setTimeout(r, 15000))
      const after = await checkBase(PROD_URL)
      if (after.healthy) {
        writeState({
          deployId: candidate.id,
          deployUrl: PROD_URL,
          checkedAt: new Date().toISOString(),
          healthy: true,
          rolledBackFrom: deploys[0]?.id || null,
        })
        log('info', `PRODUCTION RESTORED via rollback to ${candidate.id}`)
        process.exit(0)
      }
      log('error', 'Rollback did not restore production; continuing scan.')
    }
  }

  log('error', 'No healthy deploy found in recent history. Manual intervention required.')
  process.exit(1)
}

main().catch((err) => {
  log('error', `Canary crashed: ${err.stack || err.message}`)
  process.exit(1)
})
