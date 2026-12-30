// @vitest-environment jsdom
/**
 * Phase 11: SmartSales AI <-> the studios around it. Briefing provenance, the local pitch generator, the teleprompter hand-off, the
 * Practice Sales Call / Practice Selling This Video actions (render rules, link, gating, no discovery requests, no contact) and the
 * studio's briefing panel + deep-link intents.
 */
import React from 'react'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

const access = { requireEntitlement: vi.fn(), hasSmartSalesAI: true, isSuperUser: false, openUpgradeModal: vi.fn() }
vi.mock('@/access/SmartVideoAccessProvider', () => ({ useSmartVideoAccess: () => access }))
vi.mock('@clerk/nextjs', () => ({ useAuth: () => ({ userId: 'user_1', isLoaded: true }) }))
vi.mock('@/src/components/SmartSales/FreePractice', () => ({
  FreePractice: (p: { context?: Record<string, string> }) => <div data-testid="FreePractice">{JSON.stringify(p.context)}</div>,
}))
vi.mock('@/src/components/SmartSales/LocalAI', () => ({ LocalAI: () => null }))
vi.mock('@/src/components/SmartSales/SmartSalesAcademy', () => ({ SmartSalesAcademy: () => null }))
vi.mock('@/src/components/SmartSales/SmartSalesPracticeLibrary', () => ({ SmartSalesPracticeLibrary: () => null }))
vi.mock('@/src/components/SmartSales/SmartSalesDashboard', () => ({ SmartSalesDashboard: () => null }))

import {
  briefingFromLead, briefingFromProfile, sanitizeBriefing, saveBriefing, peekBriefing, takeBriefing, withVideo, industryIdFor, BRIEFING_KEY, PROVENANCE_LABEL,
} from '@/src/lib/smartsales/briefing'
import { generatePitch, relevantObjectionIds } from '@/src/lib/smartsales/pitch'
import { transferScriptToTeleprompter, TELEPROMPTER_KEY } from '@/src/lib/smartsales/teleprompterTransfer'
import { openBusinessPractice, objectionPracticeParams, pitchParams, businessPracticeParams } from '@/src/lib/smartsalesLinks.js'
import { peekPitch } from '@/src/lib/smartsalesHandoff.js'
import { PracticeCallAction } from '@/src/shared/personalization/guided/PracticeCallAction'
import { VideoPracticeAction } from '@/src/shared/personalization/guided/VideoPracticeAction'
import { PracticeBriefingPanel } from '@/src/components/SmartSales/PracticeBriefingPanel'
import SmartSalesPage from '@/src/components/SmartSales/SmartSalesPage'

