// @vitest-environment jsdom
/**
 * Everyone can open Video Outreach and look at it; only buyers can use it.
 *  - no purchase: a read-only sample, every control opens the upgrade prompt, and no /api/outreach call is made
 *  - loading: neutral placeholder (no flash of the sample for a buyer)
 *  - buyer / super user: the working studio
 *  - the server says "payment required" (a lapsed purchase): the upgrade prompt opens
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { SmartVideoAccessContext } from '@/access/SmartVideoAccessProvider'
import UpgradeModal from '@/access/UpgradeModal'

const api = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn(), get: vi.fn(), update: vi.fn(), remove: vi.fn(), addRecipients: vi.fn(), updateRecipient: vi.fn(), removeRecipient: vi.fn() }))
vi.mock('@/src/lib/outreach/api', () => ({ outreachApi: api }))
vi.mock('@/src/apps/video-pages/MediaChooser', () => ({ default: () => null }))
vi.mock('../../src/apps/video-pages/MediaChooser', () => ({ default: () => null }))

import VideoOutreachStudio from '@/src/apps/video-outreach/VideoOutreachStudio'

type Ctx = NonNullable<import('react').ContextType<typeof SmartVideoAccessContext>>
const openUpgradeModal = vi.fn()
const ctx = (over: Partial<Ctx> = {}): Ctx => ({
  accessResult: { state: 'paid', access: null }, accessState: null, isLoading: false, isPaid: true, isAuthenticatedUnpaid: false,
  isSignedOut: false, isSignedIn: true, hasSmartVideoViral: false, hasVideoOutreach: false, isSuperUser: false,
  requireEntitlement: async (_e: string, ok: () => unknown) => ok(), openUpgradeModal, restoreAccess: vi.fn(),
  upgradeModal: { isOpen: false, source: 'default' }, setUpgradeModal: vi.fn(), ...over,
}) as unknown as Ctx
const renderWith = (c: Ctx, ui: ReactNode) => render(<SmartVideoAccessContext.Provider value={c}>{ui}</SmartVideoAccessContext.Provider>)

beforeEach(() => { Object.values(api).forEach((f) => f.mockReset()); openUpgradeModal.mockReset() })
afterEach(() => { cleanup(); vi.unstubAllEnvs() })

describe('without the purchase', () => {
  it('shows a read-only sample and explains it is sold separately', () => {
    renderWith(ctx(), <VideoOutreachStudio />)
    expect(screen.getByTestId('video-outreach-preview')).toBeTruthy()
    expect(screen.getByText('Video Outreach is sold separately')).toBeTruthy()
    expect(screen.getByTestId('outreach-sample-preview').textContent).toContain('Hi Ann') // real merge logic on sample data
    expect(screen.queryByTestId('video-outreach-studio')).toBeNull()
  })

  it('makes no /api/outreach call at all', () => {
    renderWith(ctx(), <VideoOutreachStudio />)
    Object.values(api).forEach((f) => expect(f).not.toHaveBeenCalled())
  })

  it('every action opens the upgrade prompt for Video Outreach', () => {
    renderWith(ctx(), <VideoOutreachStudio />)
    const targets = [
      screen.getByRole('button', { name: /New campaign/ }),
      screen.getByTestId('outreach-unlock'),
      screen.getByRole('button', { name: /Import CSV/ }),
      screen.getByRole('button', { name: /Export mail-merge CSV/ }),
      screen.getAllByRole('button', { name: /^Email$/ })[0],
      screen.getAllByRole('button', { name: 'Copy message' })[0],
      screen.getByDisplayValue('Spring promo (sample)'),
      screen.getByRole('button', { name: /Your video goes here/ }),
    ]
    targets.forEach((el) => fireEvent.click(el))
    expect(openUpgradeModal).toHaveBeenCalledTimes(targets.length)
    expect(openUpgradeModal.mock.calls.every((c) => c[0] === 'video-outreach')).toBe(true)
    Object.values(api).forEach((f) => expect(f).not.toHaveBeenCalled())
  })

  it('the sample cannot be edited', () => {
    renderWith(ctx(), <VideoOutreachStudio />)
    expect((screen.getByDisplayValue('Spring promo (sample)') as HTMLInputElement).readOnly).toBe(true)
  })

  it('a GO-Viral buyer still sees only the sample: it is a separate product', () => {
    renderWith(ctx({ hasSmartVideoViral: true }), <VideoOutreachStudio />)
    expect(screen.getByTestId('video-outreach-preview')).toBeTruthy()
  })
})

describe('while access is loading', () => {
  it('shows neither the sample nor the studio, and calls nothing', () => {
    renderWith(ctx({ isLoading: true }), <VideoOutreachStudio />)
    expect(screen.getByTestId('video-outreach-loading')).toBeTruthy()
    expect(screen.queryByTestId('video-outreach-preview')).toBeNull()
    expect(screen.queryByTestId('video-outreach-studio')).toBeNull()
    Object.values(api).forEach((f) => expect(f).not.toHaveBeenCalled())
  })
})

describe('with the purchase', () => {
  it('a buyer gets the working studio, loading their own campaigns', async () => {
    api.list.mockResolvedValue([])
    renderWith(ctx({ hasVideoOutreach: true }), <VideoOutreachStudio />)
    expect(screen.getByTestId('video-outreach-studio')).toBeTruthy()
    expect(screen.queryByTestId('video-outreach-preview')).toBeNull()
    await waitFor(() => expect(screen.getByText('No campaigns yet')).toBeTruthy())
    expect(api.list).toHaveBeenCalledTimes(1)
    expect(openUpgradeModal).not.toHaveBeenCalled()
  })

  it('the super user gets the working studio', async () => {
    api.list.mockResolvedValue([])
    renderWith(ctx({ isSuperUser: true }), <VideoOutreachStudio />)
    expect(screen.getByTestId('video-outreach-studio')).toBeTruthy()
    await waitFor(() => expect(api.list).toHaveBeenCalled())
  })

  it('if the server answers payment required (a lapsed purchase) the upgrade prompt opens', async () => {
    api.list.mockRejectedValue(Object.assign(new Error('Video Outreach is sold separately'), { status: 403, paymentRequired: true }))
    renderWith(ctx({ hasVideoOutreach: true }), <VideoOutreachStudio />)
    await waitFor(() => expect(openUpgradeModal).toHaveBeenCalledWith('video-outreach'))
    expect(screen.getByRole('status').textContent).toContain('sold separately')
  })

  it('an ordinary error does not open the upgrade prompt', async () => {
    api.list.mockRejectedValue(Object.assign(new Error('Request failed (500)'), { status: 500, paymentRequired: false }))
    renderWith(ctx({ hasVideoOutreach: true }), <VideoOutreachStudio />)
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Request failed (500)'))
    expect(openUpgradeModal).not.toHaveBeenCalled()
  })
})

describe('upgrade modal', () => {
  const modal = (source: string) => renderWith(ctx({ upgradeModal: { isOpen: true, source } }), <UpgradeModal />)

  it('sells Video Outreach for the video-outreach source, with its own checkout link', () => {
    vi.stubEnv('NEXT_PUBLIC_VIDEO_OUTREACH_CHECKOUT_URL', 'https://buy.example.com/outreach')
    modal('video-outreach')
    expect(screen.getByRole('heading', { name: /Unlock Video Outreach/ })).toBeTruthy()
    expect(screen.getByText(/Video Outreach is sold separately/)).toBeTruthy()
    const buy = screen.getByRole('link', { name: 'Unlock Video Outreach' }) as HTMLAnchorElement
    expect(buy.getAttribute('href')).toBe('https://buy.example.com/outreach')
  })

  it('falls back to the pricing section when no checkout link is configured', () => {
    modal('video-outreach')
    expect((screen.getByRole('link', { name: 'Unlock Video Outreach' }) as HTMLAnchorElement).getAttribute('href')).toBe('/#pricing')
  })

  it('also answers to the entitlement key', () => {
    modal('video_outreach')
    expect(screen.getByRole('heading', { name: /Unlock Video Outreach/ })).toBeTruthy()
  })

  it('GO-Viral and the default modal are unchanged', () => {
    modal('go-ai-viral')
    expect(screen.getByRole('link', { name: 'Unlock GO-Viral' })).toBeTruthy()
    cleanup()
    modal('default')
    expect(screen.getByRole('link', { name: 'Unlock SmartVideo GO' })).toBeTruthy()
  })
})
