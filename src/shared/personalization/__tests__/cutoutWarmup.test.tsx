// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'

const client = vi.hoisted(() => ({ prefetch: vi.fn(async () => undefined), cancel: vi.fn() }))
vi.mock('../backgroundRemoval/backgroundRemovalClient', () => ({
  prefetchBackgroundRemovalModel: client.prefetch,
  cancelBackgroundRemovalPrefetch: client.cancel,
}))

import { useCutoutWarmup } from '../backgroundRemoval/useCutoutWarmup'

type Props = { open: boolean; started: boolean; auto: boolean }
const render = (initial: Props) =>
  renderHook(({ open, started, auto }: Props) => useCutoutWarmup(open, started, auto), { initialProps: initial })

describe('useCutoutWarmup (background-removal model warm-up)', () => {
  beforeEach(() => {
    client.prefetch.mockClear()
    client.cancel.mockClear()
  })

  it('does not download the model when the modal only opens (e.g. /demo on page load)', () => {
    render({ open: true, started: false, auto: true })
    expect(client.prefetch).not.toHaveBeenCalled()
  })

  it('starts the download once the visitor starts finding images, and keeps it when discovery settles', () => {
    const h = render({ open: true, started: false, auto: true })
    h.rerender({ open: true, started: true, auto: true })
    expect(client.prefetch).toHaveBeenCalledTimes(1)
    h.rerender({ open: true, started: false, auto: true })
    expect(client.cancel).not.toHaveBeenCalled()
  })

  it('never downloads without consent or with auto mode off', () => {
    render({ open: true, started: true, auto: false })
    expect(client.prefetch).not.toHaveBeenCalled()
  })

  it('closing the modal stops the warm-up and re-arms the gate', () => {
    const h = render({ open: true, started: true, auto: true })
    h.rerender({ open: false, started: false, auto: true })
    expect(client.cancel).toHaveBeenCalledTimes(1)
    h.rerender({ open: true, started: false, auto: true })
    expect(client.prefetch).toHaveBeenCalledTimes(1)
  })

  it('full lifecycle: start, settle, close, then a new open waits for a new search', () => {
    const h = render({ open: true, started: false, auto: true })
    h.rerender({ open: true, started: true, auto: true })
    h.rerender({ open: true, started: false, auto: true })
    expect(client.prefetch).toHaveBeenCalledTimes(1)
    h.rerender({ open: false, started: false, auto: true })
    expect(client.cancel).toHaveBeenCalledTimes(1)
    h.rerender({ open: true, started: false, auto: true })
    expect(client.prefetch).toHaveBeenCalledTimes(1)
    h.rerender({ open: true, started: true, auto: true })
    expect(client.prefetch).toHaveBeenCalledTimes(2)
  })
})
