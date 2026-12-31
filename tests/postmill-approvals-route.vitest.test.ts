// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { generateKeyPairSync } from 'node:crypto'
import { createApprovalsPost, claimsHaveFeature } from '@/lib/postmill/approvalsEndpoint'
import {
  ApprovalConfigError, createApprovalServiceFromEnv, createInMemoryApprovalRows, createLocalApprovalVerifier, loadApprovalPublicKey,
} from '../services/postmill/host-core/src/server'
import { buildNativePublishContent } from '../services/postmill/muapi/src/publish/nativeContent'
import { verifyNativeApproval } from '../services/postmill/muapi/src/publish/nativeApproval'
import { buildNativeActionContent } from '../services/postmill/muapi/src/publish/nativeActionContent'
import { verifyNativeActionApproval } from '../services/postmill/muapi/src/publish/nativeActionApproval'

// Fake Clerk: a token is "valid" only if it is in this table. Nothing else about the caller is believed.
const FULL = { fea: 'u:smartvideo_full_access' }
const SESSIONS: Record<string, { userId: string; claims: Record<string, unknown>; publicMetadata?: Record<string, unknown> }> = {
  'tok-alice': { userId: 'user_alice', claims: FULL },
  'tok-bob': { userId: 'user_bob', claims: FULL },
  'tok-carol-free': { userId: 'user_carol', claims: {} },
  'tok-dave-legacy': { userId: 'user_dave', claims: {}, publicMetadata: { legacy_access: true } },
}

const { privateKey, publicKey } = generateKeyPairSync('ed25519')
const ENV = {
  POSTMILL_APPROVAL_SIGNING_KEY: (privateKey.export({ type: 'pkcs8', format: 'pem' }) as string).replace(/\n/g, '\\n'),
  POSTMILL_APPROVAL_PUBLIC_KEY: publicKey.export({ type: 'spki', format: 'pem' }) as string,
}
const POST = {
  postId: 'post-1',
  asset: { type: 'video', url: 'https://cdn.example.com/v.mp4' },
  copy: { master: 'Hello', platforms: { youtube: { title: 'T' } }, title: 'T' },
  destinations: [{ id: 'd', platform: 'youtube', accountId: '101', enabled: true }],
}
const SPEND_PLAN = { mode: 'hybrid', rows: ['a', 'b'], shared: { model: 'wan2.7-image-to-video', prompt: 'p', imageUrls: ['https://cdn.example.com/a.png'], durationSeconds: 5 } }

let now: number
let rows: ReturnType<typeof createInMemoryApprovalRows>
let host: ReturnType<typeof createApprovalServiceFromEnv>
let call: (token: string | null, body: unknown, raw?: string) => Promise<{ status: number; body: any }>

function makePost(getService: () => any) {
  let current: (typeof SESSIONS)[string] | null = null
  const POST_ = createApprovalsPost({
    getAuth: async () => ({ userId: current?.userId ?? null, claims: current?.claims ?? null }),
    getPublicMetadata: async () => current?.publicMetadata ?? null,
    getService,
  })
  return async (token: string | null, body: unknown, raw?: string) => {
    current = token ? SESSIONS[token] ?? null : null
    const res = await POST_(new Request('http://localhost/api/postmill/approvals', { method: 'POST', body: raw ?? JSON.stringify(body) }))
    return { status: res.status, body: await res.json() }
  }
}

beforeEach(() => {
  now = Date.parse('2026-12-16T12:00:00Z')
  rows = createInMemoryApprovalRows()
  host = createApprovalServiceFromEnv(ENV, { rows, now: () => now })
  call = makePost(() => host.service)
})

