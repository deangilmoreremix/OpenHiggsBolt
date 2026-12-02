// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import React, { act } from 'react'

vi.mock('../PersonalizationModal', () => ({ default: () => <div data-testid="real-modal">modal</div> }))

async function freshModule() {
  vi.resetModules()
  return import('../lazyModal')
}

afterEach(cleanup)

describe('lazy Personalization Modal', () => {
  it('shows a spinner first, then the modal once it has loaded', async () => {
    const { LazyPersonalizationModal } = await freshModule()
    render(<LazyPersonalizationModal />)
    expect(screen.getByRole('status', { name: 'Loading personalization' })).toBeTruthy()
    expect(await screen.findByTestId('real-modal')).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('offers Close while loading if it takes a moment', async () => {
    vi.useFakeTimers()
    try {
      vi.doMock('../PersonalizationModal', () => new Promise(() => {})) // a stalled download
      const { LazyPersonalizationModal } = await freshModule()
      const onClose = vi.fn()
      render(<LazyPersonalizationModal onClose={onClose} />)
      expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
      await act(async () => {
        vi.advanceTimersByTime(1600)
      })
      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      expect(onClose).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
      // Back to the file's default mock (doUnmock would drop that one too).
      vi.doMock('../PersonalizationModal', () => ({ default: () => <div data-testid="real-modal">modal</div> }))
    }
  })

  it('renders the modal straight away once preloaded (no spinner)', async () => {
    const { LazyPersonalizationModal, loadPersonalizationModal } = await freshModule()
    await loadPersonalizationModal()
    render(<LazyPersonalizationModal />)
    expect(screen.getByTestId('real-modal')).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('downloads the modal once, however often it is asked for', async () => {
    const { loadPersonalizationModal } = await freshModule()
    const [a, b] = await Promise.all([loadPersonalizationModal(), loadPersonalizationModal()])
    const c = await loadPersonalizationModal()
    expect(a).toBe(b)
    expect(c).toBe(a)
  })

  it('when it cannot load, offers Try again and Close (and Escape), and Try again recovers', async () => {
    vi.doMock('../PersonalizationModal', () => {
      throw new Error('chunk failed')
    })
    const { LazyPersonalizationModal } = await freshModule()
    const onClose = vi.fn()
    render(<LazyPersonalizationModal onClose={onClose} />)
    const dialog = await screen.findByRole('alertdialog', { name: 'Personalization could not load' })
    expect(dialog).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)

    // The connection is back: Try again downloads it and shows the modal.
    vi.doMock('../PersonalizationModal', () => ({ default: () => <div data-testid="real-modal">modal</div> }))
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByTestId('real-modal')).toBeTruthy()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    vi.doUnmock('../PersonalizationModal')
  })
})
