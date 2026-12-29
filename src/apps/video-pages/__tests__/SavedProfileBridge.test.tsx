// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const clerk = vi.hoisted(() => ({ user: null as any }))
vi.mock('@clerk/nextjs', () => ({ useUser: () => ({ user: clerk.user }) }))

import { SavedProfileOffer, SaveToClients, SwitchBusiness } from '../SavedProfileBridge'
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

describe('SwitchBusiness (in-editor switch to another saved business, ported from the Remix VP-012 QA)', () => {
  const save = (owner: string, name: string, site: string) => {
    let p: any = beamToVideoPages({ name, products: [{ name: `${name} item`, source_url: `https://${site}/` }] }, { website: site })!
    p = approveProfile(p, ['business.name'])
    saveProfileToClients(owner, p)
  }
  it('lists only this owner\'s OTHER saved businesses, filters by search, previews, and hands over an unreviewed profile without any request', () => {
    const fetchSpy = vi.fn(async () => ({ ok: false, status: 503, json: async () => ({}) })); vi.stubGlobal('fetch', fetchSpy)
    save('user_1', 'Acme Plumbing', 'acme.example'); save('user_1', 'Harbor Dental', 'harbor.example'); save('user_2', 'Secret Co', 'secret.example')
    const onUse = vi.fn()
    render(<SwitchBusiness currentWebsite="https://acme.example/" onUse={onUse} />)
    expect(document.body.textContent).toMatch(/Harbor Dental/); expect(document.body.textContent).not.toMatch(/Acme Plumbing|Secret Co/)
    fireEvent.change(screen.getByLabelText('Search saved businesses'), { target: { value: 'zzz' } })
    expect(document.body.textContent).toMatch(/No saved business matches/)
    fireEvent.change(screen.getByLabelText('Search saved businesses'), { target: { value: 'harb' } })
    fireEvent.click(document.querySelector('[data-switch-option]') as HTMLElement)
    expect(document.querySelector('[data-switch-preview]')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Review this business' }))
    const [profile, note] = onUse.mock.calls[0]
    expect(profile.approvedFields).toEqual([]); expect(note).toMatch(/No website was read/)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
  it('shows nothing signed out or with no other saved business', () => {
    save('user_1', 'Acme Plumbing', 'acme.example')
    const a = render(<SwitchBusiness currentWebsite="acme.example" onUse={() => {}} />); expect(a.container.innerHTML).toBe(''); a.unmount()
    clerk.user = null
    const b = render(<SwitchBusiness onUse={() => {}} />); expect(b.container.innerHTML).toBe('')
  })
})

describe('Save to my clients keeps the typed tagline and phone on update as well as on create (Remix VP-012 D2)', () => {
  it('copies approved name, phone and tagline to the saved client and never blanks one', () => {
    let p: any = beamToVideoPages({ name: 'Acme', phone: { value: '+1 512 555 0100', source_url: S }, brand: { slogan: 'We fix it' } }, { website: 'acme.example' })!
    p = approveProfile(p, ['business.name', 'business.phone', 'business.tagline'])
    saveProfileToClients('user_1', p)
    const c1 = loadClients().find((x: any) => x.savedProfile?.host === 'acme.example') as any
    expect(c1.phone).toMatch(/555/)
    // the owner later types a new tagline and phone in the editor; saving again updates the client's own fields
    p = { ...p, business: { ...p.business, tagline: { ...(p.business.tagline || { value: '' }), value: 'Fast, clean, kind', kind: 'owner' }, phone: { ...(p.business.phone || {}), value: '+1 512 555 0199' } } }
    saveProfileToClients('user_1', p, { resolve: 'mine' })
    const c2 = loadClients().find((x: any) => x.savedProfile?.host === 'acme.example') as any
    expect(c2.phone).toMatch(/0199/); expect(c2.tagline).toMatch(/Fast, clean, kind/)
    expect(c2.businessName).toBe('Acme')
  })
})
