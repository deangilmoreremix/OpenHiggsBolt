import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The client turns each way the worker can fail into one stable code; src/server/discoveryErrors.ts then words it for the customer.
beforeEach(() => { vi.resetModules(); vi.stubEnv('BEAM_DISCOVERY_URL', 'https://worker.invalid'); vi.stubEnv('BEAM_DISCOVERY_SECRET', 's') })
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

const load = () => import('../src/server/discoveryBeamClient')
const reply = (status: number, body: unknown = {}) => vi.fn(async () => new Response(JSON.stringify(body), { status }))

describe('getBeamJobStatus failure codes', () => {
  it('a job the worker no longer knows (404) is BEAM_404 and is recognised as lost', async () => {
    vi.stubGlobal('fetch', reply(404, { detail: 'Job not found' }))
    const { getBeamJobStatus, isBeamJobNotFound } = await load()
    const r = await getBeamJobStatus('j1', 'c')
    expect(r).toEqual({ error: 'BEAM_404' })
    expect(isBeamJobNotFound(r)).toBe(true)
  })
  it('our own timeout (an aborted call) is BEAM_TIMEOUT, not a generic unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw Object.assign(new Error('This operation was aborted'), { name: 'AbortError' }) }))
    const { getBeamJobStatus, startBeamDiscovery } = await load()
    expect(await getBeamJobStatus('j1', 'c')).toEqual({ error: 'BEAM_TIMEOUT' })
    expect(await startBeamDiscovery({ website_url: 'https://a.example', depth: 'deep' }, 'c')).toEqual({ jobId: '', error: 'BEAM_TIMEOUT' })
  })
  it('a worker that cannot be reached, or answers 503, is not a lost job', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed') }))
    const a = await load()
    const down = await a.getBeamJobStatus('j1', 'c')
    expect(down).toEqual({ error: 'BEAM_UNREACHABLE: fetch failed' })
    expect(a.isBeamJobNotFound(down)).toBe(false)
    vi.resetModules(); vi.stubGlobal('fetch', reply(503))
    const b = await load()
    const busy = await b.getBeamJobStatus('j1', 'c')
    expect(busy).toEqual({ error: 'BEAM_503' })
    expect(b.isBeamJobNotFound(busy)).toBe(false)
  })
})