describe('POST /api/postmill/approvals: Clerk and entitlement', () => {
  it('rejects a missing or unknown session', async () => {
    expect((await call(null, { action: 'approve_publish', content: POST })).status).toBe(401)
    expect((await call('forged', { action: 'approve_publish', content: POST })).status).toBe(401)
    expect(rows.rows.size).toBe(0)
  })
  it('403 without the Postmill entitlement (nothing signed); legacy access in public metadata is accepted', async () => {
    expect((await call('tok-carol-free', { action: 'approve_publish', content: POST })).status).toBe(403)
    expect(rows.rows.size).toBe(0)
    expect((await call('tok-dave-legacy', { action: 'approve_publish', content: POST })).status).toBe(200)
    expect(claimsHaveFeature(FULL)).toBe(true)
    expect(claimsHaveFeature({ fea: 'u:other' })).toBe(false)
  })
  it('503 and nothing signed when the signing key / database are not configured (fail closed)', async () => {
    const closed = makePost(() => createApprovalServiceFromEnv({}, {}))
    const res = await closed('tok-alice', { action: 'approve_publish', content: POST })
    expect(res.status).toBe(503)
    expect(res.body.error.code).toBe('not_configured')
    expect(() => createApprovalServiceFromEnv({}, {})).toThrow(ApprovalConfigError)
  })
  it('503 (nothing approved) when the database fails mid-request, without leaking the error', async () => {
    const broken = { insert: async () => { throw new Error('db down SECRET'); }, get: async () => null, markUsed: async () => false }
    const h2 = createApprovalServiceFromEnv(ENV, { rows: broken as any, now: () => now })
    const res = await makePost(() => h2.service)('tok-alice', { action: 'approve_publish', content: POST })
    expect(res.status).toBe(503)
    expect(JSON.stringify(res.body)).not.toMatch(/db down|SECRET/)
  })
  it('rejects a body that is not a JSON object', async () => {
    expect((await call('tok-alice', null, 'not json')).status).toBe(400)
    expect((await call('tok-alice', null, '[1,2]')).status).toBe(400)
  })
})

describe('POST /api/postmill/approvals: publish round trip', () => {
  it('issues a signed approval for the authenticated user that the muapi layer can verify; redeem works once', async () => {
    const r = await call('tok-alice', { action: 'approve_publish', content: POST, approvedBy: 'user_bob' })
    expect(r.status).toBe(200)
    const a = r.body.approval
    expect(a).toMatchObject({ approvedBy: 'user_alice', action: 'publish_now', platforms: ['youtube'] })
    const verify = createLocalApprovalVerifier({ publicKey: loadApprovalPublicKey(ENV)!, store: host.store, now: () => now })
    expect(await verify(a)).toBe(true)
    expect(await verify({ ...a, contentHash: 'a'.repeat(64) })).toBe(false)
    expect((await call('tok-alice', { action: 'redeem', kind: 'publish', document: a })).status).toBe(200)
    // Replay: single use.
    expect((await call('tok-alice', { action: 'redeem', kind: 'publish', document: a })).body.error.code).toBe('approval_not_redeemable')
  })
  it('wrong user cannot redeem someone else approval, and the owner still can', async () => {
    const a = (await call('tok-alice', { action: 'approve_publish', content: POST })).body.approval
    expect((await call('tok-bob', { action: 'redeem', kind: 'publish', document: a })).status).toBe(403)
    expect((await call('tok-alice', { action: 'redeem', kind: 'publish', document: a })).status).toBe(200)
  })
  it('rejects a tampered content hash and expires after the window', async () => {
    const bad = await call('tok-alice', { action: 'approve_publish', content: POST, contentHash: '0'.repeat(64) })
    expect(bad.status).toBe(409)
    expect(bad.body.error.code).toBe('content_hash_mismatch')
    const a = (await call('tok-alice', { action: 'approve_publish', content: POST, ttlMinutes: 5 })).body.approval
    now += 6 * 60_000
    expect((await call('tok-alice', { action: 'redeem', kind: 'publish', document: a })).status).toBe(409)
  })
  it('a document edited after signing (other media) cannot be redeemed', async () => {
    const a = (await call('tok-alice', { action: 'approve_publish', content: POST })).body.approval
    const forged = { ...a, contentHash: 'b'.repeat(64) }
    expect((await call('tok-alice', { action: 'redeem', kind: 'publish', document: forged })).status).not.toBe(200)
    expect((await call('tok-alice', { action: 'redeem', kind: 'publish', document: a })).status).toBe(200)
  })
  it('refuses a lifetime over one hour and any schedule / calendar field', async () => {
    expect((await call('tok-alice', { action: 'approve_publish', content: POST, ttlMinutes: 90 })).status).toBe(400)
    const sched = await call('tok-alice', { action: 'approve_publish', content: { ...POST, scheduledAt: '2027-01-01T00:00:00Z' } })
    expect(sched.body.error.code).toBe('scheduled_publish_refused')
  })
})

