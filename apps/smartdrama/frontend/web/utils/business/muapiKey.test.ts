import { describe, expect, it, vi } from 'vitest'

const get = vi.fn()
const post = vi.fn()
vi.mock('~/utils/api', () => ({ request: { get, post } }))
vi.mock('~/utils/business/shared', () => ({ unwrap: (res: { data: unknown }) => res.data }))

describe('MuAPI key client', () => {
  it('sends the key only to the save endpoint and reads back status only', async () => {
    const { muapiKeyRemove, muapiKeySave, muapiKeyStatus } = await import('./muapiKey')
    get.mockResolvedValue({ data: { configured: false } })
    post.mockResolvedValue({ data: { configured: true } })

    expect(await muapiKeyStatus()).toEqual({ configured: false })
    expect(get).toHaveBeenCalledWith('/api/user/muapi-key/status')
    expect(await muapiKeySave('mu-key')).toEqual({ configured: true })
    expect(post).toHaveBeenLastCalledWith('/api/user/muapi-key/save', { apiKey: 'mu-key' })
    await muapiKeyRemove()
    expect(post).toHaveBeenLastCalledWith('/api/user/muapi-key/remove', {})
  })
})
