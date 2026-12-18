// @vitest-environment jsdom
/**
 * Advanced AI is the only thing in SmartSales AI that can wake the hosted (Beam-billed) server, so these prove it does so only on
 * an explicit click: before it there is no fetch, no iframe, no link/preconnect/prefetch tag; after it there is one session request
 * and then the frame. They also cover cold-start progress, timeout, retry with a fresh link, and the secure message channel.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react'
import { AdvancedAI } from '@/src/components/SmartSales/AdvancedAI'
import { acceptPodMessage, parsePodMessage, logoutPod } from '@/src/lib/smartsalesMessages'
import { BEAM_START_TIMEOUT_MS, stageForElapsed, getBeamState } from '@/src/components/SmartSales/BeamOptimizer'

const POD = 'https://smartsales.smartvid.app'
const url = (n: number) => `${POD}/api/host/sso/exchange?token=t${n}&brand=ohb`
const ok = (n: number) => ({ ok: true, status: 200, json: async () => ({ url: url(n) }) })
const fail = (status: number, error: string) => ({ ok: false, status, json: async () => ({ error }) })

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] }) })
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const setup = (props: Partial<React.ComponentProps<typeof AdvancedAI>> = {}) =>
  render(<AdvancedAI customerId="user_1" onBackToFree={() => {}} {...props} />)

describe('Advanced AI cost control', () => {
  it('before the click: explanation and button only, no fetch, no iframe, no preconnect/prefetch', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    const { container } = setup()
    expect(screen.getByRole('button', { name: 'Start Advanced AI' })).toBeTruthy()
    expect(screen.getByText(/started only when you ask/i)).toBeTruthy()
    await act(async () => { vi.advanceTimersByTime(120_000) }) // no heartbeat or timer ever calls out
    expect(f).not.toHaveBeenCalled()
    expect(container.querySelector('iframe')).toBeNull()
    expect(document.querySelector('iframe, link[rel="preconnect"], link[rel="prefetch"], link[rel="dns-prefetch"], link[rel="preload"]')).toBeNull()
    expect(getBeamState()).toBe('idle')
  })

  it('on click: exactly one POST to the session route, then the iframe with the returned link', async () => {
    const f = vi.fn(async () => ok(1))
    vi.stubGlobal('fetch', f)
    const { container } = setup({ context: { source: 'leadfinder', businessId: 'b-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start Advanced AI' }))
    await waitFor(() => expect(container.querySelector('iframe')).toBeTruthy())
    expect(f).toHaveBeenCalledTimes(1)
    const [endpoint, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(endpoint).toBe('/api/smartsales/session')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ context: { source: 'leadfinder', businessId: 'b-1' } })
    expect(container.querySelector('iframe')!.getAttribute('src')).toBe(url(1))
    // the only network call is to our own origin; the pod is reached by the frame, never by fetch
    expect(f.mock.calls.every((c) => !String(c[0]).startsWith(POD))).toBe(true)
  })

  it('shows progress while waking, then ready on load, with Fullscreen and Back to free practice', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ok(1)))
    const back = vi.fn()
    const { container } = setup({ onBackToFree: back })
    fireEvent.click(screen.getByText('Start Advanced AI'))
    await waitFor(() => expect(container.querySelector('iframe')).toBeTruthy())
    expect(screen.getByText(/Starting Advanced AI/)).toBeTruthy()
    await act(async () => { vi.advanceTimersByTime(6000) })
    expect(screen.getByText(/Waking the server up/)).toBeTruthy()
    fireEvent.load(container.querySelector('iframe')!)
    expect(screen.queryByText(/Waking the server up/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Fullscreen' })).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Back to free practice' })[0])
    expect(back).toHaveBeenCalled()
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('times out after 90 s, unmounts the frame and offers Retry, which fetches a FRESH link', async () => {
    const f = vi.fn().mockResolvedValueOnce(ok(1)).mockResolvedValueOnce(ok(2))
    vi.stubGlobal('fetch', f)
    const { container } = setup()
    fireEvent.click(screen.getByText('Start Advanced AI'))
    await waitFor(() => expect(container.querySelector('iframe')).toBeTruthy())
    await act(async () => { vi.advanceTimersByTime(BEAM_START_TIMEOUT_MS + 2000) })
    expect(container.querySelector('iframe')).toBeNull()
    expect(screen.getByText(/taking too long/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(container.querySelector('iframe')?.getAttribute('src')).toBe(url(2)))
    expect(f).toHaveBeenCalledTimes(2)
  })

  it.each([
    [401, 'UNAUTHENTICATED', /Sign in again/],
    [403, 'PAYMENT_REQUIRED', /part of SmartSales AI/],
    [403, 'email_not_verified', /Verify your email/],
    [503, 'not_configured', /not available right now/],
  ])('maps %s %s to a recoverable message without developer config text', async (status, error, text) => {
    vi.stubGlobal('fetch', vi.fn(async () => fail(status, error)))
    const { container } = setup()
    fireEvent.click(screen.getByText('Start Advanced AI'))
    expect(await screen.findByText(text)).toBeTruthy()
    expect(container.querySelector('iframe')).toBeNull()
    expect(container.textContent).not.toMatch(/SMARTSALES_|SSO_SECRET|env/i)
    expect(screen.getAllByRole('button', { name: 'Back to free practice' }).length).toBeGreaterThan(0)
  })

  it('a network failure offers Retry', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline') }))
    setup()
    fireEvent.click(screen.getByText('Start Advanced AI'))
    expect(await screen.findByText(/Could not reach SmartVideo/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })
})

describe('Advanced AI message channel', () => {
  const started = async () => {
    const f = vi.fn().mockResolvedValueOnce(ok(1)).mockResolvedValueOnce(ok(2)).mockResolvedValue(ok(3))
    vi.stubGlobal('fetch', f)
    const utils = setup()
    fireEvent.click(screen.getByText('Start Advanced AI'))
    await waitFor(() => expect(utils.container.querySelector('iframe')).toBeTruthy())
    return { ...utils, f, win: (utils.container.querySelector('iframe') as HTMLIFrameElement).contentWindow }
  }
  const send = (origin: string, source: unknown, data: unknown) =>
    act(async () => { window.dispatchEvent(new MessageEvent('message', { origin, source: source as Window, data })) })

  it('a reauth message from the pod origin and the frame\'s own window gets a new link', async () => {
    const { f, win, container } = await started()
    await send(POD, win, { type: 'smartsales:reauth' })
    await waitFor(() => expect(container.querySelector('iframe')?.getAttribute('src')).toBe(url(2)))
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('ignores another origin, another window, and unknown or extended payloads', async () => {
    const { f, win } = await started()
    await send('https://evil.example', win, { type: 'smartsales:reauth' })
    await send(POD, window, { type: 'smartsales:reauth' })
    await send(POD, win, { type: 'smartsales:reauth', key: 'sk-secret' })
    await send(POD, win, { type: 'smartsales:other' })
    await send(POD, win, 'smartsales:reauth')
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('stops re-signing after 3 reauth requests in a minute', async () => {
    const { f, win } = await started()
    for (let i = 0; i < 5; i++) await send(POD, (document.querySelector('iframe') as HTMLIFrameElement | null)?.contentWindow ?? win, { type: 'smartsales:reauth' })
    expect(f.mock.calls.length).toBeLessThanOrEqual(4)
    expect(await screen.findByText(/Could not keep you signed in/)).toBeTruthy()
  })

  it('never posts anything to the frame', async () => {
    const { win } = await started()
    const spy = vi.spyOn(win as Window, 'postMessage')
    await send(POD, win, { type: 'smartsales:ready' })
    expect(spy).not.toHaveBeenCalled()
  })

  it('schema: only the two payload-free typed messages are accepted', () => {
    expect(parsePodMessage({ type: 'smartsales:reauth' })).toEqual({ type: 'smartsales:reauth' })
    expect(parsePodMessage({ type: 'smartsales:ready' })).toEqual({ type: 'smartsales:ready' })
    for (const bad of [null, 'x', [], {}, { type: 1 }, { type: 'smartsales:reauth', token: 't' }, { type: 'smartsales:key', key: 'sk-1' }, { type: 'x'.repeat(100) }]) {
      expect(parsePodMessage(bad), JSON.stringify(bad)).toBeNull()
    }
    const w = {}
    expect(acceptPodMessage({ origin: POD, source: w, data: { type: 'smartsales:ready' } }, POD, w)).not.toBeNull()
    expect(acceptPodMessage({ origin: POD, source: w, data: { type: 'smartsales:ready' } }, null, w)).toBeNull()
    expect(acceptPodMessage({ origin: POD, source: {}, data: { type: 'smartsales:ready' } }, POD, w)).toBeNull()
  })
})

describe('customer switch and sign-out', () => {
  it('destroys the frame when the customer id changes (remount) and when the component unmounts', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ok(1)))
    const { container, rerender, unmount } = setup()
    fireEvent.click(screen.getByText('Start Advanced AI'))
    await waitFor(() => expect(container.querySelector('iframe')).toBeTruthy())
    rerender(<AdvancedAI key="user_2" customerId="user_2" onBackToFree={() => {}} />)
    expect(container.querySelector('iframe')).toBeNull()
    expect(screen.getByRole('button', { name: 'Start Advanced AI' })).toBeTruthy()
    unmount()
    expect(document.querySelector('iframe')).toBeNull()
  })

  it('logoutPod calls the pod (credentials included) only when the deployment says it answers CORS', async () => {
    const f = vi.fn(async () => new Response('{}', { status: 200 })) as unknown as typeof fetch
    expect(await logoutPod(POD, f)).toBe(false)
    expect(f).not.toHaveBeenCalled()
    process.env.NEXT_PUBLIC_SMARTSALES_LOGOUT_CORS = '1'
    try {
      expect(await logoutPod(POD, f)).toBe(true)
      expect(f).toHaveBeenCalledWith(`${POD}/api/host/logout`, expect.objectContaining({ method: 'POST', credentials: 'include' }))
      expect(await logoutPod(null, f)).toBe(false)
      expect(await logoutPod(POD, vi.fn(async () => { throw new Error('cors') }) as unknown as typeof fetch)).toBe(false)
    } finally { delete process.env.NEXT_PUBLIC_SMARTSALES_LOGOUT_CORS }
  })
})

describe('progress stages', () => {
  it('moves starting -> waking -> slow -> timeout', () => {
    expect([0, 5_000, 45_000, BEAM_START_TIMEOUT_MS].map(stageForElapsed)).toEqual(['starting', 'waking', 'slow', 'timeout'])
  })
})
