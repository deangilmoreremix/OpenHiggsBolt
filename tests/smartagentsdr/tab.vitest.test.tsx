// @vitest-environment jsdom
/**
 * The SmartAgentSDR tab has no login: it asks /api/smartagentsdr/session for a signed URL and frames it. The server is faked (no network);
 * these check what the customer sees for each answer, that no sign-in form is ever drawn, that a visitor gets the locked preview instead of
 * a sign-in notice, and the frame's "sign me in again" message.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent, act } from '@testing-library/react'
import AgentSDR from '@/src/apps/agentsdr/AgentSDR'

const POD = 'https://agentsdr.smartvid.app'
const URL1 = `${POD}/api/auth/sso/exchange?token=abc`
const reply = (status: number, body: unknown) => vi.fn(async () => ({ ok: status === 200, status, json: async () => body }))
/** A signed-in Clerk session, so the tab asks the server instead of showing the visitor preview. */
const signedIn = () => vi.stubGlobal('Clerk', { session: { getToken: async () => 'tok' } })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('SmartAgentSDR tab', () => {
  it('posts to the session route and frames the URL it returns, with no sign-in form', async () => {
    signedIn()
    const fetchMock = reply(200, { url: URL1 })
    vi.stubGlobal('fetch', fetchMock)
    const { container } = render(<AgentSDR />)
    const frame = await waitFor(() => { const f = container.querySelector('iframe'); if (!f) throw new Error('no frame'); return f })
    expect(fetchMock).toHaveBeenCalledWith('/api/smartagentsdr/session', { method: 'POST', credentials: 'same-origin' })
    expect(frame.getAttribute('src')).toBe(URL1)
    expect(frame.getAttribute('title')).toBe('SmartAgentSDR')
    expect(container.querySelector('input[type="password"], input[type="email"], form')).toBeNull()
  })

  it('a visitor (no Clerk session) sees the locked preview and never calls the endpoint', async () => {
    const fetchMock = reply(200, { url: URL1 })
    vi.stubGlobal('fetch', fetchMock)
    const { container } = render(<AgentSDR />)
    expect(await screen.findByText('Preview — unlock SmartAgentSDR to use it')).toBeTruthy()
    expect(container.querySelector('[data-agentsdr-preview]')).toBeTruthy()
    expect(container.querySelector('iframe')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('401: shows the locked preview, not a sign-in notice', async () => {
    signedIn()
    vi.stubGlobal('fetch', reply(401, { error: 'UNAUTHENTICATED' }))
    const { container } = render(<AgentSDR />)
    expect(await screen.findByText('Preview — unlock SmartAgentSDR to use it')).toBeTruthy()
    expect(container.querySelector('iframe')).toBeNull()
    expect(screen.queryByText('Sign in to use SmartAgentSDR')).toBeNull()
  })

  it('PAYMENT_REQUIRED: shows the locked preview, not a checkout notice', async () => {
    signedIn()
    vi.stubGlobal('fetch', reply(403, { error: 'PAYMENT_REQUIRED', entitlement: 'smart_agent_sdr' }))
    const { container } = render(<AgentSDR />)
    expect(await screen.findByText('Preview — unlock SmartAgentSDR to use it')).toBeTruthy()
    expect(container.querySelector('iframe')).toBeNull()
    expect(screen.queryByText('SmartAgentSDR is not in your plan')).toBeNull()
  })

  it.each([
    [403, { error: 'email_not_verified' }, 'Verify your email first'],
    [503, { error: 'not_configured' }, 'SmartAgentSDR is not set up yet'],
    [500, {}, 'Could not open SmartAgentSDR'],
  ])('%s %j: shows %s', async (status, body, title) => {
    signedIn()
    vi.stubGlobal('fetch', reply(status, body))
    render(<AgentSDR />)
    expect(await screen.findByText(title)).toBeTruthy()
  })

  it('Try again asks the server again (for example after the pod is configured)', async () => {
    signedIn()
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ error: 'not_configured' }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ url: URL1 }) })
    vi.stubGlobal('fetch', fetchMock)
    const { container } = render(<AgentSDR />)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(container.querySelector('iframe')?.getAttribute('src')).toBe(URL1))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  describe('when the frame says its session ended', () => {
    const send = (frame: HTMLIFrameElement, origin = POD, source: unknown = frame.contentWindow) =>
      act(async () => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'smartagentsdr:reauth' }, origin, source: source as MessageEventSource })) })
    async function framed() {
      signedIn()
      const fetchMock = reply(200, { url: URL1 })
      vi.stubGlobal('fetch', fetchMock)
      const { container } = render(<AgentSDR />)
      const frame = await waitFor(() => { const f = container.querySelector('iframe'); if (!f) throw new Error('no frame'); return f as HTMLIFrameElement })
      return { fetchMock, frame }
    }
    it('requests a fresh sign-in', async () => {
      const { fetchMock, frame } = await framed()
      await send(frame)
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    })
    it('ignores a message from another origin or another window', async () => {
      const { fetchMock, frame } = await framed()
      await send(frame, 'https://evil.test'); await send(frame, POD, window)
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })
    it('gives up after 3 requests in a minute, so a broken setup cannot loop', async () => {
      const { fetchMock, frame } = await framed()
      for (let i = 0; i < 3; i++) { await send(frame); await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(i + 2)) }
      await send(frame) // the 4th within a minute
      expect(await screen.findByText('Could not keep you signed in')).toBeTruthy()
      expect(fetchMock).toHaveBeenCalledTimes(4) // 1 first sign-in + 3 allowed re-sign-ins, nothing more
    })
  })
})

describe('SmartAgentSDR preview tooltips', () => {
  it('every control in the preview has one, shown on hover', async () => {
    const { container } = render(<AgentSDR />)
    await screen.findByText('Preview — unlock SmartAgentSDR to use it')
    const controls = [...container.querySelectorAll('[data-preview-action]')]
    expect(controls.filter((c) => !c.getAttribute('data-tip')).map((c) => c.textContent)).toEqual([])
    fireEvent.pointerOver(controls[0])
    expect(screen.getByRole('tooltip').textContent).toBe(controls[0].getAttribute('data-tip'))
  })
})
