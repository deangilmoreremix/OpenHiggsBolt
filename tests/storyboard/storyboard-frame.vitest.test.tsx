// @vitest-environment jsdom
/**
 * The Storyboard tab hosts the remix-new-editor studio (apps/video-outreach/storyboard.html) in an iframe.
 *  - loading: neutral placeholder, so the iframe never loads with a stale "no access"
 *  - the iframe points at the built storyboard page
 *  - the studio's access answer follows the host: paid or super user -> true, anyone else -> false
 *  - the Muapi key and a template's prompt reach the studio; its API-key prompt opens the host's popup
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { SmartVideoAccessContext } from '@/access/SmartVideoAccessProvider'
import StoryboardFrame, { STORYBOARD_APP_URL } from '@/src/apps/storyboard/StoryboardFrame'

type Ctx = NonNullable<import('react').ContextType<typeof SmartVideoAccessContext>>
const ctx = (over: Partial<Ctx> = {}): Ctx => ({
  accessResult: { state: 'paid', access: null }, accessState: null, isLoading: false, isPaid: true, isAuthenticatedUnpaid: false,
  isSignedOut: false, isSignedIn: true, hasSmartVideoViral: false, hasVideoOutreach: false, hasSmartAgentSdr: false, isSuperUser: false,
  requireEntitlement: async (_e: string, ok: () => unknown) => ok(), openUpgradeModal: vi.fn(), restoreAccess: vi.fn(),
  upgradeModal: { isOpen: false, source: 'default' }, setUpgradeModal: vi.fn(), ...over,
}) as unknown as Ctx
const renderWith = (c: Ctx, ui: ReactNode) => render(<SmartVideoAccessContext.Provider value={c}>{ui}</SmartVideoAccessContext.Provider>)
type Host = { __ovHasStoryboard?: boolean; __MUAPI_KEY__?: string; __ovOpenApiKey?: () => void }
const host = () => window as unknown as Host

beforeEach(() => { localStorage.clear(); delete host().__ovHasStoryboard; delete host().__MUAPI_KEY__ })
afterEach(() => cleanup())

describe('Storyboard frame', () => {
  it('shows a neutral placeholder while access is loading', () => {
    renderWith(ctx({ isLoading: true }), <StoryboardFrame />)
    expect(screen.getByTestId('storyboard-loading')).toBeTruthy()
    expect(screen.queryByTestId('storyboard-studio')).toBeNull()
  })

  it('embeds the built storyboard page', () => {
    renderWith(ctx(), <StoryboardFrame />)
    expect(screen.getByTitle('Storyboard Studio').getAttribute('src')).toBe(STORYBOARD_APP_URL)
    expect(STORYBOARD_APP_URL).toBe('/video-outreach-app/storyboard.html')
  })

  it.each([
    ['paid', { isPaid: true }, true],
    ['super user', { isPaid: false, isSuperUser: true }, true],
    ['signed in, not paid', { isPaid: false, isAuthenticatedUnpaid: true }, false],
    ['signed out', { isPaid: false, isSignedOut: true, isSignedIn: false }, false],
  ])('tells the studio %s -> access %s', (_label, over, expected) => {
    renderWith(ctx(over as Partial<Ctx>), <StoryboardFrame />)
    expect(host().__ovHasStoryboard).toBe(expected)
  })

  it('hands over the Muapi key in memory only', () => {
    renderWith(ctx(), <StoryboardFrame apiKey="key-abc" />)
    expect(host().__MUAPI_KEY__).toBe('key-abc')
    expect(JSON.stringify({ ...localStorage })).not.toContain('key-abc')
  })

  it('stages a template prompt as the brief for the studio', () => {
    renderWith(ctx(), <StoryboardFrame templateData={{ prompt: 'A 20-second trail shoe ad' }} />)
    const staged = JSON.parse(localStorage.getItem('sv_studio_prefill') || '{}')
    expect(staged.route).toBe('storyboard')
    expect(staged.prompt).toBe('A 20-second trail shoe ad')
  })

  it('stages nothing without a template prompt', () => {
    renderWith(ctx(), <StoryboardFrame templateData={{}} />)
    expect(localStorage.getItem('sv_studio_prefill')).toBeNull()
  })

  it("the studio's API-key prompt opens the host popup, and is removed on unmount", () => {
    const onRequestApiKey = vi.fn()
    const { unmount } = renderWith(ctx(), <StoryboardFrame onRequestApiKey={onRequestApiKey} />)
    host().__ovOpenApiKey?.()
    expect(onRequestApiKey).toHaveBeenCalledTimes(1)
    unmount()
    expect(host().__ovOpenApiKey).toBeUndefined()
  })
})
