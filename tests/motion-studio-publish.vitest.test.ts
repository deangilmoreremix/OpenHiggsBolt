import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { buildForm, parsePlatforms, submitUpload, summarizeResults, UploadPostError, validatePublish, type PublishRequest } from '@/src/server/uploadPost'

/** Publishing through Upload-Post (upstream publish/upload_post.py), with Clerk, Supabase and upload-post.com mocked. */

const req = (over: Partial<PublishRequest> = {}): PublishRequest => ({ user: 'acme', title: 'Meet Acme', description: 'Our film', platforms: ['youtube', 'linkedin'], requestId: '11111111-2222-3333-4444-555555555555', ...over })

describe('Upload-Post client', () => {
  it('normalises platform names and drops unknown ones', () => {
    expect(parsePlatforms(['Twitter', 'shorts', 'reels', 'myspace', 'x'])).toEqual(['x', 'youtube', 'instagram'])
  })

  it('refuses a post with no platform, an over-long YouTube title, Pinterest without a board or a schedule in the past', () => {
    expect(validatePublish(req({ platforms: [] }))).toContain('Choose at least one platform.')
    expect(validatePublish(req({ title: 'x'.repeat(101) })).join(' ')).toMatch(/youtube allows/)
    expect(validatePublish(req({ platforms: ['pinterest'] })).join(' ')).toMatch(/Pinterest needs a board/)
    expect(validatePublish(req({ scheduledDate: '2020-01-01T00:00:00Z' })).join(' ')).toMatch(/future/)
    expect(validatePublish(req())).toEqual([])
  })

  it('builds upstream’s form: async upload, repeated platform[], private YouTube by default', () => {
    const form = buildForm(req({ aiGenerated: true, scheduledDate: '2030-01-01T10:00:00Z', timezone: 'Europe/Paris' }))
    expect(form).toContainEqual(['async_upload', 'true'])
    expect(form.filter(([k]) => k === 'platform[]').map(([, v]) => v)).toEqual(['youtube', 'linkedin'])
    expect(form).toContainEqual(['privacyStatus', 'private'])
    expect(form).toContainEqual(['is_ai_generated', 'true'])
    expect(form).toContainEqual(['scheduled_date', '2030-01-01T10:00:00Z'])
  })

  it('sends with the Apikey scheme and an idempotency key; a definitive refusal throws, an unclear outcome is never "failed"', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = []
    const answer = (status: number, body: unknown) => vi.fn(async (url: string, init?: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify(body), { status }) }) as unknown as typeof fetch
    const video = new Blob([new Uint8Array([1, 2, 3])], { type: 'video/mp4' })
    expect(await submitUpload(answer(200, { success: true }), 'k-123', req(), video)).toEqual({ state: 'accepted', requestId: req().requestId })
    expect(calls[0].url).toBe('https://api.upload-post.com/api/upload')
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe('Apikey k-123')
    expect((calls[0].init?.headers as Record<string, string>)['Idempotency-Key']).toBe(req().requestId)
    await expect(submitUpload(answer(401, { message: 'bad key' }), 'k', req(), video)).rejects.toBeInstanceOf(UploadPostError)
    expect((await submitUpload(answer(502, {}), 'k', req(), video)).state).toBe('unknown')
    const broken = vi.fn(async () => { throw new TypeError('socket hang up') }) as unknown as typeof fetch
    expect((await submitUpload(broken, 'k', req(), video)).state).toBe('unknown')
  })

  it('reads per-platform results in one shape', () => {
    const out = summarizeResults({ results: { youtube: { success: true, video_id: 'abc' }, x: { success: false, error_message: 'rate limited' }, linkedin: { skipped: true } } })
    expect(out).toEqual([
      { platform: 'youtube', status: 'completed', url: 'https://www.youtube.com/watch?v=abc', note: null, error: null },
      { platform: 'x', status: 'failed', url: null, note: null, error: 'rate limited' },
      { platform: 'linkedin', status: 'skipped', url: null, note: null, error: null },
    ])
  })
})

let userId: string | null = 'user_1'
let stored: { upload_post_key: string; upload_post_user: string; updated_at: string } | null = null
const realFetch = globalThis.fetch
const realSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const fetched: Array<{ url: string; init?: RequestInit }> = []
const VIDEO = 'https://sb.test/storage/v1/object/public/uploads/smartvideo/user_1/motion-media/abc-film.mp4'

beforeEach(() => {
  vi.resetModules()
  userId = 'user_1'
  stored = null
  fetched.length = 0
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://sb.test'
  vi.doMock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId }) }))
  vi.doMock('@/access/apiRequireEntitlement', () => ({
    requireApiEntitlement: async () => (userId ? { allowed: true } : { allowed: false, status: 401 }),
    entitlementForbiddenResponse: () => new Response('{}', { status: 403 }),
  }))
  vi.doMock('@/access/entitlements', () => ({ ENTITLEMENTS: { SMARTVIDEO_GO: 'smartvideo_go' } }))
  vi.doMock('@/src/lib/muapiKeyCrypto', () => ({ encryptMuapiKey: (k: string) => `enc:${k}`, decryptMuapiKey: (s: string) => (s?.startsWith('enc:') ? s.slice(4) : null) }))
  vi.doMock('@/src/lib/supabaseServer', () => ({
    getSupabaseAdmin: () => ({
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: stored }) }) }),
        upsert: async (row: { upload_post_key: string; upload_post_user: string }) => { stored = { ...row, updated_at: 'now' }; return { error: null } },
        delete: () => ({ eq: async () => { stored = null; return { error: null } } }),
      }),
    }),
  }))
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    fetched.push({ url, init })
    if (url === VIDEO) return new Response(new Uint8Array([1, 2, 3]), { status: 200 })
    if (url.endsWith('/api/uploadposts/me')) return new Response(JSON.stringify({ plan: 'free' }), { status: (init?.headers as Record<string, string>)?.Authorization === 'Apikey good-key-123' ? 200 : 401 })
    if (url.includes('/api/uploadposts/users/')) return new Response(JSON.stringify({ profile: { social_accounts: { youtube: { id: 1 }, linkedin: { id: 2 }, tiktok: null } } }), { status: 200 })
    if (url.endsWith('/api/upload')) return new Response(JSON.stringify({ success: true }), { status: 200 })
    return new Response('{}', { status: 404 })
  }) as typeof fetch
})

