import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

/** /api/media-download/* with Clerk mocked and the worker replaced by a fetch stub. */

let userId: string | null = 'user_1'
const workerCalls: Array<{ url: string; init: RequestInit & { headers: Record<string, string> } }> = []
let workerReply: () => { status: number; body: unknown } = () => ({ status: 200, body: { ok: true } })

const ENV = { MEDIA_DOWNLOADER: 'opengrab', MEDIA_WORKER_URL: 'https://worker.test', MEDIA_WORKER_SECRET: 'sekret' }
const ID = '3eb57a16-12bf-4ebc-9e8b-aaf47def6f2a'

const req = (path: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}) =>
  new NextRequest(new URL(`http://localhost/api/media-download${path}`), {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
const ctx = (path: string[] = []) => ({ params: Promise.resolve({ path }) })

async function load() {
  return import('../app/api/media-download/[[...path]]/route')
}

beforeEach(() => {
  vi.resetModules()
  userId = 'user_1'
  workerCalls.length = 0
  workerReply = () => ({ status: 200, body: { ok: true } })
  for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v)
  vi.doMock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId }) }))
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: any) => {
    workerCalls.push({ url, init })
    const { status, body } = workerReply()
    return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  }))
})

describe('feature flag', () => {
  it('answers 404 to everyone, signed in or not, and never calls the worker, when off', async () => {
    vi.stubEnv('MEDIA_DOWNLOADER', '')
    const { GET, POST } = await load()
    expect((await GET(req('/config'), ctx(['config']))).status).toBe(404)
    userId = null
    expect((await POST(req('/analyze', 'POST', { url: 'https://a.b' }), ctx(['analyze']))).status).toBe(404)
    expect(workerCalls).toHaveLength(0)
  })
})

describe('authentication and identity', () => {
  it('rejects signed-out callers without calling the worker', async () => {
    userId = null
    const { GET, POST, DELETE } = await load()
    expect((await GET(req('/jobs'), ctx(['jobs']))).status).toBe(401)
    expect((await POST(req('/jobs', 'POST', { url: 'https://a.b' }), ctx(['jobs']))).status).toBe(401)
    expect((await DELETE(req(`/jobs/${ID}`, 'DELETE'), ctx(['jobs', ID]))).status).toBe(401)
    expect(workerCalls).toHaveLength(0)
  })

  it('sends the worker the app secret and the Clerk user id, ignoring ids sent by the browser', async () => {
    const { GET } = await load()
    await GET(req('/jobs', 'GET', undefined, { 'x-user-id': 'mallory', 'x-app-id': 'remix', authorization: 'Bearer stolen' }), ctx(['jobs']))
    const h = workerCalls[0].init.headers
    expect(workerCalls[0].url).toBe('https://worker.test/v1/jobs?limit=50')
    expect(h.Authorization).toBe('Bearer sekret')
    expect(h['X-User-Id']).toBe('user_1')
    expect(h['X-App-Id']).toBe('ohb')
  })
})

describe('requests', () => {
  it('answers /config locally when enabled', async () => {
    const { GET } = await load()
    const res = await GET(req('/config'), ctx(['config']))
    expect(await res.json()).toMatchObject({ enabled: true })
    expect(workerCalls).toHaveLength(0)
  })

  it('forwards only whitelisted job fields', async () => {
    const { POST } = await load()
    await POST(req('/jobs', 'POST', { url: 'https://vimeo.com/1', quality: '720p', clip_start: 5, clip_end: 65, cookies: 'a=b', format: '--exec x', user_id: 'bob' }), ctx(['jobs']))
    expect(JSON.parse(workerCalls[0].init.body as string)).toEqual({ url: 'https://vimeo.com/1', quality: '720p', clip_start: 5, clip_end: 65, subs: false, thumb: false })
  })

  it('rejects bad input and unknown routes before calling the worker', async () => {
    const { GET, POST } = await load()
    expect((await POST(req('/jobs', 'POST', { url: 'https://a.b', quality: '4k' }), ctx(['jobs']))).status).toBe(400)
    expect((await POST(req('/analyze', 'POST', {}), ctx(['analyze']))).status).toBe(400)
    expect((await GET(req('/jobs/x'), ctx(['jobs', 'x']))).status).toBe(404)
    expect((await GET(req('/anything'), ctx(['anything']))).status).toBe(404)
    expect(workerCalls).toHaveLength(0)
  })

  it('routes cancel, download-url and delete to the right worker paths', async () => {
    const { GET, POST, DELETE } = await load()
    workerReply = () => ({ status: 204, body: null })
    expect((await DELETE(req(`/jobs/${ID}`, 'DELETE'), ctx(['jobs', ID]))).status).toBe(204)
    workerReply = () => ({ status: 200, body: { url: 'https://signed', expires_in: 900 } })
    expect(((await (await GET(req(`/jobs/${ID}/download-url`), ctx(['jobs', ID, 'download-url']))).json()) as any).expires_in).toBe(900)
    await POST(req(`/jobs/${ID}/cancel`, 'POST'), ctx(['jobs', ID, 'cancel']))
    expect(workerCalls.map((c) => `${c.init.method} ${new URL(c.url).pathname}`)).toEqual([
      `DELETE /v1/jobs/${ID}`, `GET /v1/jobs/${ID}/download-url`, `POST /v1/jobs/${ID}/cancel`,
    ])
  })
})

describe('worker address from the registry', () => {
  const REGISTERED = 'https://bbbb1111-2222-3333-4444-555566667777-8000.app.beam.cloud'
  it('uses the registered address when none is pinned', async () => {
    vi.stubEnv('MEDIA_WORKER_URL', '')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon')
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: any) => {
      if (String(url).includes('/rest/v1/service_endpoints')) return new Response(JSON.stringify([{ url: REGISTERED }]), { status: 200 })
      workerCalls.push({ url, init })
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    }))
    const { GET } = await load()
    expect((await GET(req('/jobs'), ctx(['jobs']))).status).toBe(200)
    expect(workerCalls[0].url).toBe(`${REGISTERED}/v1/jobs?limit=50`)
  })
})

describe('worker responses and limits', () => {
  it('passes worker status and stable codes through, and hides crashes', async () => {
    const { POST, GET } = await load()
    workerReply = () => ({ status: 429, body: { error: 'user_job_limit' } })
    const r = await POST(req('/jobs', 'POST', { url: 'https://a.b' }), ctx(['jobs']))
    expect(r.status).toBe(429)
    expect(await r.json()).toEqual({ error: 'user_job_limit' })
    workerReply = () => ({ status: 500, body: { error: 'secret internal stack trace' } })
    const c = await GET(req('/jobs'), ctx(['jobs']))
    expect(c.status).toBe(502)
    expect(await c.json()).toEqual({ error: 'worker_error' })
  })

  it('reports an unconfigured worker as 503', async () => {
    vi.stubEnv('MEDIA_WORKER_URL', '')
    const { GET } = await load()
    const r = await GET(req('/jobs'), ctx(['jobs']))
    expect(r.status).toBe(503)
    expect(await r.json()).toEqual({ error: 'worker_not_configured' })
  })

  it('limits job creation per user', async () => {
    const { POST } = await load()
    const codes: number[] = []
    for (let i = 0; i < 12; i += 1) codes.push((await POST(req('/jobs', 'POST', { url: 'https://a.b' }), ctx(['jobs']))).status)
    expect(codes.filter((c) => c === 429)).toHaveLength(2)
    userId = 'user_2'
    expect((await POST(req('/jobs', 'POST', { url: 'https://a.b' }), ctx(['jobs']))).status).toBe(200) // another user is unaffected
  })
})
