import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { NextRequest } from 'next/server'

/**
 * The background director job: on the host the slow director steps (25–46 s with a real key) would be cut off at ~30 s,
 * so the route hands them to the `motion-studio-director-background` function and the client polls a job record.
 * Supabase storage is an in-memory map; OpenAI and the dispatch are mocked through fetch.
 */
let userId: string | null = 'user_1'
const files = new Map<string, string>()
const realFetch = globalThis.fetch
const savedEnv = { NETLIFY: process.env.NETLIFY, INTERNAL_FUNCTION_SECRET: process.env.INTERNAL_FUNCTION_SECRET }

const storage = {
  upload: vi.fn(async (path: string, body: string) => {
    files.set(path, String(body))
    return { error: null as { message: string } | null }
  }),
  getPublicUrl: (path: string) => ({ data: { publicUrl: `https://storage.test/${path}` } }),
  download: vi.fn(async (path: string) => {
    const body = files.get(path)
    return body === undefined ? { data: null, error: { message: 'not found' } } : { data: { text: async () => body }, error: null }
  }),
  remove: vi.fn(async (paths: string[]) => {
    for (const p of paths) files.delete(p)
    return { error: null }
  }),
}

const JOB = '0b9a6f3e-3c2d-4a1b-9e8f-1a2b3c4d5e6f'

function mockCommon() {
  vi.doMock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId }) }))
  vi.doMock('@/access/apiRequireEntitlement', () => ({ requireApiEntitlement: async () => ({ allowed: true }), entitlementForbiddenResponse: () => new Response('{}', { status: 403 }) }))
  vi.doMock('@/access/entitlements', () => ({ ENTITLEMENTS: { SMARTVIDEO_GO: 'smartvideo_go' } }))
  vi.doMock('@/lib/supabase', () => ({ createServerClient: () => ({ storage: { from: () => storage } }) }))
  vi.doMock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: async () => 'sk-user' }))
}

const req = (method: string, path: string, body?: unknown) =>
  new NextRequest(new URL(`http://localhost${path}`), { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })

const openAiAnswer = (output: unknown) => new Response(JSON.stringify({ output_text: JSON.stringify(output) }), { status: 200 })

beforeEach(() => {
  vi.resetModules()
  userId = 'user_1'
  files.clear()
  storage.upload.mockClear()
  storage.remove.mockClear()
  process.env.NETLIFY = 'true'
  process.env.INTERNAL_FUNCTION_SECRET = 's3cret'
  mockCommon()
})

afterEach(() => {
  globalThis.fetch = realFetch
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
})

describe('POST /api/motion-studio/director on the host', () => {
  it('a slow step (the storyboard) answers 202 with a job id; the key is dispatched but never stored, the request body is', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 202 }))
    globalThis.fetch = fetchMock as unknown as typeof fetch
    const { POST } = await import('@/app/api/motion-studio/director/route')
    const res = await POST(req('POST', '/api/motion-studio/director', { mode: 'plan', prompt: 'Launch film for Acme', durationSec: 30 }))
    expect(res.status).toBe(202)
    const { jobId, state } = await res.json()
    expect(state).toBe('running')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [worker, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(worker).toBe('http://localhost/.netlify/functions/motion-studio-director-background')
    expect((init.headers as Record<string, string>)['x-internal-service-token']).toBe('s3cret')
    expect(JSON.parse(String(init.body))).toEqual({ jobId, userId: 'user_1', key: 'sk-user' })
    const request = JSON.parse(files.get(`user_1/motion-director-jobs/${jobId}.request.json`)!)
    expect(request).toMatchObject({ mode: 'plan', prompt: 'Launch film for Acme' })
    for (const body of files.values()) expect(body).not.toContain('sk-user')
    expect(JSON.parse(files.get(`user_1/motion-director-jobs/${jobId}.json`)!).state).toBe('running')
  })

  it('quick steps (chat) still answer inside the request', async () => {
    const fetchMock = vi.fn(async () => openAiAnswer({ reply: 'Sure.', revise: false }))
    globalThis.fetch = fetchMock as unknown as typeof fetch
    const { POST } = await import('@/app/api/motion-studio/director/route')
    const res = await POST(req('POST', '/api/motion-studio/director', { mode: 'chat', message: 'Why this shot?' }))
    expect(res.status).toBe(200)
    expect((await res.json()).reply).toBe('Sure.')
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toContain('api.openai.com')
  })

  it('when the background function cannot be started, answers inside the request and leaves no stored request behind', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      String(url).includes('/.netlify/functions/') ? new Response('down', { status: 500 }) : openAiAnswer({ reply: '', ops: [] }),
    )
    globalThis.fetch = fetchMock as unknown as typeof fetch
    const { POST } = await import('@/app/api/motion-studio/director/route')
    const res = await POST(req('POST', '/api/motion-studio/director', { mode: 'adapt', recipe: 'NoSuchRecipe', source: '' }))
    expect(res.status).toBe(400)
    expect([...files.keys()].some((k) => k.endsWith('.request.json'))).toBe(false)
  })
})

