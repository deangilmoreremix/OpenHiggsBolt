// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { render, screen, cleanup, within } from '@testing-library/react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
const api = vi.hoisted(() => ({ fetchPageStats: vi.fn(), fetchPageHeat: vi.fn(), fetchContactStats: vi.fn(), listContacts: vi.fn(), fetchPageInteractions: vi.fn() }))
vi.mock('@/src/lib/landingPages/api.js', () => api)
import AnalyticsTab from '../AnalyticsTab'
import InsightsPanel, { totalsFunnel, intervalsBySession } from '../InsightsPanel'

afterEach(cleanup)
const stats = { views: 200, plays: 50, completes: 20, ctaClicks: 15, leads: 6, uniqueContacts: 0, likes: 0 }

let n = 0
const ev = (session: string, kind: string, ts: number, extra: Record<string, unknown> = {}) => ({ eventId: `e${(n += 1)}`, session, kind, ts, ...extra })
/** 30 viewers: half watch the whole 30s video, half leave at 10s. */
const sessions = () => Array.from({ length: 30 }, (_, i) => { const s = `s${i}${'x'.repeat(5)}`; return [ev(s, 'view', 1, { device: i % 2 ? 'mobile' : 'desktop' }), ev(s, 'play', 2), ev(s, 'watch', 3, { from: 0, to: i % 2 ? 30 : 10 })] }).flat()

describe('totals-only funnel', () => {
  beforeEach(() => { api.fetchPageInteractions.mockResolvedValue([]); api.fetchPageStats.mockResolvedValue(stats); api.fetchPageHeat.mockResolvedValue({ clicks: [], scroll: [], watch: [], contacts: [] }); api.fetchContactStats.mockResolvedValue([]); api.listContacts.mockResolvedValue([]) })

  it('words the play observation in views, not visitors, when only totals exist', async () => {
    api.fetchPageStats.mockResolvedValue({ ...stats, views: 200, plays: 20 })
    render(<AnalyticsTab pageId="p1" published={false} />)
    expect(await screen.findByText(/Only 10 plays per 100 views/)).toBeTruthy()
    expect(screen.queryByText(/of visitors start the video/)).toBeNull()
  })

  it('builds the funnel from aggregate counts and says plainly they are totals and detail events are missing', async () => {
    render(<AnalyticsTab pageId="p1" published={false} />)
    await screen.findByText('Funnel (totals)')
    expect(screen.getByText(/These are totals, not counts of different visitors/)).toBeTruthy()
    expect(screen.getByText(/Detailed visit events are not collected yet/)).toBeTruthy()
    const table = screen.getByRole('table', { name: 'Funnel totals' })
    expect(within(table).getByText('Plays').closest('tr')!.textContent).toContain('25')
    expect(within(table).getByText('Leads').closest('tr')!.textContent).toContain('3')
    expect(screen.getByRole('img', { name: /Funnel totals/ })).toBeTruthy()
    expect(screen.queryByText('Video retention')).toBeNull()
    expect(screen.queryByText('A/B experiments')).toBeNull()
  })

  it('computes totals relative to views and never invents a rate with no views', () => {
    expect(totalsFunnel(stats)[2]).toMatchObject({ label: 'Completed plays', perHundredViews: 10 })
    expect(totalsFunnel({ ...stats, views: 0 })[1].perHundredViews).toBeNull()
  })

  it('loads detailed events through the optional fetcher', async () => {
    const fetchInteractions = vi.fn().mockResolvedValue(sessions())
    render(<AnalyticsTab pageId="p1" published={false} fetchInteractions={fetchInteractions} videoSeconds={30} />)
    await screen.findByRole('table', { name: 'Funnel by visit' })
    expect(fetchInteractions).toHaveBeenCalledWith('p1')
  })
})

describe('detail model', () => {
  it('draws retention with labelled axes, a text alternative and a table fallback, and names the biggest drop', () => {
    render(<InsightsPanel stats={stats} events={sessions()} duration={30} />)
    const chart = screen.getByRole('img', { name: /Video retention/ })
    expect(chart.querySelector('title')!.textContent).toBe('Video retention')
    expect(chart.querySelector('desc')!.textContent).toContain('table below')
    expect(chart.textContent).toContain('Time in the video (seconds)')
    expect(chart.textContent).toContain('Viewers still watching')
    const table = screen.getByRole('table', { name: /Viewers still watching for each part/ })
    const rows = within(table).getAllByRole('row').map((r) => r.textContent)
    expect(rows[1]).toContain('0–5')
    expect(rows[1]).toContain('100%')
    expect(rows[3]).toContain('50%')
    expect(screen.getByText(/Biggest drop-off: around 10 seconds \(50 points/)).toBeTruthy()
  })

  it('groups watch rows into one interval list per session', () => {
    expect(intervalsBySession([ev('a', 'watch', 1, { from: 0, to: 5 }), ev('a', 'watch', 2, { from: 4, to: 9 }), ev('b', 'watch', 1, { from: 3, to: 3 }), ev('b', 'view', 1)] as any)).toEqual([[{ from: 0, to: 9 }]])
  })

  it('shows an experiment only when the config has one, with the not-enough-data note', () => {
    const arms = [{ id: 'a', label: 'Short headline', weight: 50 }, { id: 'b', label: 'Long headline', weight: 50 }]
    const rows = [...sessions(), ev('zzzzzz1', 'ab_exposure', 1, { variant: 'a' }), ev('zzzzzz2', 'ab_exposure', 1, { variant: 'b' }), ev('zzzzzz2', 'lead', 2)]
    const { rerender } = render(<InsightsPanel stats={stats} events={rows} duration={30} />)
    expect(screen.queryByText('A/B experiments')).toBeNull()
    rerender(<InsightsPanel stats={stats} events={rows} duration={30} config={{ experiments: [{ id: 'exp1', name: 'Headline test', goal: 'lead', arms }] }} />)
    expect(screen.getByText('A/B experiments')).toBeTruthy()
    expect(screen.getByText(/Not enough data yet/)).toBeTruthy()
    expect(screen.getByText('Short headline')).toBeTruthy()
  })
})
