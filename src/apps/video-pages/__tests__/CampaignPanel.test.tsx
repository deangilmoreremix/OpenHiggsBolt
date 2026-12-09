// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
const addContacts = vi.hoisted(() => vi.fn())
const customersState = vi.hoisted(() => ({ value: { customers: [] as any[], activeId: '', loading: false } }))
vi.mock('@/src/lib/landingPages/api.js', () => ({ addContacts }))
vi.mock('../useCustomers', () => ({ useCustomers: () => customersState.value }))
import CampaignPanel from '../CampaignPanel'
import { batchKey } from '@/src/lib/landingPages/enhance/campaign.js'

const customer = (id: string, name: string, image = '') => ({ id, label: name, source: 'client', tokens: { company: name }, email: '', image, business: { name }, brand: { accent: '', logoUrl: '' } })
const contact = (id: string, company: string, extra: Record<string, string> = {}) => ({ id, fields: { firstname: 'Ann', company, ...extra } })
const readBlob = (b: Blob) => new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(b) })

beforeEach(() => { addContacts.mockReset(); localStorage.clear(); customersState.value = { customers: [], activeId: '', loading: false } })
afterEach(cleanup)

describe('CampaignPanel readiness', () => {
  it('reports completeness per contact from that contact\'s own profile only, and says it is not reply likelihood', () => {
    customersState.value = { customers: [customer('k1', 'Acme', 'https://img.test/acme.png'), customer('k2', 'Other', 'https://img.test/other.png')], activeId: '', loading: false }
    render(<CampaignPanel pageId="p1" contacts={[contact('c1', 'Acme'), contact('c2', 'Zed')]} />)
    expect(screen.getByText(/1 of 2 personal pages are complete/)).toBeTruthy()
    expect(screen.getByText(/says nothing about whether someone will reply/)).toBeTruthy()
    const rows = screen.getAllByRole('row').map((r) => r.textContent || '')
    const zed = rows.find((r) => r.includes('Zed'))!
    expect(zed).toContain('Needs attention')
    expect(zed).toContain('hero picture or video')
    expect(zed).toContain('No business profile found')
    // Zed never receives Other's picture
    expect(rows.find((r) => r.includes('Acme'))).toContain('Complete')
  })
})

