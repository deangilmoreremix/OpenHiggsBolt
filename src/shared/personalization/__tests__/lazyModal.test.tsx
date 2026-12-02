// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import React from 'react'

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

  it('says so when it cannot load, and a later open can try again', async () => {
    vi.doMock('../PersonalizationModal', () => {
      throw new Error('chunk failed')
    })
    const { LazyPersonalizationModal, loadPersonalizationModal } = await freshModule()
    render(<LazyPersonalizationModal />)
    expect(await screen.findByRole('status', { name: 'Personalization could not load' })).toBeTruthy()

    // The failed attempt is not cached: once the chunk is reachable again, it loads.
    vi.doMock('../PersonalizationModal', () => ({ default: () => <div data-testid="real-modal">modal</div> }))
    await expect(loadPersonalizationModal()).resolves.toBeTruthy()
    vi.doUnmock('../PersonalizationModal')
  })
})
