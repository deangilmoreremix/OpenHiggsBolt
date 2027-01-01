import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiBase, isEmbedded, retryColdStart, showsCredits, stripBasePath, TOKEN_KEY, USER_KEY } from './embed'

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('studio inside the SmartVideo apps', () => {
  it('calls the configured backend, or the same address when none is set', () => {
    vi.stubGlobal('window', { location: { origin: 'https://go.smartvid.app' } })
    expect(apiBase()).toBe('https://go.smartvid.app/aid')
    vi.stubEnv('NEXT_PUBLIC_API_ORIGIN', 'https://pod.example/')
    expect(apiBase()).toBe('https://pod.example/aid')
  })

  it('keeps its sign-in apart from the host app storage', () => {
    expect([TOKEN_KEY, USER_KEY]).toEqual(['smartdrama:token', 'smartdrama:user-info'])
  })

  it('knows when it is framed', () => {
    const self = {}
    vi.stubGlobal('window', { self, top: self })
    expect(isEmbedded()).toBe(false)
    vi.stubGlobal('window', { self, top: {} })
    expect(isEmbedded()).toBe(true)
    expect(showsCredits()).toBe(false) // MuAPI keys: no AID balance or top-up in the main apps
  })

  it('reads app paths without the mount prefix', () => {
    vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/smartdrama-app')
    expect(stripBasePath('/smartdrama-app/works/')).toBe('/works/')
    expect(stripBasePath('/smartdrama-app')).toBe('/')
    expect(stripBasePath('/smartdrama-apple')).toBe('/smartdrama-apple')
  })

  it('retries while the backend is starting, then gives up', async () => {
    let calls = 0
    const waits = vi.fn()
    await expect(retryColdStart(async () => { if (++calls < 3) throw new Error('502'); return 'ok' }, waits, 5, 0)).resolves.toBe('ok')
    expect(waits).toHaveBeenCalledTimes(2)
    await expect(retryColdStart(async () => { throw new Error('down') }, waits, 2, 0)).rejects.toThrow('down')
  })
})