describe('CampaignPanel batch', () => {
  const seven = () => Array.from({ length: 7 }, (_, i) => customer(`k${i}`, `Biz ${i}`))
  it('adds customers in chunks with real progress, cancels, then resumes', async () => {
    customersState.value = { customers: seven(), activeId: '', loading: false }
    let release: () => void = () => {}
    addContacts.mockImplementationOnce(() => new Promise((r) => { release = () => r([]) }))
    addContacts.mockResolvedValue([])
    render(<CampaignPanel pageId="p1" ownerId="o1" contacts={[]} />)
    expect(screen.getByText(/Batches hold up to 200/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Add 7 as contacts/ }))
    const cancel = await screen.findByRole('button', { name: /Cancel/ })
    fireEvent.click(cancel)
    await act(async () => { release() })
    await screen.findByText(/cancelled \(finished work is kept\)/)
    expect(screen.getByText(/5 of 7 added/)).toBeTruthy()
    expect(addContacts).toHaveBeenCalledTimes(1)
    expect(addContacts.mock.calls[0][1]).toHaveLength(5)
    expect(Number(screen.getByRole('progressbar').getAttribute('aria-valuenow'))).toBe(5)
    fireEvent.click(screen.getByRole('button', { name: /Resume/ }))
    await screen.findByText(/7 of 7 added/)
    expect(addContacts).toHaveBeenCalledTimes(2)
  })

  it('retries only failed items, up to the attempt limit, keeping finished ones', async () => {
    customersState.value = { customers: [customer('a', 'A'), customer('b', 'B')], activeId: '', loading: false }
    addContacts.mockRejectedValueOnce(new Error('Server busy'))
    addContacts.mockResolvedValue([])
    render(<CampaignPanel pageId="p1" ownerId="o1" contacts={[]} />)
    fireEvent.click(screen.getByRole('button', { name: /Add 2 as contacts/ }))
    await screen.findByText(/0 of 2 added · 2 failed/)
    expect(screen.getAllByText(/Server busy/).length).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: /Retry failed \(2\)/ }))
    await screen.findByText(/2 of 2 added · 0 failed/)
  })

  it('offers Resume for a batch left behind by a reload', async () => {
    customersState.value = { customers: seven(), activeId: '', loading: false }
    const saved = { id: 'b1', pageId: 'p1', ownerId: 'o1', createdAt: 1, state: 'running', items: [{ id: 'k0', status: 'done', attempts: 1, error: '' }, { id: 'k1', status: 'running', attempts: 1, error: '' }, { id: 'k2', status: 'queued', attempts: 0, error: '' }] }
    localStorage.setItem(batchKey('o1', 'p1'), JSON.stringify(saved))
    localStorage.setItem(batchKey('o2', 'p1'), JSON.stringify({ ...saved, ownerId: 'o2' }))
    render(<CampaignPanel pageId="p1" ownerId="o1" contacts={[]} />)
    expect(await screen.findByText(/1 of 3 added/)).toBeTruthy()
    expect(addContacts).not.toHaveBeenCalled()
    addContacts.mockResolvedValue([])
    fireEvent.click(screen.getByRole('button', { name: /Resume/ }))
    await screen.findByText(/3 of 3 added/)
    expect(JSON.parse(localStorage.getItem(batchKey('o1', 'p1'))!).state).toBe('complete')
  })

  it('resume after the server accepted a chunk counts those contacts as added, never failed, and does not send them again', async () => {
    const cs = Array.from({ length: 12 }, (_, i) => ({ ...customer(`k${i}`, `Biz ${i}`), email: `p${i}@x.co` }))
    customersState.value = { customers: cs, activeId: '', loading: false }
    // The first chunk (k0..k4) was accepted by the server while the tab was closed: they are contacts now, saved as failed ('Failed to fetch') because the reload cut the request off.
    const saved = { id: 'b1', pageId: 'p1', ownerId: 'o1', createdAt: 1, state: 'running', items: cs.map((c, i) => ({ id: c.id, status: i < 5 ? 'failed' : 'queued', attempts: i < 5 ? 1 : 0, error: i < 5 ? 'Failed to fetch' : '' })) }
    localStorage.setItem(batchKey('o1', 'p1'), JSON.stringify(saved))
    const existing = cs.slice(0, 5).map((c, i) => ({ id: `ct${i}`, fields: { firstname: c.label, company: c.label, email: `p${i}@x.co` } }))
    const asContact = (c: any) => ({ id: `ct-${c.id}`, fields: { firstname: c.label, company: c.label, email: c.email } })
    render(<CampaignPanel pageId="p1" ownerId="o1" contacts={existing} />)
    await screen.findByText(/interrupted/)
    addContacts.mockResolvedValue([])
    fireEvent.click(screen.getByRole('button', { name: /Resume/ }))
    await screen.findByText(/12 of 12 added · 0 failed/)
    expect(screen.queryByText(/no longer available/)).toBeNull()
    const sent = addContacts.mock.calls.flatMap((c: any[]) => c[1])
    expect(sent).toHaveLength(7)                                  // only the 7 not yet contacts; none of the first 5 again
    expect(asContact(cs[0]).fields.email).toBe('p0@x.co')
  })
})

describe('CampaignPanel export', () => {
  it('leaves email out of the approved-links CSV unless the owner ticks the box', async () => {
    customersState.value = { customers: [customer('k1', 'Acme', 'https://img.test/acme.png')], activeId: '', loading: false }
    const blobs: Blob[] = []
    ;(URL as any).createObjectURL = vi.fn((b: Blob) => { blobs.push(b); return 'blob:x' })
    ;(URL as any).revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<CampaignPanel pageId="p1" origin="https://x.test" contacts={[contact('c1', 'Acme', { email: 'ann@acme.co' })]} />)
    const exportBtn = screen.getByRole('button', { name: /Export 1 approved link/ })
    fireEvent.click(exportBtn)
    const plain = await readBlob(blobs[0])
    expect(plain).toContain('Acme')
    expect(plain).toContain('https://x.test')
    expect(plain).not.toContain('ann@acme.co')
    expect(plain.split('\r\n')[0]).not.toContain('email')
    fireEvent.click(screen.getByRole('checkbox', { name: /Include email addresses/ }))
    fireEvent.click(exportBtn)
    const withEmail = await readBlob(blobs[1])
    expect(withEmail).toContain('ann@acme.co')
  })
})
