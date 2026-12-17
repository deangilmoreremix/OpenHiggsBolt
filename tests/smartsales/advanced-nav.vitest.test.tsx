// @vitest-environment jsdom
/**
 * Advanced AI frame navigation: every original Décroche screen is reachable, only through allowlisted paths on the pod's origin, and
 * without ever waking the pod by itself. The sign-in link is redeemed once; later screens navigate the SAME session's frame.
 */
import React from 'react'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { AdvancedAI } from '@/src/components/SmartSales/AdvancedAI'
import { HOSTED_VIEWS } from '@/src/lib/smartsales/hostedRoutes'

const POD = 'https://smartsales.smartvid.app'
const exchange = (n: number) => `${POD}/api/host/sso/exchange?token=t${n}&brand=ohb`
let calls = 0
beforeEach(() => {
  calls = 0
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ url: exchange(++calls) }) })))
})
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals() })

const frame = (c: HTMLElement) => c.querySelector('iframe') as HTMLIFrameElement | null
const setup = (props: Partial<React.ComponentProps<typeof AdvancedAI>> = {}) => render(<AdvancedAI customerId="u1" onBackToFree={() => {}} {...props} />)
const nav = (id: string) => document.querySelector(`[data-hosted-view="${id}"]`) as HTMLButtonElement

describe('Advanced AI screens navigation', () => {
  it('lists every original screen, grouped, before anything is started (no request, no frame)', () => {
    const { container } = setup()
    expect(document.querySelectorAll('[data-hosted-view]').length).toBe(HOSTED_VIEWS.length)
    for (const g of ['Practise', 'Review', 'Manage', 'Account']) expect(screen.getByRole('group', { name: g })).toBeTruthy()
    expect(frame(container)).toBeNull()
    expect((fetch as unknown as ReturnType<typeof vi.fn>)).not.toHaveBeenCalled()
  })

  it('clicking a screen is the explicit start: one session request, then the frame lands on that screen after the sign-in loads', async () => {
    const onOrigin = vi.fn()
    const { container } = setup({ onOrigin })
    fireEvent.click(nav('team'))
    await waitFor(() => expect(frame(container)).toBeTruthy())
    expect((fetch as unknown as ReturnType<typeof vi.fn>)).toHaveBeenCalledTimes(1)
    expect(frame(container)!.getAttribute('src')).toBe(exchange(1)) // first the single-use sign-in link
    expect(onOrigin).toHaveBeenCalledWith(POD)
    fireEvent.load(frame(container)!) // the exchange redirected home and loaded
    await waitFor(() => expect(frame(container)!.getAttribute('src')).toBe(`${POD}/team`))
    fireEvent.load(frame(container)!)
    expect(nav('team').getAttribute('aria-current')).toBe('page')
    expect((fetch as unknown as ReturnType<typeof vi.fn>)).toHaveBeenCalledTimes(1) // no second link was minted
  })

  it('every screen navigates the live frame to exactly its allowlisted path on the pod origin, with no new session', async () => {
    const { container } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Start Advanced AI' }))
    await waitFor(() => expect(frame(container)).toBeTruthy())
    fireEvent.load(frame(container)!)
    await waitFor(() => expect(nav('home').getAttribute('aria-current')).toBe('page'))
    for (const v of HOSTED_VIEWS.filter((x) => x.id !== 'home')) {
      fireEvent.click(nav(v.id))
      await waitFor(() => expect(frame(container)!.getAttribute('src')).toBe(`${POD}${v.path}`))
      fireEvent.load(frame(container)!)
      await waitFor(() => expect(nav(v.id).getAttribute('aria-current')).toBe('page'))
    }
    expect((fetch as unknown as ReturnType<typeof vi.fn>)).toHaveBeenCalledTimes(1)
  })

  it('a ?intent=hosted&view= link only highlights the screen: nothing starts until the click, then it lands there', async () => {
    const { container } = setup({ initialView: 'offer' })
    expect(nav('offer').getAttribute('aria-current')).toBeNull() // not live yet
    expect(frame(container)).toBeNull()
    expect((fetch as unknown as ReturnType<typeof vi.fn>)).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Start Advanced AI' }))
    await waitFor(() => expect(frame(container)).toBeTruthy())
    fireEvent.load(frame(container)!)
    await waitFor(() => expect(frame(container)!.getAttribute('src')).toBe(`${POD}/offer`))
  })

  it('an external request (Progress, Settings) navigates; asking for the same screen twice works; unknown ids are ignored', async () => {
    const { container, rerender } = setup({ request: null })
    rerender(<AdvancedAI customerId="u1" onBackToFree={() => {}} request={{ id: 'progress', n: 1 }} />)
    await waitFor(() => expect(frame(container)).toBeTruthy())
    fireEvent.load(frame(container)!)
    await waitFor(() => expect(frame(container)!.getAttribute('src')).toBe(`${POD}/progress`))
    fireEvent.load(frame(container)!)
    fireEvent.click(nav('calls'))
    await waitFor(() => expect(frame(container)!.getAttribute('src')).toBe(`${POD}/calls`))
    fireEvent.load(frame(container)!)
    rerender(<AdvancedAI customerId="u1" onBackToFree={() => {}} request={{ id: 'progress', n: 2 }} />)
    await waitFor(() => expect(frame(container)!.getAttribute('src')).toBe(`${POD}/progress`))
    fireEvent.load(frame(container)!)
    rerender(<AdvancedAI customerId="u1" onBackToFree={() => {}} request={{ id: 'bogus' as never, n: 3 }} />)
    expect(frame(container)!.getAttribute('src')).toBe(`${POD}/progress`)
  })

  it('Back to free practice destroys the frame and reports no pod origin', async () => {
    const onOrigin = vi.fn()
    const { container } = setup({ onOrigin })
    fireEvent.click(nav('library'))
    await waitFor(() => expect(frame(container)).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Back to free practice' }))
    expect(frame(container)).toBeNull()
    expect(onOrigin).toHaveBeenLastCalledWith(null)
  })
})