describe('the director worker', () => {
  it('runs the stored request with the key, deletes the request and records the answer', async () => {
    const { writeDirectorJob } = await import('@/src/server/motionDirectorJobs')
    const { runDirectorJob } = await import('@/src/server/motionDirectorWorker')
    files.set(`user_1/motion-director-jobs/${JOB}.request.json`, JSON.stringify({ mode: 'plan', prompt: 'x' }))
    await writeDirectorJob(storage, 'user_1', JOB, { state: 'running', startedAt: new Date().toISOString() })
    const run = vi.fn(async () => ({ status: 200, body: { plan: { scenes: [] } } }))
    await runDirectorJob({ jobId: JOB, userId: 'user_1', key: 'sk-user' }, storage, { run })
    expect(run).toHaveBeenCalledWith('sk-user', { mode: 'plan', prompt: 'x' })
    expect(files.has(`user_1/motion-director-jobs/${JOB}.request.json`)).toBe(false)
    const record = JSON.parse(files.get(`user_1/motion-director-jobs/${JOB}.json`)!)
    expect(record).toMatchObject({ state: 'done', status: 200, body: { plan: { scenes: [] } } })
    expect(JSON.stringify(record)).not.toContain('sk-user')
  })

  it('records an error reply as the answer, and a timeout when the step never ends', async () => {
    const { writeDirectorJob } = await import('@/src/server/motionDirectorJobs')
    const { runDirectorJob } = await import('@/src/server/motionDirectorWorker')
    files.set(`user_1/motion-director-jobs/${JOB}.request.json`, '{"mode":"plan"}')
    await writeDirectorJob(storage, 'user_1', JOB, { state: 'running', startedAt: new Date().toISOString() })
    await runDirectorJob({ jobId: JOB, userId: 'user_1', key: 'k' }, storage, { run: async () => ({ status: 401, body: { code: 'OPENAI_KEY_REJECTED', error: 'bad key' } }) })
    expect(JSON.parse(files.get(`user_1/motion-director-jobs/${JOB}.json`)!)).toMatchObject({ state: 'done', status: 401, body: { code: 'OPENAI_KEY_REJECTED' } })

    const other = '1b9a6f3e-3c2d-4a1b-9e8f-1a2b3c4d5e6f'
    files.set(`user_1/motion-director-jobs/${other}.request.json`, '{"mode":"plan"}')
    await writeDirectorJob(storage, 'user_1', other, { state: 'running', startedAt: new Date().toISOString() })
    await runDirectorJob({ jobId: other, userId: 'user_1', key: 'k' }, storage, { run: () => new Promise(() => undefined), watchdogMs: 20 })
    expect(JSON.parse(files.get(`user_1/motion-director-jobs/${other}.json`)!)).toMatchObject({ state: 'done', status: 504, body: { code: 'DIRECTOR_TIMEOUT' } })
  })

  it('never runs a finished job a second time (the host retries a function that died)', async () => {
    const { writeDirectorJob } = await import('@/src/server/motionDirectorJobs')
    const { runDirectorJob } = await import('@/src/server/motionDirectorWorker')
    await writeDirectorJob(storage, 'user_1', JOB, { state: 'done', finishedAt: new Date().toISOString(), status: 200, body: { ok: 1 } })
    const run = vi.fn()
    await runDirectorJob({ jobId: JOB, userId: 'user_1', key: 'k' }, storage, { run })
    expect(run).not.toHaveBeenCalled()
  })

  it('accepts only well-formed jobs', async () => {
    const { parseDirectorJobRequest } = await import('@/src/server/motionDirectorWorker')
    expect(parseDirectorJobRequest({ jobId: JOB, userId: 'user_1', key: 'sk' })).toEqual({ jobId: JOB, userId: 'user_1', key: 'sk' })
    expect(parseDirectorJobRequest({ jobId: 'x', userId: 'user_1', key: 'sk' })).toBeNull()
    expect(parseDirectorJobRequest({ jobId: JOB, userId: '', key: 'sk' })).toBeNull()
    expect(parseDirectorJobRequest({ jobId: JOB, userId: 'user_1' })).toBeNull()
    expect(parseDirectorJobRequest(null)).toBeNull()
  })
})

