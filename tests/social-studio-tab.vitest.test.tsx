// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from 'vitest'
import { render, waitFor, cleanup, fireEvent } from '@testing-library/react'
import React from 'react'
import fs from 'node:fs'
import path from 'node:path'

const m = vi.hoisted(() => ({
  auth: { isLoaded: true, isSignedIn: true as boolean, getToken: vi.fn(async () => 'jwt') },
  access: { isPaid: false, openUpgradeModal: vi.fn() },
}))
vi.mock('@clerk/nextjs', () => ({ useAuth: () => m.auth }))
vi.mock('@/access/SmartVideoAccessProvider', () => ({ useSmartVideoAccess: () => m.access }))
vi.mock('@/shared/personalization/SocialBridge', () => ({ SocialBridge: () => null }))

import SocialStudio from '../components/social/SocialStudio'
import { TAB_GROUPS, TAB_BADGES, TAB_DESCRIPTIONS } from '../components/studioMenuGroups'

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8')

describe('SmartSocial studio tab', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('is a tab in the shell, opens in place and is in the Sell & Outreach menu group', async () => {
    const shell = read('components/StandaloneShell.js')
    expect(shell).toMatch(/\{ id: 'smartsocial', label: 'SmartSocial' \}/)
    expect(shell).toMatch(/smartsocial: 'smartsocial'/)
    expect(shell).toMatch(/activeTab === 'smartsocial' && <SocialStudio \/>/)
    expect(shell).not.toMatch(/router\.push\('\/social'\)/)
    const sell = TAB_GROUPS.find((g) => g.id === 'sell')!
    expect(sell.items).toContain('smartsocial')
    expect(sell.items.indexOf('smartsocial')).toBe(sell.items.indexOf('smartsales') + 1)
    expect(TAB_BADGES.smartsocial).toBe('Upgrade')
    expect(TAB_DESCRIPTIONS.smartsocial).toMatch(/nothing posts without your approval/)
  })

  it('an unpaid user sees the locked preview filling the tab area, with no frame and no second login', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 403, json: async () => ({ error: 'not_entitled' }) }) as never))
    const { container } = render(<SocialStudio />)
    await waitFor(() => expect(container.querySelector('[data-social-preview]')).not.toBeNull())
    expect(container.querySelector('iframe')).toBeNull()
    const root = container.querySelector('[data-social-studio]') as HTMLElement
    expect(root.style.position).toBe('absolute')
    expect(root.style.inset).toBe('0px')
    expect(root.getAttribute('role')).toBe('region')
    expect(root.getAttribute('aria-label')).toBe('SmartSocial')
    fireEvent.click(container.querySelector('[data-social-unlock]')!)
    expect(m.access.openUpgradeModal).toHaveBeenCalledWith('social')
  })

  it('a failed open shows the message with a Try again button that asks the server again', async () => {
    const fetchMock = vi.fn(async () => { throw new Error('offline') })
    vi.stubGlobal('fetch', fetchMock)
    const { container } = render(<SocialStudio />)
    await waitFor(() => expect(container.querySelector('[data-social-retry]')).not.toBeNull())
    expect(container.querySelector('[data-social-preview]')).toBeNull()
    const before = fetchMock.mock.calls.length
    fireEvent.click(container.querySelector('[data-social-retry]')!)
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(before))
  })
})
