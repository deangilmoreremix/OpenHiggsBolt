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
const openPersonalize = vi.hoisted(() => vi.fn())
vi.mock('@/shared/personalization/DemoPersonalizeProvider', () => ({ useDemoPersonalize: () => ({ openPersonalize }) }))
vi.mock('@/components/SocialPublishModal', () => ({ default: () => null }))
import { SocialPublishContext } from '@/components/SocialPublishProvider'
import { readHandoff, clearHandoffCache } from '@/shared/crossStudio'
import StoryboardFrame, { STORYBOARD_APP_URL, buildStoryboardPersonalizeSource, buildStoryboardHandoff } from '@/src/apps/storyboard/StoryboardFrame'

type Ctx = NonNullable<import('react').ContextType<typeof SmartVideoAccessContext>>
const ctx = (over: Partial<Ctx> = {}): Ctx => ({
  accessResult: { state: 'paid', access: null }, accessState: null, isLoading: false, isPaid: true, isAuthenticatedUnpaid: false,
  isSignedOut: false, isSignedIn: true, hasSmartVideoViral: false, hasVideoOutreach: false, hasSmartAgentSdr: false, isSuperUser: false,
  requireEntitlement: async (_e: string, ok: () => unknown) => ok(), openUpgradeModal: vi.fn(), restoreAccess: vi.fn(),
  upgradeModal: { isOpen: false, source: 'default' }, setUpgradeModal: vi.fn(), ...over,
}) as unknown as Ctx
const renderWith = (c: Ctx, ui: ReactNode) => render(<SmartVideoAccessContext.Provider value={c}>{ui}</SmartVideoAccessContext.Provider>)
type Host = { __ovHasStoryboard?: boolean; __MUAPI_KEY__?: string; __ovOpenApiKey?: () => void; __ovOpenPersonalize?: (ctx?: Record<string, unknown>) => void }
const host = () => window as unknown as Host

