// @vitest-environment node
// The composition root (src/lib/postmill/postmillHost.ts) with this app's REAL publishOne / buildPublishPayload and MuAPI's real
// publish service, against fakes for the network only: @/lib/muapi (MuAPI itself) and the approvals endpoint (a real approval service
// over in-memory rows, reached through the real browser client). Nothing live: no MuAPI, no Clerk, no Supabase.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { generateKeyPairSync } from 'node:crypto'
import { InMemoryKeyValueStore } from '../services/postmill/muapi/src/store'
import { createApprovalClient } from '../services/postmill/host-core/src/client'
import { createApprovalServiceFromEnv, createInMemoryApprovalRows } from '../services/postmill/host-core/src/server'
import { buildPublishContent } from '../services/postmill/host-core/src/content'
import { buildPlanFromRequest } from '../services/postmill/host-core/src/plan'

const h = vi.hoisted(() => ({ pub: vi.fn(), poll: vi.fn(), thumb: vi.fn() }))
vi.mock('@/lib/muapi', () => {
  const p = (platform: string) => (key: string, payload: any) => h.pub(platform, key, payload)
  return {
    publishToYouTube: p('youtube'), publishToInstagram: p('instagram'), publishToTikTok: p('tiktok'), publishToFacebook: p('facebook'),
    publishToLinkedIn: p('linkedin'), publishToPinterest: p('pinterest'), publishToThreads: p('threads'), publishToX: p('x'),
    pollSocialResult: (...a: unknown[]) => h.poll(...a),
    setYouTubeThumbnail: (...a: unknown[]) => h.thumb(...a),
  }
})

import { createPostmillHost, currentClerkUserId, APPROVALS_ENDPOINT } from '@/lib/postmill/postmillHost'

const { privateKey } = generateKeyPairSync('ed25519')
const ENV = { POSTMILL_APPROVAL_SIGNING_KEY: (privateKey.export({ type: 'pkcs8', format: 'pem' }) as string).replace(/\n/g, '\\n') }
const USER = 'user_alice'
const POST = {
  postId: 'post-1',
  asset: { type: 'video', url: 'https://cdn.example.com/v.mp4' },
  copy: { master: 'Hello', platforms: {}, title: 'My title' },
  destinations: [{ id: 'd', platform: 'youtube', accountId: '101', enabled: true }],
}

function setup(mode: 'free' | 'hybrid' = 'free') {
  const svc = createApprovalServiceFromEnv(ENV, { rows: createInMemoryApprovalRows() })
  const fetchImpl = async (_url: string, init: { body: string }) => {
    const res = await svc.service.handle(USER, JSON.parse(init.body))
    return { status: res.status, text: async () => JSON.stringify(res.body) }
  }
  const approvals = createApprovalClient({ endpoint: '/fake', fetchImpl: fetchImpl as never })
  const host = createPostmillHost({ userId: USER, mode, approvals, store: new InMemoryKeyValueStore(), getApiKey: () => 'mu_key' })
  const content = () => {
    const b = buildPublishContent(POST, USER)
    if (!b.ok) throw new Error(b.message)
    return b.content
  }
  return { host, approvals, content }
}

beforeEach(() => {
  vi.unstubAllGlobals()
  h.pub.mockReset(); h.poll.mockReset(); h.thumb.mockReset()
  h.pub.mockImplementation(async (platform: string) => ({ request_id: `req-${platform}` }))
  h.poll.mockResolvedValue({ status: 'completed', output: { url: 'https://www.youtube.com/watch?v=abcdefghijk' } })
})

describe('Postmill host composition root (OpenHiggsBolt)', () => {
  it('uses the cookie-session endpoint and no browser Clerk user outside a browser', () => {
    expect(APPROVALS_ENDPOINT).toBe('/api/postmill/approvals')
    expect(currentClerkUserId()).toBeNull()
  })

  it('publishes through the real publishOne with a server-signed approval, once, with the person own key', async () => {
    const { host, approvals, content } = setup()
    const { approval } = await approvals.approvePublish(POST as never)
    const res = await host.publishApproved(content(), approval)
    expect(res.results[0]).toMatchObject({ platform: 'youtube', status: 'published', attempted: true })
    expect(h.pub).toHaveBeenCalledTimes(1)
    expect(h.pub.mock.calls[0][1]).toBe('mu_key')
    expect(h.pub.mock.calls[0][2]).toMatchObject({ media_url: 'https://cdn.example.com/v.mp4', title: 'My title' })
  })

  it('replaying the same approval is refused and sends nothing', async () => {
    const { host, approvals, content } = setup()
    const { approval } = await approvals.approvePublish(POST as never)
    await host.publishApproved(content(), approval)
    h.pub.mockClear()
    await expect(host.publishApproved(content(), approval)).rejects.toMatchObject({ reason: 'approval_signature_invalid' })
    expect(h.pub).not.toHaveBeenCalled()
  })

  it('no approval, or a post edited after approval: refused before any network call', async () => {
    const { host, approvals, content } = setup()
    await expect(host.publishApproved(content(), null as never)).rejects.toMatchObject({ reason: 'approval_missing' })
    const { approval } = await approvals.approvePublish(POST as never)
    const edited = buildPublishContent({ ...POST, copy: { ...POST.copy, title: 'Changed' } }, USER)
    if (!edited.ok) throw new Error('x')
    await expect(host.publishApproved(edited.content, approval)).rejects.toMatchObject({ reason: 'approval_mismatch' })
    expect(h.pub).not.toHaveBeenCalled()
  })

  it('the spend path redeems the authorization on the server before the adapter runs (single use)', async () => {
    const { host, approvals } = setup('hybrid')
    const plan = { mode: 'hybrid', rows: ['a'], shared: { model: 'wan2.7-image-to-video', prompt: 'p', imageUrls: ['https://cdn.example.com/a.png'], durationSeconds: 5 } }
    const { authorization } = await approvals.approveSpend(plan as never)
    const built = buildPlanFromRequest(plan, USER)
    if (!built.ok) throw new Error('plan')
    // MuAPI itself is faked: one submit returns a request id. Nothing leaves the test process.
    const fetchFake = vi.fn(async () => new Response(JSON.stringify({ request_id: 'r1' }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchFake)
    const out = await host.executePaid(built.plan, authorization, { wait: false })
    expect(out.errors).toEqual([])
    expect(out.jobs[0].status).not.toBe('failed')
    expect(fetchFake).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(fetchFake.mock.calls[0])).toContain('mu_key')
    await expect(host.executePaid(built.plan, authorization, { wait: false })).rejects.toThrow(/already used|expired/)
  })
})
