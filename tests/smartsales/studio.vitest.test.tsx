// @vitest-environment jsdom
/**
 * The SmartSales AI studio: access gate, tabs, and the cost rule. Free Practice, Local AI, Academy, Library, Progress and Settings must
 * work with ZERO requests to the hosted server or OpenAI; only Advanced AI after its button may reach /api/smartsales/session.
 * The panels other agents own are replaced by thin stubs that follow the agreed contract (customerId, onPractice).
 */
import React from 'react'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

const clerk = { userId: 'user_1' as string | null, isLoaded: true }
const access = { hasSmartSalesAI: true, isSuperUser: false, openUpgradeModal: vi.fn() }
const openSignIn = vi.fn()
vi.mock('@clerk/nextjs', () => ({ useAuth: () => clerk, useClerk: () => ({ openSignIn }) }))
vi.mock('@/access/SmartVideoAccessProvider', () => ({ useSmartVideoAccess: () => access }))

const seen: Record<string, string[]> = {}
const stub = (name: string, extra?: (p: { customerId: string; onPractice?: (x: Record<string, unknown>) => void }) => React.ReactNode) => ({
  [name]: (p: { customerId: string; onPractice?: (x: Record<string, unknown>) => void }) => {
    (seen[name] ||= []).push(p.customerId)
    return <div data-testid={name}>{name}:{p.customerId}{extra?.(p)}</div>
  },
})
vi.mock('@/src/components/SmartSales/FreePractice', () => { const m = stub('FreePractice'); return { ...m, default: m.FreePractice } })
vi.mock('@/src/components/SmartSales/LocalAI', () => { const m = stub('LocalAI', (p) => <span data-testid="localai-context">{JSON.stringify((p as { context?: unknown }).context ?? {})}</span>); return { ...m, default: m.LocalAI } })
vi.mock('@/src/components/SmartSales/SmartSalesAcademy', () => {
  const m = stub('SmartSalesAcademy', (p) => <button onClick={() => p.onPractice?.({ lessonId: 'm-3', industryId: 'dentists', objectionId: 'too-expensive', difficulty: 'hard' })}>practise lesson</button>)
  return { ...m, default: m.SmartSalesAcademy }
})
vi.mock('@/src/components/SmartSales/SmartSalesPracticeLibrary', () => { const m = stub('SmartSalesPracticeLibrary'); return { ...m, default: m.SmartSalesPracticeLibrary } })
vi.mock('@/src/components/SmartSales/SmartSalesDashboard', () => { const m = stub('SmartSalesDashboard'); return { ...m, default: m.SmartSalesDashboard } })

import SmartSales from '@/src/apps/smartsales/SmartSales'
import SmartSalesPage from '@/src/components/SmartSales/SmartSalesPage'

const POD = 'https://smartsales.smartvid.app'
let urls: string[]
const bodies: string[] = []
function stubFetch(handler: (url: string, init?: RequestInit) => unknown = () => ({})) {
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    urls.push(`${init?.method || 'GET'} ${url}`)
    if (init?.body) bodies.push(String(init.body))
    const body = handler(url, init) as { __status?: number }
    return { ok: !body.__status, status: body.__status || 200, json: async () => body }
  })
  vi.stubGlobal('fetch', f)
  return f
}
beforeEach(() => { urls = []; bodies.length = 0; for (const k of Object.keys(seen)) delete seen[k]; localStorage.clear(); clerk.userId = 'user_1'; access.hasSmartSalesAI = true; access.isSuperUser = false; access.openUpgradeModal.mockReset() })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const tab = (name: string) => screen.getByRole('tab', { name })

