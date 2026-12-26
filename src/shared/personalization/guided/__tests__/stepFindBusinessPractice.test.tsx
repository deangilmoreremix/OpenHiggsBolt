// @vitest-environment jsdom
/**
 * "Practice Sales Call" in the Find-your-business step: on a Lead Finder result row and on the found-business card (Scrapling profile /
 * Asset Finder results). It must appear only when that data already exists, use only what is in memory, and make no request.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'

const ctx: Record<string, unknown> = {}
vi.mock('../../DemoPersonalizeProvider', () => ({ useDemoPersonalize: () => ctx }))
const access = { requireEntitlement: vi.fn(async (_e: string, ok: () => unknown) => ok()) }
vi.mock('@/access/SmartVideoAccessProvider', () => ({ useSmartVideoAccess: () => access }))
vi.mock('@/src/lib/smartsalesNav', () => ({ openSmartSalesHref: vi.fn() }))

import { StepFindBusiness } from '../StepFindBusiness'
import { openSmartSalesHref } from '@/src/lib/smartsalesNav'
import { peekBriefing } from '@/src/lib/smartsales/briefing'

let root: Root | null = null
let container: HTMLDivElement | null = null
let fetchSpy: ReturnType<typeof vi.fn>

async function render(overrides: Record<string, unknown> = {}) {
  for (const k of Object.keys(ctx)) delete ctx[k]
  Object.assign(ctx, {
    clientForm: { businessName: 'Bright Smile Dental', website: 'https://bright.example', industry: 'Dentist' },
    access: 'authenticated', discoveredAssets: [], discoveryStatus: 'idle', discoveryError: null,
    toggleDiscoveredAssetSelection: vi.fn(), importDiscoveredAssets: vi.fn(), saveClient: vi.fn(), setViewMode: vi.fn(), contactSources: {},
    ...overrides,
  })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => { root!.render(<StepFindBusiness />) })
  return container
}
const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click() }) }

beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks()
  fetchSpy = vi.fn(async () => { throw new Error('no discovery request expected') })
  vi.stubGlobal('fetch', fetchSpy)
})
afterEach(() => { act(() => root?.unmount()); container?.remove(); root = null; container = null; vi.unstubAllGlobals() })

const results = [{ id: 'osm_1', source: 'OPENSTREETMAP', name: 'Bright Smile Dental', category: 'dentist', city: 'Austin', region: 'TX', phone: '555', website: 'https://bright.example', websiteStatus: 'confirmed', verificationStatus: 'unverified' }]

describe('StepFindBusiness: Practice Sales Call', () => {
  it('shows nothing before any discovery or search result exists', async () => {
    const view = await render()
    expect(view.querySelector('[data-practice-call]')).toBeNull()
  })

  it('Lead Finder result row: one action per result; opens the leadfinder link with the listing briefing', async () => {
    const view = await render({ businessSearchResults: results, businessSearchMode: 'results' })
    const buttons = view.querySelectorAll('[data-practice-call][data-source="leadfinder"]')
    expect(buttons.length).toBe(1)
    await click(buttons[0])
    expect(vi.mocked(openSmartSalesHref)).toHaveBeenCalledWith('/studio/smartsales?intent=practice&source=leadfinder&businessId=osm_1&businessName=Bright+Smile+Dental')
    expect(peekBriefing()).toMatchObject({ source: 'leadfinder', industryId: 'dentists' })
    expect(peekBriefing()?.facts.every((f) => f.provenance === 'discovered' && f.from === 'listing')).toBe(true)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('found-business card: Scrapling profile in memory gives a scrapling briefing from the website', async () => {
    const view = await render({ discoveredProfile: { name: 'Bright Smile Dental', category: 'Dentist', services: [{ name: 'Implants' }] }, discoveryStatus: 'reviewing' })
    const button = view.querySelector('[data-practice-call][data-source="scrapling"]')
    expect(button).not.toBeNull()
    await click(button!)
    expect(vi.mocked(openSmartSalesHref).mock.calls[0][0]).toContain('source=scrapling')
    expect(peekBriefing()?.facts.map((f) => f.text)).toContain('Services on its website: Implants')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('found-business card: Asset Finder results alone give an assetfinder briefing', async () => {
    const view = await render({ discoveredAssets: [{ id: 'a1', url: 'https://bright.example/logo.png', category: 'logo', rejected: false }], discoveryStatus: 'reviewing' })
    expect(view.querySelector('[data-practice-call][data-source="assetfinder"]')).not.toBeNull()
    expect(view.querySelector('[data-practice-call][data-source="scrapling"]')).toBeNull()
  })

  it('not shown to anonymous visitors on the found-business card', async () => {
    const view = await render({ access: 'anonymous', discoveredProfile: { name: 'Bright Smile Dental' } })
    expect(view.querySelector('[data-practice-call][data-source="scrapling"]')).toBeNull()
  })
})