describe('POST /api/postmill/approvals: spend', () => {
  it('ignores any client-supplied cost; price, jobs and planHash come from the server planner', async () => {
    const r = await call('tok-alice', { action: 'approve_spend', plan: { ...SPEND_PLAN, costUsd: 0.0001 }, costUsd: 0.0001, estimateUsd: 0, maxJobs: 99, totalUsd: 0 })
    expect(r.status).toBe(200)
    expect(r.body.authorization).toMatchObject({ approvedBy: 'user_alice', maxJobs: 1, maxSpendUsd: 0.1 })
    expect(r.body.plan.cost).toEqual({ status: 'known', totalUsd: 0.1 })
    const low = await call('tok-alice', { action: 'approve_spend', plan: SPEND_PLAN, maxSpendUsd: 0.01 })
    expect(low.body.error.code).toBe('cap_below_estimate')
  })
  it('flags unknown prices in the preview and refuses to approve them silently', async () => {
    const unpriced = { mode: 'hybrid', rows: ['a'], shared: { model: 'bytedance-seedream-v3', prompt: 'x' } }
    const prev = await call('tok-alice', { action: 'preview_spend', plan: unpriced })
    expect(prev.body.plan.cost.status).toBe('unknown')
    expect((await call('tok-alice', { action: 'approve_spend', plan: unpriced, maxSpendUsd: 5 })).body.error.code).toBe('unpriced_not_accepted')
  })
})

describe('app/api/postmill/approvals/route.ts', () => {
  it('is the real Clerk route: without a Clerk session it answers 401 and signs nothing', async () => {
    vi.resetModules()
    vi.doMock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: null, sessionClaims: null }), currentUser: async () => null }))
    const route = await import('../app/api/postmill/approvals/route')
    const res = await route.POST(new Request('http://localhost/api/postmill/approvals', { method: 'POST', body: JSON.stringify({ action: 'approve_publish', content: POST }) }))
    expect(res.status).toBe(401)
    expect(Object.keys(route).sort()).toEqual(['POST', 'dynamic', 'runtime'])
    vi.doUnmock('@clerk/nextjs/server')
  })
  it('signed in but with no signing key configured: 503 not_configured', async () => {
    vi.resetModules()
    vi.doMock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: 'user_alice', sessionClaims: FULL }), currentUser: async () => null }))
    const saved = { k: process.env.POSTMILL_APPROVAL_SIGNING_KEY }
    delete process.env.POSTMILL_APPROVAL_SIGNING_KEY
    try {
      const route = await import('../app/api/postmill/approvals/route')
      const res = await route.POST(new Request('http://localhost/api/postmill/approvals', { method: 'POST', body: JSON.stringify({ action: 'approve_publish', content: POST }) }))
      expect(res.status).toBe(503)
    } finally {
      if (saved.k !== undefined) process.env.POSTMILL_APPROVAL_SIGNING_KEY = saved.k
      vi.doUnmock('@clerk/nextjs/server')
    }
  })
})

describe('POST /api/postmill/approvals: native publish (PUB-02, Bluesky)', () => {
  const RAW = { provider: 'bluesky', organizationId: 'org_1', integrationId: 'int_1', postId: 'post_1', content: '<p>Hello</p>', media: [], settings: '{"__type":"bluesky"}' }
  it('signs for the authenticated user only; the Postmill server verifier accepts it for that exact content and nobody else', async () => {
    const r = await call('tok-alice', { action: 'approve_native_publish', content: RAW, approvedBy: 'user_bob', tenantId: 'user_bob' })
    expect(r.status).toBe(200)
    const a = r.body.approval
    expect(a.approvedBy).toBe('user_alice')
    const built = buildNativePublishContent(RAW, 'user_alice')
    if (!built.ok) throw new Error('fixture')
    const exp = (over: Record<string, unknown> = {}) => ({ signedInUser: 'user_alice', organizationId: 'org_1', provider: 'bluesky', postId: 'post_1', integrationId: 'int_1', contentHash: built.contentHash, nowMs: now, publicKey, ...over })
    expect(verifyNativeApproval(a, exp()).ok).toBe(true)
    expect(verifyNativeApproval(a, exp({ signedInUser: 'user_bob' })).ok).toBe(false)
    expect(verifyNativeApproval(a, exp({ contentHash: 'a'.repeat(64) })).ok).toBe(false)
    expect(verifyNativeApproval(a, exp({ nowMs: now + 16 * 60_000 })).ok).toBe(false)
  })
  it('needs the same entitlement; free callers and signed-out callers get nothing signed', async () => {
    expect((await call('tok-carol-free', { action: 'approve_native_publish', content: RAW })).status).toBe(403)
    expect((await call(null, { action: 'approve_native_publish', content: RAW })).status).toBe(401)
    expect(rows.rows.size).toBe(0)
  })
  it('refuses other providers, schedule fields and a hash that is not the server hash', async () => {
    expect((await call('tok-alice', { action: 'approve_native_publish', content: { ...RAW, provider: 'tiktok' } })).status).toBe(422)
    expect((await call('tok-alice', { action: 'approve_native_publish', content: { ...RAW, scheduledAt: '2030-01-01T00:00:00Z' } })).status).toBe(422)
    expect((await call('tok-alice', { action: 'approve_native_publish', content: RAW, contentHash: 'b'.repeat(64) })).status).toBe(409)
    expect(rows.rows.size).toBe(0)
  })
})

