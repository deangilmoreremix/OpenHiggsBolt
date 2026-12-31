// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import React from 'react'
import fs from 'node:fs'
import path from 'node:path'

const m = vi.hoisted(() => ({
  auth: { isLoaded: true, isSignedIn: true as boolean, getToken: vi.fn(async () => 'jwt') },
  access: { isPaid: false, openUpgradeModal: vi.fn(), upgradeModal: { isOpen: false, source: 'default' }, setUpgradeModal: vi.fn() },
}))
vi.mock('@clerk/nextjs', () => ({ useAuth: () => m.auth }))
vi.mock('@/access/SmartVideoAccessProvider', () => ({ useSmartVideoAccess: () => m.access }))
vi.mock('@/shared/personalization/SocialBridge', () => ({ SocialBridge: () => null }))

import SocialPage from '../app/social/page'
import { SOCIAL_PREVIEW_SLIDES, socialPreviewImage } from '../components/social/SocialPreview'

const stub = (answers: Array<[number, unknown]>) => {
  const queue = [...answers]
  const f = vi.fn(async () => { const [status, body] = queue.length > 1 ? queue.shift()! : queue[0]; return { ok: status < 400, status, json: async () => body } as never })
  vi.stubGlobal('fetch', f)
  return f
}

describe('Social page: locked preview for people who have not bought', () => {
  beforeEach(() => { m.auth.isSignedIn = true; m.access.isPaid = false; m.access.openUpgradeModal.mockReset() })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('every preview image exists in public/social-preview', () => {
    for (const s of SOCIAL_PREVIEW_SLIDES) expect(fs.existsSync(path.join(process.cwd(), 'public', socialPreviewImage(s.id)))).toBe(true)
  })

  it('not_entitled: preview, no frame, exactly one server request (nothing wakes the service)', async () => {
    const f = stub([[403, { error: 'not_entitled' }]])
    const { container } = render(<SocialPage />)
    await waitFor(() => expect(container.querySelector('[data-social-preview]')).not.toBeNull())
    expect(container.querySelector('iframe')).toBeNull()
    expect(f).toHaveBeenCalledTimes(1)
    expect(container.querySelectorAll('[data-social-tab]').length).toBe(SOCIAL_PREVIEW_SLIDES.length)
    fireEvent.click(container.querySelector('[data-social-tab="designer"]')!)
    expect(container.querySelector('[data-social-shot] img')!.getAttribute('src')).toBe('/social-preview/designer.webp')
  })

  it('signed out: preview without asking the server', async () => {
    m.auth.isSignedIn = false
    const f = stub([[200, {}]])
    const { container } = render(<SocialPage />)
    await waitFor(() => expect(container.querySelector('[data-social-preview]')).not.toBeNull())
    expect(f).not.toHaveBeenCalled()
  })

  it('Unlock and the screenshot open the upgrade modal', async () => {
    stub([[403, { error: 'not_entitled' }]])
    const { container } = render(<SocialPage />)
    await waitFor(() => expect(container.querySelector('[data-social-unlock]')).not.toBeNull())
    fireEvent.click(container.querySelector('[data-social-unlock]')!)
    fireEvent.click(container.querySelector('[data-social-shot]')!)
    expect(m.access.openUpgradeModal).toHaveBeenCalledTimes(2)
    expect(m.access.openUpgradeModal).toHaveBeenCalledWith('social')
  })

  it('"I have upgraded" asks the server again and opens the real workspace', async () => {
    const f = stub([[403, { error: 'not_entitled' }], [200, { url: 'https://social.example/sso/handoff?token=t' }]])
    const { container } = render(<SocialPage />)
    await waitFor(() => expect(container.querySelector('[data-social-check-again]')).not.toBeNull())
    fireEvent.click(container.querySelector('[data-social-check-again]')!)
    await waitFor(() => expect(container.querySelector('iframe')?.getAttribute('src')).toBe('https://social.example/sso/handoff?token=t'))
    expect(f).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('Unlock Social')).toBeNull()
  })

  it('other errors are not the preview (a buyer whose workspace did not open sees the error line)', async () => {
    stub([[502, { error: 'clerk_unavailable' }]])
    const { container } = render(<SocialPage />)
    await waitFor(() => expect(container.querySelector('[data-social-status]')).not.toBeNull())
    expect(container.querySelector('[data-social-preview]')).toBeNull()
  })

  it('not_configured (production today: no Postmill service): a clear line, not an endless "Opening Social…"', async () => {
    stub([[503, { error: 'not_configured' }]])
    const { container } = render(<SocialPage />)
    await waitFor(() => expect(container.querySelector('[data-social-status]')?.textContent).toBe('Social is not set up on this site yet.'))
    expect(container.querySelector('[data-social-preview]')).toBeNull()
    expect(container.querySelector('iframe')).toBeNull()
  })
})
