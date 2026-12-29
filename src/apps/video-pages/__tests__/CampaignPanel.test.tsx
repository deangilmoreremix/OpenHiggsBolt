// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
const addContacts = vi.hoisted(() => vi.fn())
const setContactVariant = vi.hoisted(() => vi.fn())
const clearContactVariant = vi.hoisted(() => vi.fn())
const customersState = vi.hoisted(() => ({ value: { customers: [] as any[], activeId: '', loading: false } }))
vi.mock('@/src/lib/landingPages/api.js', () => ({ addContacts, setContactVariant, clearContactVariant }))
vi.mock('../useCustomers', () => ({ useCustomers: () => customersState.value }))
import CampaignPanel from '../CampaignPanel'
import { batchKey } from '@/src/lib/landingPages/enhance/campaign.js'

const customer = (id: string, name: string, image = '') => ({ id, label: name, source: 'client', tokens: { company: name }, email: '', image, business: { name }, brand: { accent: '', logoUrl: '' } })
const contact = (id: string, company: string, extra: Record<string, string> = {}) => ({ id, fields: { firstname: 'Ann', company, ...extra } })
const readBlob = (b: Blob) => new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(b) })

beforeEach(() => { addContacts.mockReset(); setContactVariant.mockReset(); clearContactVariant.mockReset(); localStorage.clear(); customersState.value = { customers: [], activeId: '', loading: false } })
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

