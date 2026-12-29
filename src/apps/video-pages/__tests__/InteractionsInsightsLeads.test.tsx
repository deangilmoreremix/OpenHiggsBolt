// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
const api = vi.hoisted(() => ({ fetchPageStats: vi.fn(), fetchPageHeat: vi.fn(), fetchContactStats: vi.fn(), listContacts: vi.fn(), fetchPageInteractions: vi.fn(), listPageLeads: vi.fn(), getFormSettings: vi.fn(), saveFormSettings: vi.fn(), testFormWebhooks: vi.fn() }))
vi.mock('@/src/lib/landingPages/api.js', () => api)
import AnalyticsTab from '../AnalyticsTab'
import LeadsTab, { leadsCsv, leadSource, attributionPairs } from '../LeadsTab'

afterEach(cleanup)
const stats = { views: 200, plays: 50, completes: 20, ctaClicks: 15, leads: 6, uniqueContacts: 0, likes: 0 }

/** Rows as the /interactions route returns them: 40 visits, half on phones, watched 0-30s or 0-10s, some scrolled, some started and sent the form. */
const rows = () => {
  let n = 0; const out: any[] = []
  const add = (s: string, kind: string, ts: number, extra: Record<string, unknown> = {}) => out.push({ eventId: `e${(n += 1)}`, session: s, kind, ts, ...extra })
  for (let i = 0; i < 40; i += 1) {
    const s = `visit${i}xxxxxx`
    add(s, 'view', 1, { device: i % 2 ? 'mobile' : 'desktop', source: i % 4 === 0 ? 'newsletter / email' : '' })
    add(s, 'play', 2); add(s, 'watch', 3, { from: 0, to: i % 2 ? 30 : 10 })
    if (i % 2) { add(s, 'progress_50', 4); add(s, 'complete', 5) }
    if (i < 20) add(s, 'scroll_50', 6)
    if (i < 10) { add(s, 'form_start', 7, { componentId: 'form-1' }); if (i < 4) add(s, 'lead', 8) }
  }
  return out
}

describe('Insights uses the visit events when the endpoint has them', () => {
  beforeEach(() => { api.fetchPageStats.mockResolvedValue(stats); api.fetchPageHeat.mockResolvedValue({ clicks: [], scroll: [], watch: [], contacts: [] }); api.fetchContactStats.mockResolvedValue([]); api.listContacts.mockResolvedValue([]) })

  it('shows unique visitors, completion and lead conversion rates, milestones and separate booking / purchase clicks, all from stored numbers (Task 08)', async () => {
    const r = rows(); let k = 1000
    r.push({ eventId: `e${k++}`, session: 'visit1xxxxxx', kind: 'booking_click', ts: 9, componentId: 'booking-1' }, { eventId: `e${k++}`, session: 'visit3xxxxxx', kind: 'cta_click', ts: 9, componentId: 'purchase-2' }, { eventId: `e${k++}`, session: 'visit3xxxxxx', kind: 'progress_25', ts: 9 })
    api.fetchPageInteractions.mockResolvedValue(r)
    render(<AnalyticsTab pageId="p1" published videoSeconds={30} />)
    await screen.findByRole('table', { name: 'Funnel by visit' })
    const card = (label: string) => screen.getByText(label).parentElement!.textContent
    expect(card('Unique visitors')).toContain('40')
    expect(card('Completion rate')).toContain('50%')      // per visit: 20 visits finished / 40 visits that played (the totals say 20 / 50, but plays are counted per visit once events exist)
    expect(card('Lead conversion rate')).toContain('3%')  // 6 leads / 200 views
    const ms = within(screen.getByRole('table', { name: 'Video milestones' }))
    expect(ms.getByText('Finished (100%)').closest('tr')!.textContent).toContain('20')
    const clicks = screen.getByRole('table', { name: 'Clicks by kind' })
    expect(within(clicks).getByText('Booking link clicks').closest('tr')!.textContent).toContain('1')
    expect(within(clicks).getByText('Purchase link clicks').closest('tr')!.textContent).toContain('1')
    expect(screen.getByText(/not counted until a connected calendar or checkout confirms/)).toBeTruthy()
  })
  it('shows no unique-visitor number when there are no stored visit events (nothing is estimated)', async () => {
    api.fetchPageInteractions.mockResolvedValue([])
    render(<AnalyticsTab pageId="p1" published />)
    await screen.findByText('Unique visitors')
    expect(screen.getByText('Unique visitors').parentElement!.textContent).toContain('–')
  })
  it('loads them from the page route by default and shows the full per-visit reports', async () => {
    api.fetchPageInteractions.mockResolvedValue(rows())
    render(<AnalyticsTab pageId="p1" published videoSeconds={30} />)
    await screen.findByRole('table', { name: 'Funnel by visit' })
    expect(api.fetchPageInteractions).toHaveBeenCalledWith('p1')
    expect(screen.getByText(/Based on 40 visits with detailed events/)).toBeTruthy()
    expect(screen.getByRole('img', { name: /Video retention/ })).toBeTruthy()
    const forms = screen.getByRole('table', { name: 'Form completion' })
    expect(within(forms).getByText('Started the form').closest('tr')!.textContent).toContain('10')
    expect(within(forms).getByText('Sent the form').closest('tr')!.textContent).toContain('4')
    expect(within(screen.getByRole('table', { name: 'Scroll depth' })).getByRole('rowheader', { name: '50%' }).closest('tr')!.textContent).toContain('20')
    expect(within(screen.getByRole('table', { name: 'Views by device' })).getByText('mobile').closest('tr')!.textContent).toContain('20')
    expect(within(screen.getByRole('table', { name: 'Views by source' })).getByText('newsletter / email')).toBeTruthy()
    expect(screen.queryByText(/Detailed visit events are not collected yet/)).toBeNull()
    expect(screen.queryByText(/These are totals, not counts of different visitors/)).toBeNull()
  })

  it.each([
    ['an empty answer (no events yet, or the table is not set up)', () => api.fetchPageInteractions.mockResolvedValue([])],
    ['a failed request (404 or network)', () => api.fetchPageInteractions.mockRejectedValue(new Error('404'))],
  ])('keeps the totals-only view and its wording on %s', async (_label, arrange) => {
    arrange()
    render(<AnalyticsTab pageId="p1" published />)
    await screen.findByText('Funnel (totals)')
    expect(screen.getByText(/These are totals, not counts of different visitors/)).toBeTruthy()
    expect(screen.getByText(/Detailed visit events are not collected yet/)).toBeTruthy()
    expect(screen.queryByText('Video retention')).toBeNull()
  })

  it('shows an A/B test with the honest "not enough data" note from the same rows', async () => {
    const ab = rows().map((r) => ({ ...r })); ab.push({ eventId: 'x1', session: 'visit0xxxxxx', kind: 'ab_exposure', ts: 1, variant: 'b', experimentId: 'exp1' })
    api.fetchPageInteractions.mockResolvedValue(ab)
    render(<AnalyticsTab pageId="p1" published config={{ experiments: [{ id: 'exp1', name: 'Headline test', goal: 'lead', arms: [{ id: 'a', label: 'Original' }, { id: 'b', label: 'Shorter' }] }] }} />)
    await screen.findByRole('table', { name: 'Results for Headline test' })
    expect(screen.getByText(/Not enough data yet/)).toBeTruthy()
  })
})