describe('GET /api/motion-studio/director/status', () => {
  const poll = async (jobId: string) => {
    const { GET } = await import('@/app/api/motion-studio/director/status/route')
    return GET(req('GET', `/api/motion-studio/director/status?jobId=${jobId}`))
  }

  it('running, then the answer; another user and an unknown job get 404; storage down gets 503', async () => {
    const { writeDirectorJob } = await import('@/src/server/motionDirectorJobs')
    await writeDirectorJob(storage, 'user_1', JOB, { state: 'running', startedAt: new Date().toISOString() })
    expect(await (await poll(JOB)).json()).toEqual({ state: 'running' })
    await writeDirectorJob(storage, 'user_1', JOB, { state: 'done', finishedAt: 'now', status: 200, body: { plan: 1 } })
    expect(await (await poll(JOB)).json()).toMatchObject({ state: 'done', status: 200, body: { plan: 1 } })
    userId = 'user_2'
    expect((await poll(JOB)).status).toBe(404)
    userId = 'user_1'
    expect((await poll('not-a-job')).status).toBe(404)
    storage.download.mockResolvedValueOnce({ data: null, error: { message: 'connection refused' } } as never)
    expect((await poll(JOB)).status).toBe(503)
  })

  it('a job whose worker died reads as stopped', async () => {
    const { writeDirectorJob } = await import('@/src/server/motionDirectorJobs')
    await writeDirectorJob(storage, 'user_1', JOB, { state: 'running', startedAt: new Date(Date.now() - 10 * 60_000).toISOString() })
    expect(await (await poll(JOB)).json()).toMatchObject({ state: 'done', status: 504, body: { code: 'DIRECTOR_STOPPED' } })
  })
})

describe('the Netlify function', () => {
  it('rejects a caller without the internal token, and a malformed job', async () => {
    execFileSync('node', ['scripts/build-motion-capture.mjs'], { stdio: 'ignore' })
    const fresh = createRequire(import.meta.url)
    const path = fresh.resolve('../netlify/functions/motion-studio-director-background.js')
    delete fresh.cache[path]
    const handler = fresh(path).v1Handler as (event: { headers?: Record<string, string>; body?: string }) => Promise<{ statusCode: number }>
    expect((await handler({ headers: {}, body: '{}' })).statusCode).toBe(401)
    expect((await handler({ headers: { 'x-internal-service-token': 'wrong' }, body: '{}' })).statusCode).toBe(401)
    expect((await handler({ headers: { 'x-internal-service-token': 's3cret' }, body: `{"jobId":"${JOB}","userId":"u"}` })).statusCode).toBe(400)
    expect((await handler({ headers: { 'x-internal-service-token': 's3cret' }, body: 'not json' })).statusCode).toBe(400)
  })
})
