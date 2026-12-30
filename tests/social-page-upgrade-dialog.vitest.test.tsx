// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from 'vitest'
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react'
import React from 'react'

// A real (stateful) access context around the REAL page and the REAL UpgradeModal: openUpgradeModal only sets state, so the
// dialog appears only if the Social route itself renders <UpgradeModal/> (StandaloneShell, the other mount, is not on this route).
const m = vi.hoisted(() => ({ auth: { isLoaded: true, isSignedIn: true, getToken: vi.fn(async () => 'jwt') } }))
vi.mock('@clerk/nextjs', () => ({ useAuth: () => m.auth }))
vi.mock('@/shared/personalization/SocialBridge', () => ({ SocialBridge: () => null }))
vi.mock('@/access/SmartVideoAccessProvider', async () => {
  const React = await import('react')
  let state = { isOpen: false, source: 'default' }
  const subs = new Set<() => void>()
  const set = (v: typeof state) => { state = v; subs.forEach((f) => f()) }
  const useSmartVideoAccess = () => {
    const upgradeModal = React.useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state, () => state)
    return { isPaid: false, isSignedIn: true, upgradeModal, setUpgradeModal: set, openUpgradeModal: (source?: string) => set({ isOpen: true, source: source || 'default' }) }
  }
  return { useSmartVideoAccess }
})

import SocialPage from '../app/social/page'

describe('Social page: Unlock opens the upgrade dialog', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })
  it('Unlock Social and the preview tile show the dialog, and no Postmill request is made', async () => {
    const f = vi.fn(async () => ({ ok: false, status: 403, json: async () => ({ error: 'not_entitled' }) }) as never)
    vi.stubGlobal('fetch', f)
    const { container } = render(<SocialPage />)
    await waitFor(() => expect(container.querySelector('[data-social-unlock]')).not.toBeNull())
    expect(document.querySelector('h2')).toBeNull()
    const before = f.mock.calls.length
    fireEvent.click(container.querySelector('[data-social-unlock]')!)
    await waitFor(() => expect(document.querySelector('h2')?.textContent).toContain('Unlock Social'))
    expect(document.querySelector('a[href]:not([data-social-home])')).not.toBeNull()
    expect(f.mock.calls.length).toBe(before)
  })
  it('a preview tile opens it too', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 403, json: async () => ({ error: 'not_entitled' }) }) as never))
    const { container } = render(<SocialPage />)
    await waitFor(() => expect(container.querySelector('[data-social-shot]')).not.toBeNull())
    fireEvent.click(container.querySelector('[data-social-shot]')!)
    await waitFor(() => expect(document.querySelector('h2')?.textContent).toContain('Unlock Social'))
  })
})