describe('SmartSales AI studio access', () => {
  it('signed out: a plain sign-in card that opens Clerk sign-in, no tabs, no purchase, no request at all', () => {
    clerk.userId = null
    const f = stubFetch()
    const { container } = render(<SmartSales />)
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(container.textContent).not.toMatch(/Unlock|add-on|upgrade|purchase|\bbuy\b/i)
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(openSignIn).toHaveBeenCalledTimes(1)
    expect(access.openUpgradeModal).not.toHaveBeenCalled()
    expect(f).not.toHaveBeenCalled()
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('is free: any signed-in customer gets every tab, with no entitlement and no purchase', () => {
    stubFetch()
    access.hasSmartSalesAI = false; access.isSuperUser = false
    render(<SmartSales />)
    expect(screen.getByRole('tablist')).toBeTruthy()
    expect(['Free Practice', 'Local AI', 'Advanced AI', 'Academy', 'Library', 'Progress', 'Settings'].every((n) => !!tab(n))).toBe(true)
    expect(access.openUpgradeModal).not.toHaveBeenCalled()
  })
})

describe('SmartSales AI studio tabs', () => {
  it('opens on Free Practice with the seven tabs, keeping SmartVideo branding free of developer text', async () => {
    stubFetch()
    const { container } = render(<SmartSales />)
    expect(['Free Practice', 'Local AI', 'Advanced AI', 'Academy', 'Library', 'Progress', 'Settings'].map((n) => tab(n).getAttribute('aria-selected')))
      .toEqual(['true', 'false', 'false', 'false', 'false', 'false', 'false'])
    expect(await screen.findByTestId('FreePractice')).toBeTruthy()
    expect(container.textContent).not.toMatch(/beam|décroche|decroche|SMARTSALES_|vite_|env\b/i)
  })

  it('Free, Local, Academy, Library, Progress and Settings make no request to the hosted server, OpenAI or the session route', async () => {
    const f = stubFetch((url) => (url === '/api/auth/openai-key' ? { configured: true, masked: 'sk-proj-••••••••••••••', updatedAt: null } : {}))
    const { container } = render(<SmartSales />)
    for (const [name, id] of [['Free Practice', 'FreePractice'], ['Local AI', 'LocalAI'], ['Academy', 'SmartSalesAcademy'], ['Library', 'SmartSalesPracticeLibrary'], ['Progress', 'SmartSalesDashboard']] as const) {
      fireEvent.click(tab(name))
      expect((await screen.findByTestId(id)).textContent).toContain('user_1')
    }
    fireEvent.click(tab('Settings'))
    expect(await screen.findByText('Which modes need a key')).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/sk-proj-/)).toBeTruthy())
    expect(container.querySelector('iframe')).toBeNull()
    for (const call of urls) {
      expect(call, call).not.toContain(POD)
      expect(call).not.toMatch(/openai\.com|\/api\/smartsales\//)
    }
    expect(f).toHaveBeenCalledTimes(1) // only this app's own masked key status
  })

  it('Advanced AI tab: no request and no frame until Start Advanced AI is clicked', async () => {
    const f = stubFetch((url) => (url === '/api/smartsales/session' ? { url: `${POD}/api/host/sso/exchange?token=t` } : {}))
    const { container } = render(<SmartSales />)
    fireEvent.click(tab('Advanced AI'))
    expect(await screen.findByRole('button', { name: 'Start Advanced AI' })).toBeTruthy()
    expect(f).not.toHaveBeenCalled()
    expect(container.querySelector('iframe')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Start Advanced AI' }))
    await waitFor(() => expect(container.querySelector('iframe')).toBeTruthy())
    expect(urls).toEqual(['POST /api/smartsales/session'])
  })

  it('keeps a started Advanced AI frame alive while the customer looks at another tab', async () => {
    stubFetch((url) => (url === '/api/smartsales/session' ? { url: `${POD}/api/host/sso/exchange?token=t` } : {}))
    const { container } = render(<SmartSales />)
    fireEvent.click(tab('Advanced AI'))
    fireEvent.click(await screen.findByRole('button', { name: 'Start Advanced AI' }))
    await waitFor(() => expect(container.querySelector('iframe')).toBeTruthy())
    fireEvent.click(tab('Academy'))
    expect(container.querySelector('iframe')).toBeTruthy()
    expect(urls).toEqual(['POST /api/smartsales/session'])
  })

  it('a deep link (?intent=practice&source=leadfinder…) lands on Advanced AI and still waits for the click; context goes in the POST body', async () => {
    const f = stubFetch((url) => (url === '/api/smartsales/session' ? { url: `${POD}/x` } : {}))
    render(<SmartSalesPage customerId="user_1" initialSearch="?intent=practice&source=leadfinder&businessId=b1&businessName=Acme&junk=1" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Start Advanced AI' }))
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1))
    expect(JSON.parse(bodies[0])).toEqual({ context: { source: 'leadfinder', businessId: 'b1', businessName: 'Acme' } })
  })

  it('Academy asks to practise: the studio goes to Free Practice', async () => {
    stubFetch()
    render(<SmartSales />)
    fireEvent.click(tab('Academy'))
    fireEvent.click(await screen.findByText('practise lesson'))
    expect(tab('Free Practice').getAttribute('aria-selected')).toBe('true')
  })

  it('Academy practice reaches Local AI too: it receives the lesson context', async () => {
    stubFetch()
    render(<SmartSales />)
    fireEvent.click(tab('Academy'))
    fireEvent.click(await screen.findByText('practise lesson'))
    fireEvent.click(tab('Local AI'))
    const ctx = JSON.parse((await screen.findByTestId('localai-context')).textContent || '{}')
    expect(ctx).toMatchObject({ source: 'academy', lessonId: 'm-3', industryId: 'dentists', objectionId: 'too-expensive', difficulty: 'hard' })
  })

  it('remembers the tab per customer: another customer starts on Free Practice', async () => {
    stubFetch()
    const { unmount } = render(<SmartSales />)
    fireEvent.click(tab('Library'))
    unmount()
    render(<SmartSales />)
    await waitFor(() => expect(tab('Library').getAttribute('aria-selected')).toBe('true'))
    cleanup()
    clerk.userId = 'user_2'
    render(<SmartSales />)
    expect(tab('Free Practice').getAttribute('aria-selected')).toBe('true')
    expect((await screen.findByTestId('FreePractice')).textContent).toContain('user_2')
  })

  it('a different Clerk user remounts everything (the Advanced AI frame is destroyed)', async () => {
    stubFetch((url) => (url === '/api/smartsales/session' ? { url: `${POD}/x` } : {}))
    const { container, rerender } = render(<SmartSales />)
    fireEvent.click(tab('Advanced AI'))
    fireEvent.click(await screen.findByRole('button', { name: 'Start Advanced AI' }))
    await waitFor(() => expect(container.querySelector('iframe')).toBeTruthy())
    clerk.userId = 'user_2'
    rerender(<SmartSales />)
    expect(container.querySelector('iframe')).toBeNull()
    clerk.userId = null
    rerender(<SmartSales />)
    expect(screen.queryByRole('tablist')).toBeNull()
  })
})

