/* eslint-disable @typescript-eslint/no-explicit-any */
// VO-10 campaign verification: a CONTROLLED campaign of N made-up prospects through the built Video Outreach studio (real headless Chromium) and the real Video Pages
// server code, with every external service a STAND-IN (speech, Supabase storage/rows, research worker, site screenshots, page database, page host). Nothing real is contacted.
//   CAMPAIGN_N=5|30|100 CAMPAIGN_OUT=<dir with contacts-N.json, written by discover.vt.test.ts> BASE=http://127.0.0.1:<port serving the studio build> OV_ASSETS=<dir with v.webm,logo.png>
//   npx vitest run -c scripts/e2e-outreach-vo10-campaign/vitest.config.ts campaign
import { describe, it, vi } from 'vitest'
import { createRequire } from 'node:module'
vi.hoisted(() => { (globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } })
const h0 = vi.hoisted(() => ({ db: null as any }))
vi.mock('@/lib/supabase', () => ({ createServerClient: () => h0.db }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'go.standin.test', 'x-forwarded-proto': 'https' }) }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND') }, redirect: () => { throw new Error('REDIRECT') } }))
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: null }) }))
vi.mock('@/lib/rateLimit', () => { const hits = new Map<string, number>(); return { resolveRateLimitKey: (_u: unknown, ip?: string) => ip || 'anon', rateLimit: (key: string, o: { max: number }) => { const c = (hits.get(key) || 0) + 1; hits.set(key, c); return { allowed: c <= o.max, retryAfterMs: 1000 } }, rateLimit429: () => new Response(JSON.stringify({ error: 'Too many requests' }), { status: 429 }) } })
vi.mock('../../app/p/[slug]/PublicPage', () => ({ default: () => null }))
import { makeHost } from './host'
import { renderPublic } from './public'
import { POST as eventsPost } from '../../app/api/landing-pages/[id]/events/route'
import { POST as leadPost } from '../../app/api/landing-pages/[id]/lead/route'
import { listInteractions } from '../../src/lib/landingPages/server/interactions.js'
import { USER } from './host'

const require = createRequire(import.meta.url)
const N = Number(process.env.CAMPAIGN_N || 5)
describe(`campaign of ${N}`, () => {
  it('runs the chain', async () => {
    const host = makeHost(); h0.db = host.db
    const driver = require('./driver.cjs')
    const result = await driver.run({ N, host, pub: { renderPublic }, routes: { eventsPost, leadPost, listInteractions: (pageId: string) => listInteractions(host.db, USER, pageId) } })
    if (result.failed) throw new Error(`${result.failed} assertion(s) failed; see ${result.file}`)
  })
})
