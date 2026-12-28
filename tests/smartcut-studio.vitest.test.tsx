// @vitest-environment jsdom
// The SmartChat tab: a deployed site signs the viewer into the hosted editor through /api/smartcut/session, pauses it when nobody is
// using it, and says why when it cannot open. Signing out ends the editor's own session, on screen or not.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, act, fireEvent } from '@testing-library/react'

const clerk = vi.hoisted(() => ({ isLoaded: true, userId: 'user_1' as string | null | undefined, sessionId: 'sess_1', openSignIn: vi.fn() }))
const openUpgradeModal = vi.hoisted(() => vi.fn())
vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({ isLoaded: clerk.isLoaded, userId: clerk.userId, sessionId: clerk.sessionId }),
  useClerk: () => ({ openSignIn: clerk.openSignIn }),
}))
vi.mock('@/access/SmartVideoAccessProvider', () => ({ useSmartVideoAccess: () => ({ openUpgradeModal }) }))

import SmartChatStudio from '../components/SmartChatStudio'
import SmartCutSignOut from '../components/SmartCutSignOut'
import { rememberSmartcutSession, smartcutUserChanged } from '../src/lib/smartcutSession'

const EDITOR = 'https://editor.example.test'
const SESSION = `${EDITOR}/_gate/exchange`
const LOGOUT = [`${EDITOR}/_gate/logout`, { method: 'POST', credentials: 'include', mode: 'no-cors', keepalive: true }]
const MIN = 60_000

let answers: [number, unknown][]
let fetchImpl: ReturnType<typeof vi.fn>
let view: ReturnType<typeof render>

const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(10) })
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
async function mount(props: { projectId?: string } = {}) {
  view = render(<SmartChatStudio {...props} />)
  await settle()
}
async function authBecomes(next: Partial<typeof clerk>) {
  Object.assign(clerk, next)
  view.rerender(<SmartChatStudio />)
  await settle()
}

const frame = () => view.container.querySelector('iframe')
const src = () => frame()?.getAttribute('src') ?? null
const text = () => view.container.textContent || ''
const paused = () => text().includes('SmartCut is paused')
const button = (name: string) => view.getByRole('button', { name })
const click = async (name: string) => { fireEvent.click(button(name)); await settle() }
const sessionRequests = () => fetchImpl.mock.calls.filter(([url]) => url === '/api/smartcut/session')
const logouts = () => fetchImpl.mock.calls.filter(([url]) => String(url).endsWith('/_gate/logout'))