describe('SmartSales AI Settings (key connection)', () => {
  const KEY = 'sk-proj-SECRET-SECRET-SECRET-1234'
  const view = (status: string, extra = {}) => ({ status, mask: status === 'connected' || status === 'replaced' ? 'sk-p…1234' : null, checkedAt: null, smartvideoKeySaved: true, smartvideoMask: 'sk-p…1234', ...extra })

  it('reads nothing from the hosted server on open; Check connection is the first (explicit) call', async () => {
    const f = stubFetch((url) => (url === '/api/auth/openai-key' ? { configured: true, masked: 'sk-proj-••••••••••••••', updatedAt: null } : view('connected')))
    render(<SmartSales />)
    fireEvent.click(tab('Settings'))
    await screen.findByText(/Saved key/)
    expect(urls).toEqual(['GET /api/auth/openai-key'])
    fireEvent.click(screen.getByRole('button', { name: 'Check connection' }))
    expect((await screen.findByTestId('key-status')).textContent).toContain('Connected')
    expect(urls[1]).toBe('GET /api/smartsales/key')
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('the connect action needs the consent box; it sends only { consent: true } and never a key, then Replace and Remove work', async () => {
    let state = view('missing')
    stubFetch((url, init) => {
      if (url === '/api/auth/openai-key') return { configured: true, masked: 'sk-proj-••••••••••••••', updatedAt: null }
      if (init?.method === 'POST') state = view('connected')
      if (init?.method === 'DELETE') state = view('removed', { mask: null })
      return state
    })
    render(<SmartSales />)
    fireEvent.click(tab('Settings'))
    const connect = await screen.findByRole('button', { name: 'Use my SmartVideo OpenAI key for Advanced AI' })
    expect((connect as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(connect)
    expect((await screen.findByTestId('key-status')).textContent).toContain('Connected')
    expect(bodies).toEqual([JSON.stringify({ consent: true })])
    expect(screen.getByRole('button', { name: 'Replace with my current SmartVideo key' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove from Advanced AI' }))
    expect((await screen.findByTestId('key-status')).textContent).toContain('Removed')
    // nothing the browser sent or showed contains a key, and no URL carries one
    expect(JSON.stringify([urls, bodies, document.body.textContent])).not.toContain(KEY)
    expect(urls.every((u) => !u.includes('sk-'))).toBe(true)
  })

  it('shows invalid, expired and a missing SmartVideo key without exposing anything raw', async () => {
    let state: Record<string, unknown> = view('invalid')
    stubFetch((url) => (url === '/api/auth/openai-key' ? { configured: false, masked: null, updatedAt: null } : state))
    const openApi = vi.fn()
    render(<SmartSalesPage customerId="user_1" onOpenApiSettings={openApi} initialSearch="" />)
    fireEvent.click(tab('Settings'))
    fireEvent.click(await screen.findByRole('button', { name: 'Open API settings' }))
    expect(openApi).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Check connection' }))
    expect((await screen.findByTestId('key-status')).textContent).toContain('Invalid')
    state = view('expired')
    fireEvent.click(screen.getByRole('button', { name: 'Check connection' }))
    await waitFor(() => expect(screen.getByTestId('key-status').textContent).toContain('Workspace not open'))
  })
})