afterEach(() => {
  globalThis.fetch = realFetch
  if (realSupabaseUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
  else process.env.NEXT_PUBLIC_SUPABASE_URL = realSupabaseUrl
})

const json = (url: string, method: string, body?: unknown) =>
  new NextRequest(new URL(`http://localhost${url}`), { method, headers: { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })

describe('the publish routes', () => {
  it('saves a key only after Upload-Post accepts it, encrypted, and lists the connected platforms', async () => {
    const { POST, GET } = await import('@/app/api/motion-studio/publish/account/route')
    expect((await POST(json('/api/motion-studio/publish/account', 'POST', { apiKey: 'wrong-key-999', user: 'acme' }))).status).toBe(400)
    expect(stored).toBeNull()
    const ok = await (await POST(json('/api/motion-studio/publish/account', 'POST', { apiKey: 'good-key-123', user: 'acme' }))).json()
    expect(ok).toMatchObject({ configured: true, user: 'acme', connected: ['linkedin', 'youtube'] })
    expect(ok.masked).not.toContain('good-key-123')
    expect(stored?.upload_post_key).toBe('enc:good-key-123')
    const got = await (await GET(json('/api/motion-studio/publish/account', 'GET'))).json()
    expect(got).toMatchObject({ configured: true, user: 'acme' })
  })

  it('posts nothing without the confirm step, a key, or a film this account saved', async () => {
    const { POST } = await import('@/app/api/motion-studio/publish/route')
    const body = { videoUrl: VIDEO, title: 'Meet Acme', platforms: ['youtube'], confirmed: true }
    expect((await (await POST(json('/api/motion-studio/publish', 'POST', { ...body, confirmed: false }))).json()).code).toBe('NOT_CONFIRMED')
    expect((await (await POST(json('/api/motion-studio/publish', 'POST', body))).json()).code).toBe('NO_ACCOUNT')
    stored = { upload_post_key: 'enc:good-key-123', upload_post_user: 'acme', updated_at: 'now' }
    expect((await (await POST(json('/api/motion-studio/publish', 'POST', { ...body, videoUrl: VIDEO.replace('user_1', 'user_2') }))).json()).code).toBe('BAD_VIDEO')
    expect((await (await POST(json('/api/motion-studio/publish', 'POST', { ...body, videoUrl: 'https://evil.test/film.mp4' }))).json()).code).toBe('BAD_VIDEO')
    expect(fetched.some((f) => f.url.endsWith('/api/upload'))).toBe(false)
  })

  it('posts the saved film with the account’s own key and profile once confirmed', async () => {
    stored = { upload_post_key: 'enc:good-key-123', upload_post_user: 'acme', updated_at: 'now' }
    const { POST } = await import('@/app/api/motion-studio/publish/route')
    const out = await (await POST(json('/api/motion-studio/publish', 'POST', { videoUrl: VIDEO, title: 'Meet Acme', description: 'Our film', platforms: ['youtube', 'linkedin'], confirmed: true }))).json()
    expect(out.state).toBe('accepted')
    const up = fetched.find((f) => f.url.endsWith('/api/upload'))!
    expect((up.init?.headers as Record<string, string>).Authorization).toBe('Apikey good-key-123')
    const form = up.init?.body as FormData
    expect(form.get('user')).toBe('acme')
    expect(form.getAll('platform[]')).toEqual(['youtube', 'linkedin'])
    expect(form.get('video')).toBeInstanceOf(Blob)
  })

  it('a dry run checks the key, profile and platforms and shows the fields, without uploading anything', async () => {
    stored = { upload_post_key: 'enc:good-key-123', upload_post_user: 'acme', updated_at: 'now' }
    const { POST } = await import('@/app/api/motion-studio/publish/route')
    const ok = await (await POST(json('/api/motion-studio/publish', 'POST', { videoUrl: VIDEO, title: 'Meet Acme', platforms: ['youtube'], dryRun: true }))).json()
    expect(ok).toMatchObject({ dryRun: true, ok: true, authOk: true, user: 'acme', missingPlatforms: [] })
    expect(ok.form).toContainEqual(['platform[]', 'youtube'])
    expect(ok.form.some(([k]: [string]) => k === 'request_id')).toBe(false)
    const missing = await (await POST(json('/api/motion-studio/publish', 'POST', { videoUrl: VIDEO, title: 'Meet Acme', platforms: ['youtube', 'tiktok'], dryRun: true }))).json()
    expect(missing).toMatchObject({ ok: false, missingPlatforms: ['tiktok'] })
    expect(fetched.some((f) => f.url.endsWith('/api/upload') || f.url === VIDEO)).toBe(false)
  })

  it('refuses a signed-out caller', async () => {
    userId = null
    const { POST } = await import('@/app/api/motion-studio/publish/route')
    expect((await POST(json('/api/motion-studio/publish', 'POST', {}))).status).toBe(401)
  })
})