async function say(data: unknown, { origin = EDITOR, source = frame()!.contentWindow as Window } = {}) {
  await act(async () => { window.dispatchEvent(new window.MessageEvent('message', { data, origin, source })) })
}
/** What the gate's page and then the editor do in the frame. */
async function signIn() {
  await say({ type: 'smartcut.exchange' })
  await say({ type: 'smartcut.signed-in' })
  fireEvent.load(frame()!)
  await wait(200)
}
async function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' })
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubEnv('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'pk_test_x')
  localStorage.clear()
  Object.assign(clerk, { isLoaded: true, userId: 'user_1', sessionId: 'sess_1' })
  clerk.openSignIn.mockClear()
  openUpgradeModal.mockClear()
  answers = []
  fetchImpl = vi.fn(async (url: string) => {
    if (url !== '/api/smartcut/session') return new Response(null)
    const [status, body] = answers.shift() ?? [200, { url: SESSION, token: `token-${sessionRequests().length}` }]
    return new Response(JSON.stringify(body), { status })
  })
  vi.stubGlobal('fetch', fetchImpl)
})
afterEach(async () => {
  cleanup()
  await setHidden(false)
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('SmartChat: opening', () => {
  it('asks for the signed-in viewer\'s address only when opened, and frames it', async () => {
    expect(sessionRequests()).toHaveLength(0)
    await mount()
    expect(sessionRequests()).toHaveLength(1)
    expect((sessionRequests()[0][1] as RequestInit).method).toBe('POST')
    expect(src()).toBe(SESSION)
    expect(frame()!.getAttribute('title')).toBe('SmartChat')
  })

  it('adds the project route after the exchange address', async () => {
    await mount({ projectId: 'p 1' })
    expect(src()).toBe(`${SESSION}#/editor/p%201`)
  })

  it('ignores the build-time address on a deployed site', async () => {
    vi.stubEnv('NEXT_PUBLIC_SMARTCHAT_URL', 'https://other.example.test')
    await mount()
    expect(src()).toBe(SESSION)
  })

  it('frames the configured address directly in local development, without a session', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('NEXT_PUBLIC_SMARTCHAT_URL', 'http://localhost:6000')
    await mount({ projectId: 'p 1' })
    expect(src()).toBe('http://localhost:6000/#/editor/p%201')
    expect(sessionRequests()).toHaveLength(0)
  })

  it('says it is not available when the site has no sign-in', async () => {
    vi.stubEnv('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', '')
    await mount()
    expect(text()).toContain('SmartChat is not available yet')
    expect(frame()).toBeNull()
    expect(sessionRequests()).toHaveLength(0)
  })

  it('waits for Clerk, then asks a signed-out visitor to sign in without asking the server', async () => {
    Object.assign(clerk, { isLoaded: false, userId: undefined })
    await mount()
    expect(text()).toContain('Loading SmartChat')
    await authBecomes({ isLoaded: true, userId: null })
    expect(text()).toContain('Sign in to use SmartChat')
    expect(sessionRequests()).toHaveLength(0)
    await click('Sign in')
    expect(clerk.openSignIn).toHaveBeenCalled()
    await authBecomes({ userId: 'user_1' })
    expect(src()).toBe(SESSION)
  })

  it('after a 401, asks again only when the user or the session changes', async () => {
    answers = [[401, { error: 'UNAUTHENTICATED' }]]
    await mount()
    expect(text()).toContain('Sign in to use SmartChat')
    await authBecomes({})
    await authBecomes({})
    expect(sessionRequests()).toHaveLength(1)
    await authBecomes({ sessionId: 'sess_2' })
    expect(sessionRequests()).toHaveLength(2)
    expect(src()).toBe(SESSION)
  })

  it('on 403 shows why and opens the upgrade window once', async () => {
    answers = [[403, { error: 'PAYMENT_REQUIRED' }]]
    await mount()
    expect(text()).toContain('SmartChat is included with paid SmartVideo GO access')
    expect(frame()).toBeNull()
    expect(openUpgradeModal.mock.calls).toEqual([['smartchat']])
    await authBecomes({})
    expect(openUpgradeModal).toHaveBeenCalledTimes(1)
    await click('Unlock')
    expect(openUpgradeModal).toHaveBeenCalledTimes(2)
  })

  it('the upgrade window it opens sells SmartVideo GO at the pricing section', async () => {
    const { default: fs } = await import('node:fs')
    const modal = fs.readFileSync('src/access/UpgradeModal.tsx', 'utf8')
    expect(modal).toContain("process.env.NEXT_PUBLIC_SMARTVIDEO_GO_CHECKOUT_URL || '/#pricing'")
    expect(fs.readFileSync('components/landing/LandingPage.js', 'utf8')).toContain('<section id="pricing"')
  })

  it('says it is not available yet on 503 not_configured', async () => {
    answers = [[503, { error: 'not_configured' }]]
    await mount()
    expect(text()).toContain('SmartChat is not available yet')
    expect(frame()).toBeNull()
  })

  it('shows the error with Retry for any other failure, and Retry asks again', async () => {
    answers = [[502, { error: 'clerk_unavailable' }]]
    await mount()
    expect(text()).toContain('SmartChat did not load')
    await click('Retry')
    expect(src()).toBe(SESSION)
    expect(sessionRequests()).toHaveLength(2)
  })

  it('refuses to frame an address that is not https', async () => {
    answers = [[200, { url: 'javascript:alert(1)', token: 'x' }]]
    await mount()
    expect(frame()).toBeNull()
    expect(text()).toContain('SmartChat did not load')
  })

  it('gives up with Retry when the frame never loads', async () => {
    await mount()
    await wait(30_000)
    expect(frame()).toBeNull()
    expect(text()).toContain('SmartChat did not load')
  })

  it('reveals the frame once it loads and then leaves it alone', async () => {
    await mount()
    fireEvent.load(frame()!) // the gate's sign-in page
    await wait(200)
    expect(text()).toContain('Loading SmartChat')
    await signIn()
    expect(text()).not.toContain('Loading SmartChat')
    await wait(60_000)
    expect(src()).toBe(SESSION)
  })

  it('gives the token to the gate\'s page only when it asks, once, and never in an address', async () => {
    await mount()
    expect(src()).not.toContain('token')
    const posted = vi.spyOn(frame()!.contentWindow as Window, 'postMessage')
    await say({ type: 'smartcut.exchange' }, { origin: 'https://evil.example.test' })
    await say({ type: 'smartcut.exchange' }, { source: window })
    expect(posted).not.toHaveBeenCalled()
    await say({ type: 'smartcut.exchange' })
    await say({ type: 'smartcut.exchange' })
    expect(posted.mock.calls).toEqual([[{ type: 'smartcut.token', token: 'token-1' }, EDITOR]])
  })

  it('shows the error with Retry when the token is refused; Retry brings a new token', async () => {
    await mount()
    await say({ type: 'smartcut.exchange' })
    await say({ type: 'smartcut.refused' })
    expect(frame()).toBeNull()
    expect(text()).toContain('SmartChat did not load')
    await click('Retry')
    const posted = vi.spyOn(frame()!.contentWindow as Window, 'postMessage')
    await signIn()
    expect(posted.mock.calls[0]).toEqual([{ type: 'smartcut.token', token: 'token-2' }, EDITOR])
    expect(text()).not.toContain('Loading SmartChat')
  })

  it('does not frame an address that came without a token', async () => {
    answers = [[200, { url: SESSION }]]
    await mount()
    expect(frame()).toBeNull()
    expect(text()).toContain('SmartChat did not load')
  })

  it('closes the editor and ends its session on sign-out, and opens a new one for another account', async () => {
    await mount()
    await authBecomes({ userId: null })
    expect(frame()).toBeNull()
    expect(text()).toContain('Sign in to use SmartChat')
    expect(logouts()).toEqual([LOGOUT])
    await authBecomes({ userId: 'user_2' })
    expect(src()).toBe(SESSION)
    expect(sessionRequests()).toHaveLength(2)
  })

  it('ends the previous account\'s session before asking for the next one', async () => {
    await mount()
    await authBecomes({ userId: 'user_2' })
    expect(fetchImpl.mock.calls.map(([url]) => url)).toEqual(['/api/smartcut/session', LOGOUT[0], '/api/smartcut/session'])
  })
})

describe('SmartChat: pause', () => {
  async function open() {
    await mount()
    await signIn() // a frame that never loads is given up on after 30 seconds
  }

  it('pauses after 5 minutes hidden, and Resume signs in again', async () => {
    await open()
    await setHidden(true)
    await wait(5 * MIN - 1000)
    expect(src()).toBe(SESSION)
    await wait(11_000)
    expect(frame()).toBeNull()
    expect(paused()).toBe(true)
    await setHidden(false)
    await click('Resume')
    fireEvent.load(frame()!)
    expect(src()).toBe(SESSION)
    expect(paused()).toBe(false)
    expect(sessionRequests()).toHaveLength(2)
  })

  it('starts the hidden time over when the tab is shown again in time', async () => {
    await open()
    for (let i = 0; i < 2; i += 1) {
      await setHidden(true)
      await wait(4 * MIN)
      await setHidden(false)
      await wait(MIN)
    }
    expect(src()).toBe(SESSION)
  })

  it('pauses after 15 minutes without input; input on the page or in the editor counts', async () => {
    await open()
    await wait(14 * MIN)
    window.dispatchEvent(new Event('keydown'))
    await wait(14 * MIN)
    await say({ type: 'smartcut.active' })
    await wait(14 * MIN)
    expect(src()).toBe(SESSION)
    await wait(MIN + 11_000)
    expect(paused()).toBe(true)
  })

  it('listens only to the editor\'s origin and only to its own frame', async () => {
    await open()
    await wait(14 * MIN)
    await say({ type: 'smartcut.active' }, { origin: 'https://evil.example.test' })
    await say({ type: 'smartcut.active' }, { source: window })
    await say({ type: 'smartcut.busy', busy: true }, { origin: 'https://evil.example.test' })
    await say({ type: 'smartcut.busy', busy: true }, { source: window })
    await wait(2 * MIN)
    expect(paused()).toBe(true)
  })

  it('never pauses while busy, and starts both clocks over when the work ends', async () => {
    await open()
    await say({ type: 'smartcut.busy', busy: true })
    await setHidden(true)
    await wait(60 * MIN)
    expect(src()).toBe(SESSION)
    await say({ type: 'smartcut.busy', busy: false })
    await wait(4 * MIN)
    expect(src()).toBe(SESSION)
    await wait(MIN + 11_000)
    expect(paused()).toBe(true)
  })

  it('forgets "busy" when the frame loads a new page', async () => {
    await open()
    await say({ type: 'smartcut.busy', busy: true })
    fireEvent.load(frame()!)
    await wait(15 * MIN + 11_000)
    expect(paused()).toBe(true)
  })
})

describe('SmartCut sign-out while SmartChat is closed', () => {
  async function watch() {
    view = render(<SmartCutSignOut />)
    await settle()
  }
  const becomes = async (userId: string | null | undefined) => {
    clerk.userId = userId
    view.rerender(<SmartCutSignOut />)
    await settle()
  }

  it('logs out of the editor, once, when Clerk signs out', async () => {
    rememberSmartcutSession(EDITOR, 'user_1')
    await watch()
    await becomes(undefined) // Clerk's in-between state
    expect(logouts()).toEqual([])
    await becomes(null)
    await becomes('user_2')
    expect(logouts()).toEqual([LOGOUT])
  })

  it('logs out on a later page load when the sign-out reloaded the page first', async () => {
    rememberSmartcutSession(EDITOR, 'user_1')
    clerk.userId = null
    await watch()
    expect(logouts()).toEqual([LOGOUT])
  })

  it('tries again later if the logout did not reach the editor', async () => {
    rememberSmartcutSession(EDITOR, 'user_1')
    fetchImpl.mockRejectedValueOnce(new TypeError('offline'))
    await smartcutUserChanged(null)
    await smartcutUserChanged(null)
    await smartcutUserChanged(null)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('does nothing for someone who never opened SmartChat', async () => {
    clerk.userId = null
    await watch()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('is mounted for every page of the app, inside Clerk', async () => {
    const fs = await import('node:fs')
    const layout = fs.readFileSync('app/layout.js', 'utf8')
    expect(layout.indexOf('<SmartCutSignOut />')).toBeGreaterThan(layout.indexOf('<ClerkProvider'))
    expect(layout.indexOf('<SmartCutSignOut />')).toBeLessThan(layout.indexOf('</ClerkProvider>'))
  })
})
