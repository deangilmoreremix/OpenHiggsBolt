// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const h = vi.hoisted(() => ({ auth: { isLoaded: true, isSignedIn: false }, demo: false }))

vi.mock('@clerk/nextjs', () => ({ useAuth: () => h.auth }))
vi.mock('@/access/demoAccess', () => ({ isDemoAccessInBrowser: () => h.demo }))
vi.mock('@/shared/personalization/DemoPersonalizeProvider', () => ({
  DemoPersonalizeProvider: ({ access, children }: { access?: string; children: React.ReactNode }) => <div data-testid="provider" data-access={access}>{children}</div>,
}))

const load = async (key: string) => {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', key)
  return (await import('../LandingDemoProvider')).LandingDemoProvider
}
afterEach(() => { cleanup(); vi.unstubAllEnvs(); h.auth = { isLoaded: true, isSignedIn: false }; h.demo = false })

describe('LandingDemoProvider', () => {
  it('gives a signed-out visitor the free (anonymous) modal', async () => {
    const P = await load('pk_live_x')
    render(<P><span /></P>)
    expect(screen.getByTestId('provider').getAttribute('data-access')).toBe('anonymous')
  })

  it('stays anonymous until Clerk has loaded', async () => {
    h.auth = { isLoaded: false, isSignedIn: true }
    const P = await load('pk_live_x')
    render(<P><span /></P>)
    expect(screen.getByTestId('provider').getAttribute('data-access')).toBe('anonymous')
  })

  it('gives a signed-in visitor the full modal', async () => {
    h.auth = { isLoaded: true, isSignedIn: true }
    const P = await load('pk_live_x')
    render(<P><span /></P>)
    expect(screen.getByTestId('provider').getAttribute('data-access')).toBe('authenticated')
  })

  it('is anonymous without Clerk configured, and authenticated only for the local demo-recording access', async () => {
    const P = await load('')
    const first = render(<P><span /></P>)
    expect(screen.getByTestId('provider').getAttribute('data-access')).toBe('anonymous')
    first.unmount()
    h.demo = true
    render(<P><span /></P>)
    await screen.findByTestId('provider')
    expect(screen.getByTestId('provider').getAttribute('data-access')).toBe('authenticated')
  })
})
