import { describe, it, expect, vi } from 'vitest'
import { requestPostmillUrl, POSTMILL_SESSION_ENDPOINT } from '../src/lib/postmill/sessionClient'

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
