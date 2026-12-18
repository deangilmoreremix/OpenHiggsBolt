// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const clerk = vi.hoisted(() => ({ user: null as any }))
vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ user: clerk.user }) }))

import { SavedProfileOffer, SaveToClients } from '../SavedProfileBridge'
import { beamToVideoPages } from '@/src/shared/profileBridge/profileBridge'
import { saveProfileToClients } from '@/src/shared/profileBridge/savedProfileStore'
import { loadClients } from '@/src/shared/personalization/clientProfile'
import { approveProfile } from '@/src/lib/landingPages/enhance/businessProfile.js'

const S = 'https://acme.example/'
const seed = (owner: string) => {
  let p: any = beamToVideoPages({ name: 'Acme Plumbing', products: [{ name: 'Faucet', source_url: S }] }, { website: 'acme.example' })!
  p = approveProfile(p, ['business.name', p.products[0].id])
  saveProfileToClients(owner, p)
}

beforeEach(() => { localStorage.clear(); clerk.user = { id: 'user_1' } })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('SavedProfileOffer', () => {
  it('offers one "Use saved profile" action for this user and host, with no network call, and hands over an unreviewed profile', () => {
    const fetchSpy = vi.fn(); vi.stubGlobal('fetch', fetchSpy)
    seed('user_1')
    const onUse = vi.fn()
    render(<SavedProfileOffer website="https://www.acme.example/about" onUse={onUse} />)
    expect(screen.getAllByRole('button', { name: 'Use saved profile' })).toHaveLength(1)
    expect(document.body.textContent).toMatch(/Saved today/)
    fireEvent.click(screen.getByRole('button', { name: 'Use saved profile' }))
    const [profile, , note] = onUse.mock.calls[0]
    expect(profile.approvedFields).toEqual([]); expect(profile.products.every((x: any) => !x.approved)).toBe(true)
    expect(note).toMatch(/approve/i)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
  it('shows nothing for another user, another host, or signed out', () => {
    seed('user_1')
    clerk.user = { id: 'user_2' }
    const a = render(<SavedProfileOffer website="acme.example" onUse={() => {}} />); expect(a.container.innerHTML).toBe(''); a.unmount()
    clerk.user = { id: 'user_1' }
    const b = render(<SavedProfileOffer website="other.example" onUse={() => {}} />); expect(b.container.innerHTML).toBe(''); b.unmount()
    clerk.user = null
    const c = render(<SavedProfileOffer website="acme.example" onUse={() => {}} />); expect(c.container.innerHTML).toBe('')
  })
})

describe('SaveToClients', () => {
  it('writes only when pressed, as this user', () => {
    const p = beamToVideoPages({ name: 'Acme', products: [{ name: 'Faucet', source_url: S }] }, { website: 'acme.example' })
    render(<SaveToClients profile={approveProfile(p, ['business.name'])} />)
    expect(loadClients()).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Save to my clients' }))
    expect(loadClients()).toHaveLength(1)
    expect((loadClients()[0] as any).savedProfile.ownerId).toBe('user_1')
    expect(screen.getByRole('status').textContent).toMatch(/Saved to your clients/)
  })
  it('is disabled when signed out', () => {
    clerk.user = null
    render(<SaveToClients profile={{ website: 'https://acme.example' }} />)
    expect((screen.getByRole('button', { name: 'Save to my clients' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