let fetchSpy: ReturnType<typeof vi.fn>
beforeEach(() => {
  localStorage.clear()
  fetchSpy = vi.fn(async () => { throw new Error('no network expected') })
  vi.stubGlobal('fetch', fetchSpy)
  access.requireEntitlement.mockReset()
  access.requireEntitlement.mockImplementation(async (_e: string, ok: () => unknown) => ok())
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const lead = { id: 'lead_9', business: { name: 'Bright Smile Dental', category: 'Dentist', city: 'Austin', region: 'TX', website: 'https://bright.example', phone: '555', openingHours: 'Mo-Fr 9-5', videoOpportunity: { hasPromoVideo: false, signals: [] } } }
const profile = { name: 'Bright Smile Dental', category: 'Dentist', services: [{ name: 'Implants' }, { name: 'Whitening' }], offers: [{ text: '20% off whitening' }], rating_summary: { value: 4.8, count: 120 }, ctas: [{ intent: 'booking' }] }

describe('briefing provenance', () => {
  it('lead listing facts are discovered from the listing; nothing is assumed in a briefing', () => {
    const b = briefingFromLead(lead)!
    expect(b).toMatchObject({ source: 'leadfinder', businessName: 'Bright Smile Dental', businessId: 'lead_9', industryId: 'dentists' })
    expect(b.facts.length).toBeGreaterThan(3)
    expect(b.facts.every((f) => f.provenance === 'discovered' && f.from === 'listing')).toBe(true)
    expect(b.facts.map((f) => f.text)).toContain('No promotional video was found for it')
  })
  it('website profile facts are discovered from the website, and the asset count is reported only when positive', () => {
    const b = briefingFromProfile(profile, { source: 'scrapling', name: 'Bright Smile Dental', assetCount: 6 })!
    expect(b.facts.every((f) => f.provenance === 'discovered' && f.from === 'website')).toBe(true)
    expect(b.facts.map((f) => f.text)).toEqual(expect.arrayContaining(['Services on its website: Implants, Whitening', 'Offers online booking', '6 photos/logos found on its website']))
    expect(briefingFromProfile(profile, { name: 'X', assetCount: 0 })!.facts.some((f) => /photos/.test(f.text))).toBe(false)
  })
  it('needs a business name; unknown industries stay unmatched', () => {
    expect(briefingFromLead({})).toBeNull()
    expect(briefingFromProfile(null, {})).toBeNull()
    expect(industryIdFor('Underwater basket weaving')).toBeUndefined()
    expect(industryIdFor('HVAC contractor')).toBe('hvac-companies')
  })
  it('sanitize caps lengths, drops junk, and unknown provenance reads as the cautious "assumed"', () => {
    const long = 'x'.repeat(900)
    const b = sanitizeBriefing({ v: 1, source: 'video', businessName: ` ${long} `, videoTitle: long, facts: [
      { text: 'a', provenance: 'discovered', from: 'website' }, { text: 'b', provenance: 'verified-by-ai' }, { text: '' }, { text: 42 }, ...Array.from({ length: 30 }, (_, i) => ({ text: `f${i}`, provenance: 'assumed' })),
    ], evil: '<script>' })!
    expect(b.businessName.length).toBe(160)
    expect(b.videoTitle!.length).toBe(160)
    expect(b.facts.length).toBeLessThanOrEqual(12)
    expect(b.facts[1]).toEqual({ text: 'b', provenance: 'assumed' })
    expect(b).not.toHaveProperty('evil')
    expect(sanitizeBriefing({ v: 2, source: 'video', businessName: 'x' })).toBeNull()
    expect(sanitizeBriefing({ v: 1, source: 'hacker', businessName: 'x' })).toBeNull()
  })
  it('one slot: save replaces, take returns once; corrupt storage reads as none', () => {
    saveBriefing(briefingFromLead(lead))
    saveBriefing(withVideo(briefingFromProfile(profile, { name: 'Other Co' })!, 'Spring promo'))
    expect(peekBriefing()).toMatchObject({ businessName: 'Other Co', source: 'video', videoTitle: 'Spring promo' })
    expect(takeBriefing()?.businessName).toBe('Other Co')
    expect(peekBriefing()).toBeNull()
    localStorage.setItem(BRIEFING_KEY, '{nope')
    expect(peekBriefing()).toBeNull()
  })
})

describe('local pitch generator', () => {
  const input = { businessName: 'Bright Smile Dental', industryId: 'dentists', facts: briefingFromProfile(profile, { name: 'Bright Smile Dental' })!.facts, videoTitle: 'Whitening offer' }
  it('is deterministic and uses no network', () => {
    const a = generatePitch(input), b = generatePitch(structuredClone(input))
    expect(a).toEqual(b)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
  it('has every section, mentions the business and video, and separates discovered from assumed', () => {
    const p = generatePitch(input)
    expect(p.industryName).toBe('Dentists')
    expect(p.opening).toContain('Bright Smile Dental')
    expect(p.value).toContain('"Whitening offer"')
    expect(p.discoveryQuestions.length).toBeGreaterThanOrEqual(3)
    expect(p.objectionAnswers.length).toBe(4)
    expect(p.close).toMatch(/Nothing is sent/)
    expect(p.basedOn.every((f) => f.provenance === 'discovered')).toBe(true)
    expect(p.assumptions.length).toBeGreaterThan(0)
    expect(p.assumptions.every((f) => f.provenance === 'assumed' && /^Many dentists/.test(f.text))).toBe(true)
    expect(p.text).toMatch(/OPENING[\s\S]*VALUE[\s\S]*DISCOVERY QUESTIONS[\s\S]*IF THEY SAY[\s\S]*CLOSE/)
    expect(p.spoken.startsWith('[pause]\n')).toBe(true)
    expect(p.spoken).not.toMatch(/\$\d/)
  })
  it('without an industry or facts it still works and claims nothing about the business', () => {
    const p = generatePitch({ businessName: 'Zed', category: 'Mystery' })
    expect(p.industryId).toBeNull()
    expect(p.basedOn).toEqual([])
    expect(p.assumptions).toEqual([])
    expect(p.opening).toBe("Hi, this is [your name]. I'm calling about Zed. Is now an okay moment for two minutes?")
    expect(p.objectionAnswers.map((o) => o.id)).toEqual(['too-expensive', 'send-me-information', 'need-to-think-about-it', 'no-time'])
  })
  it('ranks objections by the industry and nudges them with discovered facts', () => {
    expect(relevantObjectionIds({ industryId: 'dentists' })).toEqual(['too-expensive', 'bad-previous-experience', 'concerned-about-results', 'send-me-information'])
    const ranked = relevantObjectionIds({ industryId: 'dentists', facts: [{ text: 'No promotional video was found for it', provenance: 'discovered' }] })
    expect(ranked[0]).toBe('dont-understand-the-value')
    expect(ranked.length).toBe(4)
    // an assumed fact never reorders
    expect(relevantObjectionIds({ industryId: 'dentists', facts: [{ text: 'No promotional video', provenance: 'assumed' }] })[0]).toBe('too-expensive')
  })
})

describe('teleprompter hand-off', () => {
  it('writes the existing recorder-teleprompter store, keeps the customer\'s own settings, and fills the Video Outreach pitch slot', () => {
    localStorage.setItem(TELEPROMPTER_KEY, JSON.stringify({ on: false, script: 'old', wpm: 180, fontSize: 30, follow: true }))
    const r = transferScriptToTeleprompter('[pause]\nHello Zed', { businessName: 'Zed', businessId: 'b1' })
    expect(r).toMatchObject({ ok: true, truncated: false, route: '/studio/video-outreach' })
    expect(TELEPROMPTER_KEY).toBe('recorder-teleprompter')
    expect(JSON.parse(localStorage.getItem('recorder-teleprompter')!)).toEqual({ on: true, script: '[pause]\nHello Zed', wpm: 180, fontSize: 30, follow: true, position: 'top', width: 'full' })
    expect(peekPitch()).toMatchObject({ text: '[pause]\nHello Zed', source: 'smartsales-pitch', businessName: 'Zed', businessId: 'b1' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })
  it('refuses an empty script and reports truncation at the teleprompter cap (6000)', () => {
    expect(transferScriptToTeleprompter('   ').ok).toBe(false)
    expect(localStorage.getItem(TELEPROMPTER_KEY)).toBeNull()
    const r = transferScriptToTeleprompter('a'.repeat(6500))
    expect(r).toMatchObject({ ok: true, truncated: true, chars: 6000 })
  })
})

describe('links', () => {
  it('builds practice, objection and pitch links with only real values, and only known sources', () => {
    expect(openBusinessPractice({ source: 'scrapling', businessId: 'b1', businessName: 'Zed Co' })).toBe('/studio/smartsales?intent=practice&source=scrapling&businessId=b1&businessName=Zed+Co')
    expect(businessPracticeParams({ source: 'evil', businessName: 'Zed' })).toEqual({ intent: 'practice', source: 'leadfinder', businessName: 'Zed' })
    expect(objectionPracticeParams({ source: 'assetfinder', businessName: 'Zed', industryId: 'dentists' })).toEqual({ intent: 'objections', source: 'assetfinder', businessName: 'Zed', industryId: 'dentists' })
    expect(pitchParams({ businessName: ' ' })).toEqual({ intent: 'pitch', source: 'leadfinder' })
  })
})

describe('Practice Sales Call (Lead Finder / Scrapling / Asset Finder cards)', () => {
  it('renders only when a briefing exists', () => {
    const { container, rerender } = render(<PracticeCallAction briefing={null} />)
    expect(container.querySelector('[data-practice-call]')).toBeNull()
    rerender(<PracticeCallAction briefing={briefingFromLead({})} />)
    expect(container.querySelector('[data-practice-call]')).toBeNull()
    rerender(<PracticeCallAction briefing={briefingFromLead(lead)} />)
    expect(screen.getByRole('button', { name: /practice sales call/i })).toBeTruthy()
  })
  it.each([['leadfinder', () => briefingFromLead(lead)!], ['scrapling', () => briefingFromProfile(profile, { source: 'scrapling', name: 'Bright Smile Dental', businessId: 'b7' })!], ['assetfinder', () => briefingFromProfile(null, { source: 'assetfinder', name: 'Bright Smile Dental', assetCount: 3 })!]])(
    '%s: checks the smartsalesai entitlement, saves the briefing, opens the link; no request is made', async (source, make) => {
      const onNavigate = vi.fn()
      const b = make()
      render(<PracticeCallAction briefing={b} onNavigate={onNavigate} />)
      fireEvent.click(screen.getByRole('button', { name: /practice sales call/i }))
      await waitFor(() => expect(onNavigate).toHaveBeenCalledTimes(1))
      expect(access.requireEntitlement).toHaveBeenCalledWith('smartsalesai', expect.any(Function))
      const href = onNavigate.mock.calls[0][0] as string
      expect(href.startsWith('/studio/smartsales?intent=practice&source=' + source)).toBe(true)
      expect(href).toContain('businessName=Bright+Smile+Dental')
      expect(peekBriefing()).toMatchObject({ businessName: 'Bright Smile Dental', source })
      expect(fetchSpy).not.toHaveBeenCalled()
    })
  it('without the entitlement nothing is saved or opened (the upgrade modal is requireEntitlement\'s job)', async () => {
    access.requireEntitlement.mockImplementation(async () => undefined)
    const onNavigate = vi.fn()
    render(<PracticeCallAction briefing={briefingFromLead(lead)} onNavigate={onNavigate} />)
    fireEvent.click(screen.getByRole('button', { name: /practice sales call/i }))
    await waitFor(() => expect(access.requireEntitlement).toHaveBeenCalled())
    expect(onNavigate).not.toHaveBeenCalled()
    expect(peekBriefing()).toBeNull()
  })
})

describe('Practice Selling This Video', () => {
  const vb = withVideo(briefingFromProfile(profile, { source: 'video', name: 'Bright Smile Dental' })!, 'Whitening offer')
  it('is disabled without an id or name and never navigates', () => {
    const onNavigate = vi.fn()
    render(<VideoPracticeAction profile={{}} onNavigate={onNavigate} />)
    const b = screen.getByRole('button', { name: /practice selling this video/i }) as HTMLButtonElement
    expect(b.disabled).toBe(true)
    fireEvent.click(b)
    expect(onNavigate).not.toHaveBeenCalled()
    expect(access.requireEntitlement).not.toHaveBeenCalled()
  })
  it('sends the real ids, saves the video briefing, says practice only, and makes no request', async () => {
    const onNavigate = vi.fn()
    render(<VideoPracticeAction profile={{ id: 'c1', businessId: 'c1', videoId: 'p9', businessName: 'Bright Smile Dental' }} briefing={vb} onNavigate={onNavigate} />)
    expect(screen.getByTestId('video-practice-action').textContent).toMatch(/Practice only: no one is contacted/)
    fireEvent.click(screen.getByRole('button', { name: /practice selling this video/i }))
    await waitFor(() => expect(onNavigate).toHaveBeenCalledTimes(1))
    expect(onNavigate.mock.calls[0][0]).toBe('/studio/smartsales?intent=practice&source=video&businessId=c1&videoId=p9&businessName=Bright+Smile+Dental')
    expect(peekBriefing()).toMatchObject({ source: 'video', videoTitle: 'Whitening offer' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })
  it('is gated by the smartsalesai entitlement', async () => {
    access.requireEntitlement.mockImplementation(async () => undefined)
    const onNavigate = vi.fn()
    render(<VideoPracticeAction profile={{ businessName: 'Only a Name' }} briefing={vb} onNavigate={onNavigate} />)
    fireEvent.click(screen.getByRole('button', { name: /practice selling this video/i }))
    await waitFor(() => expect(access.requireEntitlement).toHaveBeenCalledWith('smartsalesai', expect.any(Function)))
    expect(onNavigate).not.toHaveBeenCalled()
    expect(peekBriefing()).toBeNull()
  })
})

describe('studio briefing panel', () => {
  const b = { ...briefingFromProfile(profile, { source: 'scrapling', name: 'Bright Smile Dental' })!, videoTitle: 'Whitening offer' }
  it('labels discovered facts and assumptions separately and states practice only', () => {
    render(<PracticeBriefingPanel briefing={b} onPracticeObjection={() => {}} onDismiss={() => {}} />)
    expect(screen.getByTestId('practice-only-note').textContent).toMatch(/Practice only\. No one is contacted/)
    expect(screen.getByText(PROVENANCE_LABEL.discovered)).toBeTruthy()
    expect(screen.getByText(PROVENANCE_LABEL.assumed)).toBeTruthy()
    expect(document.querySelector('[data-provenance="discovered"]')!.textContent).toContain('Implants, Whitening')
    expect(document.querySelector('[data-provenance="assumed"]')!.textContent).not.toContain('Implants')
    fireEvent.click(screen.getByRole('button', { name: 'Generate Sales Pitch' }))
    expect(document.querySelector('[data-provenance="assumed"]')!.textContent).toMatch(/Many dentists/)
  })
  it('Generate Sales Pitch, copy and Transfer Script to Teleprompter work locally', async () => {
    const copy = vi.fn(async () => {})
    const transfer = vi.fn(() => ({ ok: true, truncated: false, chars: 10, route: '/studio/video-outreach' }))
    render(<PracticeBriefingPanel briefing={b} onPracticeObjection={() => {}} onDismiss={() => {}} copy={copy} transfer={transfer} />)
    expect(screen.queryByTestId('sales-pitch')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Generate Sales Pitch' }))
    expect(screen.getByTestId('sales-pitch').textContent).toContain('Bright Smile Dental')
    fireEvent.click(screen.getByRole('button', { name: 'Copy pitch' }))
    await waitFor(() => expect(copy).toHaveBeenCalledWith(expect.stringContaining('SALES PITCH FOR BRIGHT SMILE DENTAL')))
    fireEvent.click(screen.getByRole('button', { name: 'Transfer Script to Teleprompter' }))
    expect(transfer).toHaveBeenCalledWith(expect.stringMatching(/^\[pause\]/), { businessName: 'Bright Smile Dental', businessId: undefined, industryId: 'dentists' })
    expect(screen.getByTestId('open-outreach').getAttribute('href')).toBe('/studio/video-outreach')
    expect(fetchSpy).not.toHaveBeenCalled()
  })
  it('Practice Handling Objections and the relevant-objection chips pass the objection id', () => {
    const onPracticeObjection = vi.fn()
    render(<PracticeBriefingPanel briefing={b} onPracticeObjection={onPracticeObjection} onDismiss={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Practice Handling Objections' }))
    expect(onPracticeObjection).toHaveBeenLastCalledWith('too-expensive')
    fireEvent.click(document.querySelector('[data-objection="send-me-information"]')!)
    expect(onPracticeObjection).toHaveBeenLastCalledWith('send-me-information')
  })
})

describe('studio deep-link intents', () => {
  const page = (search: string) => render(<SmartSalesPage customerId="user_1" initialSearch={search} />)
  const ctxOf = () => JSON.parse(screen.getByTestId('FreePractice').textContent || '{}')

  it('practice + a matching briefing lands in Free Practice with the industry preloaded and the briefing shown', async () => {
    saveBriefing(briefingFromLead(lead))
    page('?intent=practice&source=leadfinder&businessName=Bright+Smile+Dental')
    expect(await screen.findByTestId('practice-briefing')).toBeTruthy()
    expect(ctxOf()).toMatchObject({ source: 'leadfinder', businessName: 'Bright Smile Dental', industryId: 'dentists' })
    expect(screen.getByRole('tab', { name: /free practice/i }).getAttribute('aria-selected')).toBe('true')
  })
  it('a briefing for a different business is ignored, and a plain practice link keeps opening Advanced AI', async () => {
    saveBriefing(briefingFromLead(lead))
    page('?intent=practice&source=leadfinder&businessName=Someone+Else')
    await waitFor(() => expect(screen.getByRole('tab', { name: /advanced/i }).getAttribute('aria-selected')).toBe('true'))
    expect(screen.queryByTestId('practice-briefing')).toBeNull()
  })
  it('objections: preloads the most relevant objection; pitch: opens the pitch', async () => {
    saveBriefing(briefingFromLead(lead))
    page('?intent=objections&source=leadfinder&businessName=Bright+Smile+Dental')
    await screen.findByTestId('practice-briefing')
    // the lead's listing says it has no promotional video, so "don't understand the value" leads
    expect(ctxOf()).toMatchObject({ industryId: 'dentists', objectionId: 'dont-understand-the-value' })
    cleanup()
    page('?intent=pitch&source=leadfinder&businessName=Bright+Smile+Dental')
    expect((await screen.findByTestId('sales-pitch')).textContent).toContain('Bright Smile Dental')
  })
  it('objections without a briefing still opens Free Practice with the validated industry; hostile values are capped', async () => {
    page('?intent=objections&source=leadfinder&industryId=' + 'a'.repeat(500) + '&objectionId=no-time&bogus=1')
    await waitFor(() => expect(screen.getByTestId('FreePractice')).toBeTruthy())
    expect(ctxOf().industryId.length).toBe(200)
    expect(ctxOf().objectionId).toBe('no-time')
    expect(ctxOf()).not.toHaveProperty('bogus')
  })
  it('a dismissed briefing is gone for good', async () => {
    saveBriefing(briefingFromLead(lead))
    page('?intent=practice&source=leadfinder&businessName=Bright+Smile+Dental')
    fireEvent.click(await screen.findByRole('button', { name: 'Dismiss briefing' }))
    expect(screen.queryByTestId('practice-briefing')).toBeNull()
    expect(peekBriefing()).toBeNull()
  })
})
