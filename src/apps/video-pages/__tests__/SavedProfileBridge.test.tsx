// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const clerk = vi.hoisted(() => ({ user: null as any }))
vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ user: clerk.user }) }))

import { SavedProfileOffer, SaveToClients } from '../SavedProfileBridge'
import { beamToVideoPages } from '@/src/shared/profileBridge/profileBridge'
import { saveProfileToClients } from '@/src/shared/profileBridge/savedProfileStore'
import { createClient, loadClients } from '@/src/shared/personalization/clientProfile'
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
  it('offers one "Use saved profile" action for this user and host, reads no website (only the owner\'s own saved-clients list), and hands over an unreviewed profile', () => {
    const fetchSpy = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })); vi.stubGlobal('fetch', fetchSpy)
    seed('user_1')
    const onUse = vi.fn()
    render(<SavedProfileOffer website="https://www.acme.example/about" onUse={onUse} />)
    expect(screen.getAllByRole('button', { name: 'Use saved profile' })).toHaveLength(1)
    expect(document.body.textContent).toMatch(/Saved today/)
    fireEvent.click(screen.getByRole('button', { name: 'Use saved profile' }))
    const [profile, , note] = onUse.mock.calls[0]
    expect(profile.approvedFields).toEqual([]); expect(profile.products.every((x: any) => !x.approved)).toBe(true)
    expect(note).toMatch(/approve/i)
    // The only request is the owner's own saved-businesses list (same origin); nothing reads the business's website and "Use" itself sends nothing.
    const urls = fetchSpy.mock.calls.map((c: any[]) => String(c[0]))
    expect(urls.every((u) => u === '/api/personalization/business-profiles')).toBe(true)
    expect(urls.length).toBe(1)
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

describe('SavedProfileOffer: device-local profiles', () => {
  const deviceLocal = () => createClient({ businessName: 'Acme Plumbing', website: 'acme.example', savedProfile: { schemaVersion: 1, savedAt: new Date().toISOString(), depth: 'deep', host: 'acme.example', profile: { name: 'Acme Plumbing', products: [{ name: 'Faucet', source_url: S }] } as any } })
  it('labels it "Saved on this device (not synced)" and "Claim for my account" stamps the owner and removes the label', () => {
    const c = deviceLocal()
    render(<SavedProfileOffer website="acme.example" onUse={() => {}} />)
    expect(document.body.textContent).toMatch(/Saved on this device \(not synced\)/)
    fireEvent.click(screen.getByRole('button', { name: 'Claim for my account' }))
    expect((loadClients().find((x) => x.id === c.id) as any).savedProfile.ownerId).toBe('user_1')
    expect(document.body.textContent).not.toMatch(/not synced/)
    expect(screen.queryByRole('button', { name: 'Claim for my account' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Use saved profile' })).toBeTruthy()
  })
  it('offers nothing, and no claim, for a profile stamped for another user', () => {
    const c = deviceLocal()
    const raw = JSON.parse(localStorage.getItem('smartvideo_clients')!); raw[c.id].savedProfile.ownerId = 'user_2'; localStorage.setItem('smartvideo_clients', JSON.stringify(raw))
    const r = render(<SavedProfileOffer website="acme.example" onUse={() => {}} />)
    expect(r.container.innerHTML).toBe('')
    expect(screen.queryByRole('button', { name: 'Claim for my account' })).toBeNull()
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
