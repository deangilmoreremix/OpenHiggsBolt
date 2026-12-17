import { describe, it, expect, vi } from 'vitest'
import { requestPostmillUrl, waitForPostmillUrl, POSTMILL_SESSION_ENDPOINT, POSTMILL_START_WAIT_LIMIT_MS } from '../src/lib/postmill/sessionClient'

const reply = (status: number, body: unknown) => vi.fn(async () => ({ ok: status < 400, status, json: async () => body }) as never)

describe('requestPostmillUrl (Social page)', () => {
  it('asks the Postmill sign-in function as the signed-in customer and returns its URL', async () => {
    const fetchImpl = reply(200, { url: 'https://social.example/sso/handoff?token=x' })
    expect(await requestPostmillUrl(async () => 'jwt', fetchImpl)).toEqual({ url: 'https://social.example/sso/handoff?token=x' })
    expect(fetchImpl).toHaveBeenCalledWith(POSTMILL_SESSION_ENDPOINT, { method: 'POST', headers: { Authorization: 'Bearer jwt' } })
  })
  it('signed out never reaches the server; server errors come back as codes', async () => {
    const fetchImpl = reply(200, {})
    expect(await requestPostmillUrl(async () => null, fetchImpl)).toEqual({ error: 'signed_out' })
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(await requestPostmillUrl(async () => 'jwt', reply(403, { error: 'not_entitled' }))).toEqual({ error: 'not_entitled' })
    expect(await requestPostmillUrl(async () => 'jwt', reply(500, {}))).toEqual({ error: 'http_500' })
    expect(await requestPostmillUrl(async () => 'jwt', vi.fn(async () => { throw new Error('offline') }))).toEqual({ error: 'network' })
  })
})

describe('waiting for a sleeping Postmill service', () => {
  it('a 202 starting answer comes back as starting with the server delay (default 3 s); a bare 202 is not success', async () => {
    expect(await requestPostmillUrl(async () => 'jwt', reply(202, { status: 'starting', retry_after: 5 }))).toEqual({ starting: true, retryAfter: 5 })
    expect(await requestPostmillUrl(async () => 'jwt', reply(202, { status: 'starting' }))).toEqual({ starting: true, retryAfter: 3 })
    expect(await requestPostmillUrl(async () => 'jwt', reply(202, {}))).toEqual({ error: 'http_202' })
  })

  it('asks again after the delay until the URL arrives, telling the page each time it is still starting', async () => {
    const answers = [
      { status: 202, body: { status: 'starting', retry_after: 3 } },
      { status: 202, body: { status: 'starting', retry_after: 3 } },
      { status: 200, body: { url: 'https://social.example/sso/handoff?token=t' } },
    ]
    const fetchImpl = vi.fn(async () => { const a = answers.shift()!; return { ok: a.status < 400, status: a.status, json: async () => a.body } as never })
    const sleeps: number[] = []
    let starting = 0
    const result = await waitForPostmillUrl(async () => 'jwt', { fetchImpl, sleep: async (ms) => { sleeps.push(ms) }, onStarting: () => { starting += 1 } })
    expect(result).toEqual({ url: 'https://social.example/sso/handoff?token=t' })
    expect(fetchImpl).toHaveBeenCalledTimes(3)
    expect(sleeps).toEqual([3000, 3000])
    expect(starting).toBe(2)
  })

  it('gives up after the wait limit with not_responding', async () => {
    let clock = 0
    const fetchImpl = reply(202, { status: 'starting', retry_after: 3 })
    const result = await waitForPostmillUrl(async () => 'jwt', { fetchImpl, now: () => clock, sleep: async (ms) => { clock += ms * 10 } })
    expect(result).toEqual({ error: 'not_responding' })
    expect(clock).toBeGreaterThan(POSTMILL_START_WAIT_LIMIT_MS)
  })

  it('stops asking as soon as the customer leaves the page', async () => {
    let cancelled = false
    const fetchImpl = reply(202, { status: 'starting', retry_after: 3 })
    const result = await waitForPostmillUrl(async () => 'jwt', { fetchImpl, isCancelled: () => cancelled, sleep: async () => { cancelled = true } })
    expect(result).toEqual({ error: 'cancelled' })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('real errors are returned at once, without waiting', async () => {
    const sleep = vi.fn(async () => {})
    expect(await waitForPostmillUrl(async () => 'jwt', { fetchImpl: reply(403, { error: 'not_entitled' }), sleep })).toEqual({ error: 'not_entitled' })
    expect(sleep).not.toHaveBeenCalled()
  })
})
