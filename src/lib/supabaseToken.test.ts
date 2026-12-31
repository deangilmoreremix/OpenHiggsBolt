import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createTokenSupplier } from './supabaseToken'

const jwt = (exp: number) => `h.${btoa(JSON.stringify({ exp }))}.s`
const okResponse = (token: string) => ({ ok: true, status: 200, json: async () => ({ token, expires_in: 3600 }) })

function setup(over: Record<string, unknown> = {}) {
  let t = 1_000_000
  const state = { userId: 'user_a' as string | null, clerk: 'clerk.jwt' as string | null }
  const fetchImpl = vi.fn(async () => okResponse(jwt(Math.floor(t / 1000) + 3600)))
  const get = createTokenSupplier({
    getUserId: () => state.userId,
    getClerkToken: async () => state.clerk,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    endpoint: '/fn/supabase-token',
    now: () => t,
    ...over,
  })
  return { get, state, fetchImpl, advance: (ms: number) => { t += ms } }
}

describe('browser Supabase token supplier', () => {
  it('returns null and makes no request when signed out', async () => {
    const { get, state, fetchImpl } = setup()
    state.userId = null
    expect(await get()).toBeNull()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('does not exchange before the Clerk session token is ready, and tries again when it is', async () => {
    const { get, state, fetchImpl } = setup()
    state.clerk = null
    expect(await get()).toBeNull()
    expect(fetchImpl).not.toHaveBeenCalled()
    state.clerk = 'clerk.jwt'
    expect(await get()).toMatch(/^h\./)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('sends the Clerk token as a bearer to the exchange and caches the result', async () => {
    const { get, fetchImpl } = setup()
    const a = await get()
    const b = await get()
    expect(a).toBe(b)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(fetchImpl.mock.calls[0][0]).toBe('/fn/supabase-token')
    expect((fetchImpl.mock.calls[0] as unknown as [string, { headers: Record<string, string> }])[1].headers.Authorization).toBe('Bearer clerk.jwt')
  })

  it('shares one exchange between concurrent callers', async () => {
    const { get, fetchImpl } = setup()
    await Promise.all([get(), get(), get()])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('refreshes shortly before expiry', async () => {
    const { get, fetchImpl, advance } = setup()
    await get()
    advance(56 * 60 * 1000)
    await get()
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('never reuses one account\'s token for another', async () => {
    const { get, state, fetchImpl } = setup()
    await get()
    state.userId = 'user_b'
    await get()
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('falls back to null (anon key) when the exchange fails, and backs off before retrying', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) }))
    const { get, advance } = setup({ fetchImpl })
    expect(await get()).toBeNull()
    expect(await get()).toBeNull()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    advance(31_000)
    await get()
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('returns null instead of throwing when the network fails', async () => {
    const fetchImpl = vi.fn(async () => { throw new Error('offline') })
    const { get } = setup({ fetchImpl })
    expect(await get()).toBeNull()
  })

  describe('stalled exchange', () => {
    const hang = () => new Promise<never>(() => {})

    it('gives up after 10 seconds, aborts the request and resolves to null', async () => {
      vi.useFakeTimers()
      try {
        const fetchImpl = vi.fn(hang)
        const { get } = setup({ fetchImpl })
        let result: string | null | undefined
        const p = get().then((v) => { result = v })
        await vi.advanceTimersByTimeAsync(9_999)
        expect(result).toBeUndefined()
        await vi.advanceTimersByTimeAsync(1)
        await p
        expect(result).toBeNull()
        const init = (fetchImpl.mock.calls[0] as unknown as [string, { signal: AbortSignal }])[1]
        expect(init.signal.aborted).toBe(true)
      } finally {
        vi.useRealTimers()
      }
    })

    it('shares one stalled exchange between concurrent callers and settles them all', async () => {
      vi.useFakeTimers()
      try {
        const fetchImpl = vi.fn(hang)
        const { get } = setup({ fetchImpl })
        const all = Promise.all([get(), get(), get()])
        await vi.advanceTimersByTimeAsync(10_000)
        expect(await all).toEqual([null, null, null])
        expect(fetchImpl).toHaveBeenCalledTimes(1)
      } finally {
        vi.useRealTimers()
      }
    })

    it('applies the 30 second backoff after a timeout, then recovers on a later success', async () => {
      vi.useFakeTimers()
      try {
        let stall = true
        const fetchImpl = vi.fn(async () => (stall ? hang() : okResponse(jwt(Math.floor(1_000_000 / 1000) + 7200))))
        const { get, advance } = setup({ fetchImpl })
        const first = get()
        await vi.advanceTimersByTimeAsync(10_000)
        expect(await first).toBeNull()
        expect(fetchImpl).toHaveBeenCalledTimes(1)
        advance(10_000) // 10 s since the failure: still inside the backoff
        stall = false
        expect(await get()).toBeNull()
        expect(fetchImpl).toHaveBeenCalledTimes(1)
        advance(21_000) // past 30 s
        expect(await get()).toMatch(/^h\./)
        expect(fetchImpl).toHaveBeenCalledTimes(2)
      } finally {
        vi.useRealTimers()
      }
    })

    it('times out a response body that never arrives', async () => {
      vi.useFakeTimers()
      try {
        const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, json: hang }))
        const { get } = setup({ fetchImpl })
        const p = get()
        await vi.advanceTimersByTimeAsync(10_000)
        expect(await p).toBeNull()
      } finally {
        vi.useRealTimers()
      }
    })
  })
})

describe('src/lib/supabase browser client', () => {
  it('is created with the verified-token supplier, not the anon key alone', () => {
    const source = readFileSync(resolve(__dirname, 'supabase.ts'), 'utf8')
    expect(source).toMatch(/createClient\(url, key, \{ accessToken: createClerkTokenSupplier\(\) \}\)/)
  })
})