beforeEach(() => { openPersonalize.mockReset(); localStorage.clear(); delete host().__ovHasStoryboard; delete host().__MUAPI_KEY__ })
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

  describe('Personalize bridge', () => {
    it('with no media, opens the shared modal prompt-only (what the studio always sends)', () => {
      renderWith(ctx(), <StoryboardFrame />)
      host().__ovOpenPersonalize?.({ prompt: 'A trail shoe ad', aspectRatio: '16:9' })
      expect(openPersonalize).toHaveBeenCalledTimes(1)
      const arg = openPersonalize.mock.calls[0][0]
      expect(arg.source).toMatchObject({ sourceType: 'studio-project', mediaType: 'prompt-only', sourceMedia: null, fullPrompt: 'A trail shoe ad', aspectRatio: '16:9' })
      expect(arg).toMatchObject({ originStudio: 'storyboard', access: 'authenticated', trigger: null })
    })

    it('with media, hands over the same source every other studio does', () => {
      const source = buildStoryboardPersonalizeSource({ mediaUrl: 'https://cdn.example/frame.png', prompt: 'p', title: 'T' })
      expect(source).toMatchObject({ sourceType: 'studio-project', mediaType: 'image', sourceMedia: 'https://cdn.example/frame.png', title: 'T', fullPrompt: 'p' })
      expect(source.id.startsWith('storyboard:')).toBe(true)
      expect(buildStoryboardPersonalizeSource({ mediaUrl: 'https://cdn.example/v.mp4', mediaType: 'video' }).mediaType).toBe('video')
    })

    it('passes the completion callback through, and is removed on unmount', () => {
      const onComplete = vi.fn()
      const { unmount } = renderWith(ctx(), <StoryboardFrame />)
      host().__ovOpenPersonalize?.({ onComplete })
      expect(openPersonalize.mock.calls[0][0].onComplete).toBe(onComplete)
      unmount()
      expect(host().__ovOpenPersonalize).toBeUndefined()
    })
  })

  describe('Host handoffs, key changes and cleanup', () => {
    const send = () => (window as unknown as { __ovSendToStudio?: (t: string, d: unknown) => void }).__ovSendToStudio
    beforeEach(() => { clearHandoffCache(); localStorage.clear() })

    it('"Animate" on a frame opens Video Studio with the frame as its first frame, and fires the host event', () => {
      renderWith(ctx(), <StoryboardFrame />)
      const heard = vi.fn()
      window.addEventListener('storyboard:send-to', heard)
      send()?.('video', { kind: 'frame', imageUrl: 'https://cdn.example/f1.png', prompt: 'Pan across the harbor', duration: 4, aspectRatio: '9:16' })
      window.removeEventListener('storyboard:send-to', heard)
      expect((heard.mock.calls[0][0] as CustomEvent).detail).toEqual({ target: 'video' })
      const h = readHandoff('video')
      expect(h?.firstFrameUrl).toBe('https://cdn.example/f1.png')
      expect(h?.aspectRatio).toBe('9:16')
      expect(h?.shots[0]).toMatchObject({ prompt: 'Pan across the harbor', duration: 4 })
    })

    it('a frame without a usable ratio hands over none, and a 4:3 or junk value is dropped', () => {
      expect(buildStoryboardHandoff('video', { kind: 'frame', imageUrl: 'https://cdn.example/a.png' }).aspectRatio).toBeNull()
      expect(buildStoryboardHandoff('video', { kind: 'frame', imageUrl: 'https://cdn.example/a.png', aspectRatio: '4:3' }).aspectRatio).toBeNull()
      // 4:5 is kept for Cinema Studio, which offers it, and left out for targets that do not
      const plan4x5 = { kind: 'plan' as const, plan: { projectName: 'Harbor', aspectRatio: '4:5', frames: [{ prompt: 'x' }] } }
      expect(buildStoryboardHandoff('cinema', plan4x5).aspectRatio).toBe('4:5')
      expect(buildStoryboardHandoff('video', { kind: 'frame', imageUrl: 'https://cdn.example/a.png', aspectRatio: '4:5' }).aspectRatio).toBeNull()
    })

    it('"Publish" on a frame opens the app\'s social publisher with a web URL, and ignores anything else', () => {
      const openPublish = vi.fn()
      const value = { openPublish, closePublish: vi.fn(), openSocialPublisher: vi.fn() }
      render(<SmartVideoAccessContext.Provider value={ctx()}><SocialPublishContext.Provider value={value}><StoryboardFrame /></SocialPublishContext.Provider></SmartVideoAccessContext.Provider>)
      const open = (window as unknown as { __ovOpenPublish?: (o: Record<string, unknown>) => void }).__ovOpenPublish
      open?.({ mediaUrl: 'https://cdn.example/f1.png', mediaType: 'image', title: 'Harbor' })
      open?.({ mediaUrl: 'data:image/png;base64,AAAA' })
      open?.({ mediaUrl: 'javascript:alert(1)' })
      expect(openPublish).toHaveBeenCalledTimes(1)
      expect(openPublish).toHaveBeenCalledWith({ mediaUrl: 'https://cdn.example/f1.png', mediaType: 'image', title: 'Harbor' })
    })

    it('has no publish bridge when the app has no social publisher, and removes it on unmount', () => {
      renderWith(ctx(), <StoryboardFrame />)
      expect((window as unknown as { __ovOpenPublish?: unknown }).__ovOpenPublish).toBeUndefined()
      const value = { openPublish: vi.fn(), closePublish: vi.fn(), openSocialPublisher: vi.fn() }
      const { unmount } = render(<SmartVideoAccessContext.Provider value={ctx()}><SocialPublishContext.Provider value={value}><StoryboardFrame /></SocialPublishContext.Provider></SmartVideoAccessContext.Provider>)
      expect(typeof (window as unknown as { __ovOpenPublish?: unknown }).__ovOpenPublish).toBe('function')
      unmount()
      expect((window as unknown as { __ovOpenPublish?: unknown }).__ovOpenPublish).toBeUndefined()
    })

    it('the storyboard plan opens Cinema Studio with one shot per frame, dropping inline images', () => {
      const h = buildStoryboardHandoff('cinema', { kind: 'plan', plan: { projectName: 'Harbor', aspectRatio: '9:16', duration: 9, frames: [
        { prompt: 'Dawn', duration: 4, imageUrl: 'data:image/png;base64,AAAA' }, { prompt: 'Noon', duration: 5, imageUrl: 'https://cdn.example/f2.png' }] } })
      expect(h).toMatchObject({ target: 'cinema', from: 'storyboard', projectName: 'Harbor', aspectRatio: '9:16', episodeDuration: 9, firstFrameUrl: 'https://cdn.example/f2.png' })
      expect(h.shots.map((x) => x.frameUrl)).toEqual([undefined, 'https://cdn.example/f2.png'])
      expect(h.combinedPrompt).toBe('Dawn\n\nNoon')
    })

    it('clears the in-memory key when the host key is removed', () => {
      const { rerender } = renderWith(ctx(), <StoryboardFrame apiKey="key-one-1234" />)
      expect(host().__MUAPI_KEY__).toBe('key-one-1234')
      rerender(<SmartVideoAccessContext.Provider value={ctx()}><StoryboardFrame apiKey="" /></SmartVideoAccessContext.Provider>)
      expect(host().__MUAPI_KEY__).toBeUndefined()
    })

    it('keeps shot and episode lengths finite, positive and at most ten minutes', () => {
      const h = buildStoryboardHandoff('cinema', { kind: 'plan', plan: { duration: 99999, frames: [{ prompt: 'a', duration: -3 }, { prompt: 'b', duration: 99999 }, { prompt: 'c', duration: Number.NaN }, { prompt: 'd', duration: 2.5 }] } })
      expect(h.shots.map((x) => x.duration)).toEqual([5, 600, 5, 2.5])
      expect(h.episodeDuration).toBe(600)
      const open = buildStoryboardHandoff('cinema', { kind: 'plan', plan: { duration: -1, frames: [{ prompt: 'a', duration: 4 }] } })
      expect(open.episodeDuration).toBe(4)
    })

    it('removes the send-to bridge on unmount', () => {
      const { unmount } = renderWith(ctx(), <StoryboardFrame />)
      expect(send()).toBeTypeOf('function')
      unmount()
      expect(send()).toBeUndefined()
    })

    it('tells the studio to re-read the keys when the host key changes', () => {
      const { rerender } = renderWith(ctx(), <StoryboardFrame apiKey="key-one-1234" />)
      const win = (screen.getByTitle('Storyboard Studio') as HTMLIFrameElement).contentWindow as Window
      const post = vi.spyOn(win, 'postMessage')
      rerender(<SmartVideoAccessContext.Provider value={ctx()}><StoryboardFrame apiKey="key-two-5678" /></SmartVideoAccessContext.Provider>)
      expect(post).toHaveBeenCalledWith({ type: 'ov:keys-changed' }, window.location.origin)
    })

    it('runs the studio cleanup (saving pending edits) before the frame is removed', () => {
      const { unmount } = renderWith(ctx(), <StoryboardFrame />)
      const win = (screen.getByTitle('Storyboard Studio') as HTMLIFrameElement).contentWindow as unknown as { __ovCleanup?: () => void }
      const cleanupSpy = vi.fn()
      win.__ovCleanup = cleanupSpy
      unmount()
      expect(cleanupSpy).toHaveBeenCalledTimes(1)
    })
  })
})