describe('POST /api/postmill/approvals: native actions (PORT-FIX-02: reply, like, delete, thread)', () => {
  const DID = 'did:plc:z72i7hdynmk6r22z27h6tvur'
  const BASE = { provider: 'bluesky', organizationId: 'org_1', integrationId: 'int_1', postId: 'post_1', settings: '{}' }
  const KINDS = {
    reply: { ...BASE, targetId: `at://${DID}/app.bsky.feed.post/3kcommentaaaa`, text: 'Thanks!' },
    like: { ...BASE, targetId: `at://${DID}/app.bsky.feed.post/3kcommentaaaa`, like: true },
    delete: { ...BASE, targetId: `at://${DID}/app.bsky.feed.post/3kpublishedaa` },
    thread: { ...BASE, items: [{ id: 'post_1', content: '<p>One</p>', media: [], settings: '{}' }, { id: 'post_2', content: '<p>Two</p>', media: [], settings: '{}' }] },
  }
  for (const [kind, content] of Object.entries(KINDS)) {
    it(`${kind}: signs for the authenticated user only and the Postmill server verifier accepts it for that exact content`, async () => {
      const r = await call('tok-alice', { action: `approve_native_${kind}`, content, approvedBy: 'user_bob', tenantId: 'user_bob' })
      expect(r.status).toBe(200)
      const a = r.body.approval
      expect(a.approvedBy).toBe('user_alice')
      const built = buildNativeActionContent(kind, content, 'user_alice')
      if (!built.ok) throw new Error('fixture')
      const exp = (over = {}) => ({ signedInUser: 'user_alice', organizationId: 'org_1', provider: 'bluesky', integrationId: 'int_1', postId: 'post_1', targetId: built.content.targetId, contentHash: built.contentHash, ...(kind === 'thread' ? { itemCount: 2 } : {}), nowMs: now, publicKey, ...over })
      expect(verifyNativeActionApproval(kind, a, exp()).ok).toBe(true)
      expect(verifyNativeActionApproval(kind, a, exp({ signedInUser: 'user_bob' })).ok).toBe(false)
      expect(verifyNativeActionApproval(kind, a, exp({ contentHash: 'a'.repeat(64) })).ok).toBe(false)
      expect(verifyNativeActionApproval(kind, a, exp({ nowMs: now + 16 * 60_000 })).ok).toBe(false)
      // never as another action
      for (const other of Object.keys(KINDS).filter((k) => k !== kind)) expect(verifyNativeActionApproval(other, a, exp()).ok).toBe(false)
    })
    it(`${kind}: needs the same entitlement, refuses schedule fields, an unsupported provider and a hash that is not the server hash`, async () => {
      expect((await call('tok-carol-free', { action: `approve_native_${kind}`, content })).status).toBe(403)
      expect((await call(null, { action: `approve_native_${kind}`, content })).status).toBe(401)
      expect((await call('tok-alice', { action: `approve_native_${kind}`, content: { ...content, scheduledAt: '2030-01-01T00:00:00Z' } })).status).toBe(422)
      expect((await call('tok-alice', { action: `approve_native_${kind}`, content: { ...content, provider: 'muapi-x' } })).status).toBe(422)
      expect((await call('tok-alice', { action: `approve_native_${kind}`, content, contentHash: 'b'.repeat(64) })).status).toBe(409)
      expect(rows.rows.size).toBe(0)
    })
  }
})