describe('Leads tab shows and exports the stored attribution', () => {
  const lead = (id: string, extra: Record<string, unknown> = {}) => ({ id, contactId: null, who: 'Direct visit', kind: 'lead-form', createdAt: '2026-12-01T10:00:00Z', answers: { email: `${id}@example.com` }, ...extra })
  beforeEach(() => { api.fetchPageStats.mockResolvedValue({ views: 10 }); api.getFormSettings.mockResolvedValue(null) })

  it('uses the stored attribution for the Source column and lists every stored field in the lead detail', async () => {
    api.listPageLeads.mockResolvedValue([
      lead('1', { attribution: { source: 'newsletter', medium: 'email', campaign: 'spring', referrerHost: 'news.example.com', landingPath: '/p/Page12345A', variant: 'b' }, repeatCount: 2 }),
      lead('2', { attribution: { referrerHost: 'google.com' } }),
      lead('3'),
    ])
    render(<LeadsTab pageId="p1" published />)
    const detail = (await screen.findAllByLabelText('Where this lead came from'))[0]
    expect(within(detail).getByText('Campaign').nextSibling!.textContent).toBe('spring')
    expect(within(detail).getByText('Landing page').nextSibling!.textContent).toBe('/p/Page12345A')
    expect(within(detail).getByText('Variant').nextSibling!.textContent).toBe('b')
    const table = screen.getByRole('table')
    expect(within(table).getByText('newsletter / email')).toBeTruthy()
    expect(within(table).getAllByText('google.com').length).toBe(2)   // the summary and the Referring site line
    expect(within(table).getByText('Direct or unknown')).toBeTruthy()
    expect(screen.getByText('Same e-mail sent 2 times before')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Filter by source'), { target: { value: 'google.com' } })
    expect(screen.queryByText('Same e-mail sent 2 times before')).toBeNull()
  })

  it('exports attribution columns only when a lead has attribution, keeping formulas neutralised and older exports unchanged', () => {
    const plain = leadsCsv([lead('1') as any], { source: true })
    expect(plain.split('\r\n')[0]).toBe('"When","Who","Type","Personal link","Source","email"')
    const csv = leadsCsv([lead('1', { attribution: { source: 'newsletter', campaign: '=SUM(1)', referrerHost: 'news.example.com', landingPath: '/p/Page12345A' }, repeatCount: 1 }) as any, lead('2') as any], { source: true })
    const [head, a, b] = csv.split('\r\n')
    expect(head).toBe('"When","Who","Type","Personal link","Source","Campaign source","Medium","Campaign","Term","Content","Referring site","Landing page","Variant","Earlier leads from same e-mail","email"')
    expect(a).toContain('"\'=SUM(1)"')
    expect(a).toContain('"news.example.com","/p/Page12345A"')
    expect(b.split(',').length).toBe(head.split(',').length)
  })

  it('computes the source bucket from the stored attribution first, then from the answers', () => {
    expect(leadSource({}, { source: 'nl', medium: 'email' })).toBe('nl / email')
    expect(leadSource({}, { referrerHost: 'google.com' })).toBe('google.com')
    expect(leadSource({ utm_source: 'old' }, null)).toBe('old')
    expect(attributionPairs({ source: 'a', variant: 'b' })).toEqual([['Campaign source', 'a'], ['Variant', 'b']])
    expect(attributionPairs(null)).toEqual([])
  })
})