describe('CampaignPanel choosing businesses (Task 09)', () => {
  it('adds only the ticked businesses, each once, with the count in the button', async () => {
    customersState.value = { customers: ['Acme', 'Beta', 'Gamma', 'Delta'].map((n, i) => customer(`k${i}`, n, `https://img.test/${n}.png`)), activeId: '', loading: false }
    addContacts.mockResolvedValue([])
    render(<CampaignPanel pageId="p1" ownerId="o1" contacts={[]} />)
    expect(screen.getByRole('button', { name: /Add 4 as contacts/ })).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Include Beta')); fireEvent.click(screen.getByLabelText('Include Delta'))
    expect(screen.getByRole('button', { name: /Add 2 as contacts/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Add 2 as contacts/ }))
    await screen.findByText(/2 of 2 added/)
    const sent = addContacts.mock.calls.flatMap((c: any[]) => c[1]).map((x: any) => x.fields.company)
    expect(sent.sort()).toEqual(['Acme', 'Gamma'])
  })
  it('Select none leaves nothing to add; Select all brings every business back', () => {
    customersState.value = { customers: ['Acme', 'Beta'].map((n, i) => customer(`k${i}`, n)), activeId: '', loading: false }
    render(<CampaignPanel pageId="p1" ownerId="o1" contacts={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Select none' }))
    expect((screen.getByRole('button', { name: /Add 0 as contacts/ }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }))
    expect(screen.getByRole('button', { name: /Add 2 as contacts/ })).toBeTruthy()
  })
  it('names businesses that share a name and fills neither page', () => {
    customersState.value = { customers: [customer('k1', 'Luna Trattoria', 'https://img.test/a.png'), customer('k2', 'Luna  Trattoria', 'https://img.test/b.png')], activeId: '', loading: false }
    render(<CampaignPanel pageId="p1" contacts={[contact('c1', 'Luna Trattoria')]} />)
    expect(screen.getByRole('note').textContent).toMatch(/More than one saved business is called/)
    const row = screen.getAllByRole('row').find((r) => (r.textContent || '').includes('Luna'))!
    expect(row.textContent).toContain('Needs attention'); expect(row.textContent).not.toContain('a.png')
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

describe('CampaignPanel personal pages (approve and save)', () => {
  const two = () => { customersState.value = { customers: [customer('k1', 'Acme', 'https://img.test/acme.png'), customer('k2', 'Beta', 'https://img.test/beta.png'), customer('k3', 'Cee', '')], activeId: '', loading: false } }
  const contacts3 = () => [contact('c1', 'Acme', { email: 'ann@acme.co' }), contact('c2', 'Beta', { firstname: 'Bea' }), contact('c3', 'Cee', { firstname: 'Cy' })]

  it('offers review and approval only for complete pages, and shows what the page would use', () => {
    two()
    render(<CampaignPanel pageId="p1" contacts={contacts3()} />)
    expect(screen.getByRole('checkbox', { name: 'Approve personal page for Ann' })).toBeTruthy()
    expect(screen.getAllByRole('checkbox', { name: /Approve personal page for/ })).toHaveLength(2)   // not for Cee (no picture)
    const acme = screen.getAllByRole('row').find((r) => (r.textContent || '').includes('Acme'))!
    expect(acme.textContent).toContain('Headline: Ann, a video for Acme')
    expect(acme.textContent).toContain('Button destinations stay as you set them')
    expect(screen.getByRole('button', { name: 'Save 0 approved pages' })).toHaveProperty('disabled', true)
  })

  it('saves only what the owner approved, one contact per request, with no email and no field the owner did not approve', async () => {
    two(); setContactVariant.mockResolvedValue({})
    const changed = vi.fn()
    render(<CampaignPanel pageId="p1" ownerId="o1" contacts={contacts3()} onContactsChanged={changed} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Approve personal page for Ann/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save 1 approved page' }))
    await screen.findByText(/1 of 1 personal pages saved · 0 failed · 0 waiting · finished/)
    expect(setContactVariant).toHaveBeenCalledTimes(1)
    const [pageId, contactId, variant] = setContactVariant.mock.calls[0]
    expect([pageId, contactId]).toEqual(['p1', 'c1'])
    expect(variant.headline).toBe('Ann, a video for Acme')
    expect(variant.heroImage).toBe('https://img.test/acme.png')
    expect(JSON.stringify(variant)).not.toContain('ann@acme.co')
    expect(changed).toHaveBeenCalled()
  })

  it('approve all ready saves every complete page and leaves the incomplete one out', async () => {
    two(); setContactVariant.mockResolvedValue({})
    render(<CampaignPanel pageId="p1" ownerId="o1" contacts={contacts3()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Approve all ready (2)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save 2 approved pages' }))
    await screen.findByText(/2 of 2 personal pages saved/)
    expect(setContactVariant.mock.calls.map((c) => c[1]).sort()).toEqual(['c1', 'c2'])
  })

  it('retries only the pages that failed, keeping the saved ones', async () => {
    two()
    setContactVariant.mockImplementation(async (_p: string, id: string) => { if (id === 'c2' && setContactVariant.mock.calls.filter((c) => c[1] === 'c2').length === 1) throw new Error('Server busy'); return {} })
    render(<CampaignPanel pageId="p1" ownerId="o1" contacts={contacts3()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Approve all ready (2)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save 2 approved pages' }))
    await screen.findByText(/1 of 2 personal pages saved · 1 failed/)
    expect(screen.getByText(/Bea: Server busy \(attempt 1 of 3\)/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Retry failed pages \(1\)/ }))
    await screen.findByText(/2 of 2 personal pages saved · 0 failed/)
    expect(setContactVariant.mock.calls.map((c) => c[1])).toEqual(['c1', 'c2', 'c2'])
  })

  it('cancels between chunks, keeps saved pages and resumes the rest', async () => {
    customersState.value = { customers: Array.from({ length: 7 }, (_, i) => customer(`k${i}`, `Biz ${i}`, `https://img.test/${i}.png`)), activeId: '', loading: false }
    let release: () => void = () => {}
    setContactVariant.mockImplementationOnce(() => new Promise((r) => { release = () => r({}) }))
    setContactVariant.mockResolvedValue({})
    render(<CampaignPanel pageId="p1" ownerId="o1" contacts={Array.from({ length: 7 }, (_, i) => contact(`c${i}`, `Biz ${i}`))} />)
    fireEvent.click(screen.getByRole('button', { name: 'Approve all ready (7)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save 7 approved pages' }))
    fireEvent.click(await screen.findByRole('button', { name: /Cancel saving/ }))
    await act(async () => { release() })
    await screen.findByText(/cancelled \(saved pages are kept\)/)
    expect(screen.getByText(/5 of 7 personal pages saved/)).toBeTruthy()
    expect(setContactVariant).toHaveBeenCalledTimes(5)
    fireEvent.click(screen.getByRole('button', { name: /Resume saving/ }))
    await screen.findByText(/7 of 7 personal pages saved/)
    expect(setContactVariant).toHaveBeenCalledTimes(7)
  })

  it('offers Resume saving for a batch left by a reload, only for the same owner', async () => {
    two(); setContactVariant.mockResolvedValue({})
    const saved = { id: 'v1', pageId: 'p1:pages', ownerId: 'o1', createdAt: 1, state: 'running', items: [{ id: 'c1', status: 'done', attempts: 1, error: '' }, { id: 'c2', status: 'running', attempts: 1, error: '' }] }
    localStorage.setItem(batchKey('o1', 'p1:pages'), JSON.stringify(saved))
    localStorage.setItem(batchKey('o2', 'p1:pages'), JSON.stringify({ ...saved, ownerId: 'o2' }))
    render(<CampaignPanel pageId="p1" ownerId="o1" contacts={contacts3()} />)
    expect(await screen.findByText(/1 of 2 personal pages saved .* interrupted/)).toBeTruthy()
    expect(setContactVariant).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Resume saving/ }))
    await screen.findByText(/2 of 2 personal pages saved/)
    expect(setContactVariant.mock.calls.map((c) => c[1])).toEqual(['c2'])
  })

  it('a saved page shows as approved with a preview link and can be removed', async () => {
    two(); clearContactVariant.mockResolvedValue({})
    const changed = vi.fn()
    const saved = { id: 'c1', fields: { firstname: 'Ann', company: 'Acme', variant: { headline: 'Hi Acme', heroImage: 'https://img.test/a.png', approvedProfileRevision: 2 }, profileRevision: 2 } }
    render(<CampaignPanel pageId="p1" contacts={[saved, contact('c2', 'Beta', { firstname: 'Bea' })]} profileRevision={2} onContactsChanged={changed} />)
    expect(screen.getByText('Approved and saved')).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: /Approve personal page for Ann/ })).toBeNull()
    const link = screen.getByRole('link', { name: 'Preview personal page for Ann' })
    expect(link.getAttribute('href')).toBe('/p/p1?c=c1')
    expect(screen.getAllByRole('link', { name: /Preview personal page/ })).toHaveLength(1)   // none for the contact without a saved page
    fireEvent.click(screen.getByRole('button', { name: 'Remove personal page for Ann' }))
    await screen.findByText(/Removed\. That personal link now shows your standard page/)
    expect(clearContactVariant).toHaveBeenCalledWith('p1', 'c1')
    expect(changed).toHaveBeenCalled()
  })

  it('says out of date when the business details changed after approval, and offers to approve again', () => {
    two()
    const old = { id: 'c1', fields: { firstname: 'Ann', company: 'Acme', variant: { headline: 'Hi Acme', heroImage: 'https://img.test/a.png', approvedProfileRevision: 2 }, profileRevision: 2 } }
    render(<CampaignPanel pageId="p1" contacts={[old]} profileRevision={3} />)
    expect(screen.getByText(/Out of date: your business details changed after this page was approved/)).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: /Approve personal page for Ann/ })).toBeTruthy()
    expect(screen.getByText('Approve again')).toBeTruthy()
  })

  it('uses plain wording: no AI-credit claims and no tool names', () => {
    two()
    const { container } = render(<CampaignPanel pageId="p1" contacts={contacts3()} />)
    expect(container.textContent).not.toMatch(/credit|\bAI\b|Scrapling|Beam|Python|machine learning/i)
  })
})

describe('CampaignPanel personalised words (Task 04)', () => {
  const rich = (id: string, name: string, first: string, industry: string, product: string) => ({ ...customer(id, name, `https://img.test/${id}.png`), business: { name, industry }, tokens: { company: name, firstname: first }, profile: { products: product ? [{ name: product }] : [] } })
  const text = (sel: string) => (document.querySelector(sel)?.textContent || '')
  it('is off until ticked (the page keeps its words), then previews each prospect with their own details and the sender\'s unchanged link', () => {
    customersState.value = { customers: [rich('a', 'Sunshine Dental', 'Sarah', 'Dental', 'Whitening'), rich('b', 'Beta Bikes', 'Ben', 'Retail', '')], activeId: '', loading: false }
    render(<CampaignPanel pageId="p1" senderName="Bright Smiles" cta={{ label: 'Book', url: 'https://cal.com/sender/intro' }} contacts={[contact('c1', 'Sunshine Dental', { firstname: 'Sarah' }), contact('c2', 'Beta Bikes', { firstname: 'Ben' })]} />)
    expect(document.querySelector('[data-personal-preview]')).toBeNull()
    fireEvent.click(document.querySelector('[data-personal-on]')!)
    expect(text('[data-pp-headline]')).toBe('Hey Sarah, we created this video specifically for Sunshine Dental.')
    expect(text('[data-pp-subhead]')).toContain('Bright Smiles'); expect(text('[data-pp-subhead]')).toContain('Whitening')
    expect(text('[data-pp-cta]')).toBe('Book a call for Sunshine Dental')
    expect(text('[data-pp-link]')).toContain('cal.com'); expect(text('[data-pp-link]')).toContain('unchanged')
    fireEvent.change(document.querySelector('[data-personal-preview-as]')!, { target: { value: 'c2' } })
    expect(text('[data-pp-headline]')).toBe('Hey Ben, we created this video specifically for Beta Bikes.')
    expect(text('[data-pp-subhead]')).not.toContain('Whitening'); expect(text('[data-pp-fallbacks]')).toContain('product')
    expect(document.querySelector('[data-personal-preview]')!.textContent).not.toMatch(/\{\{/)
  })
  it('stores the words in the approved page and never changes a link', async () => {
    customersState.value = { customers: [rich('a', 'Acme', 'Ann', 'Bakery', 'Cakes')], activeId: '', loading: false }
    setContactVariant.mockResolvedValue({})
    render(<CampaignPanel pageId="p1" senderName="Me Co" cta={{ label: 'Book', url: 'https://cal.com/sender/intro' }} contacts={[contact('c1', 'Acme')]} />)
    fireEvent.click(document.querySelector('[data-personal-on]')!)
    fireEvent.click(screen.getByLabelText('Approve personal page for Ann'))
    fireEvent.click(screen.getByRole('button', { name: /Save 1 approved page/ }))
    await screen.findByText(/1 of 1 personal pages saved/)
    const v = setContactVariant.mock.calls[0][2]
    expect(v.headline).toBe('Hey Ann, we created this video specifically for Acme.'); expect(v.ctaLabel).toBe('Book a call for Acme')
    expect(JSON.stringify(v)).not.toMatch(/cal\.com|\{\{/)
  })
})
