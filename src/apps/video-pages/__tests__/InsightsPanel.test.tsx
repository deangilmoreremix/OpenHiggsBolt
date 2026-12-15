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

describe('cue click rate and where visitors stop in the form', () => {
  const rows = () => {
    const out: any[] = []
    for (let i = 0; i < 4; i += 1) { const s = `v${i}${'y'.repeat(5)}`; out.push(ev(s, 'view', 1), ev(s, 'cue_shown', 2, { componentId: 'cue-c1' })); if (i < 1) out.push(ev(s, 'cue_click', 3, { componentId: 'cue-c1' })) }
    ;['f1', 'f2', 'f3', 'f4'].forEach((id, i) => { const s = `${id}${'z'.repeat(5)}`; out.push(ev(s, 'view', 1), ev(s, 'form_start', 2, { componentId: 'form-1', value: 1 })); if (i > 0) out.push(ev(s, 'form_start', 3, { componentId: 'form-1', value: 2 })); if (i > 2) out.push(ev(s, 'lead', 9)) })
    return out
  }
  it('shows the click rate when shown from cue_shown and cue_click', () => {
    render(<InsightsPanel stats={stats} events={rows()} />)
    const table = screen.getByRole('table', { name: 'Button performance' })
    const row = within(table).getByText('cue-c1').closest('tr') as HTMLElement
    expect(within(row).getByText('25%')).toBeTruthy()
    expect(within(table).queryByText('not tracked')).toBeNull()
  })
  it('draws how far visitors got in the form, per box, in plain words, with a table of where they stopped', () => {
    render(<InsightsPanel stats={stats} events={rows()} />)
    expect(screen.getByText(/4 visits started it, 1 sent it, 3 stopped part way/)).toBeTruthy()
    expect(screen.getByRole('img', { name: /How far visitors got in form 1/ })).toBeTruthy()
    const table = screen.getByRole('table', { name: 'Where visitors stopped in form 1' })
    const rowsText = within(table).getAllByRole('row').map((r) => r.textContent)
    expect(rowsText.some((t) => /Box 1.*4.*1/.test(t || ''))).toBe(true)
    expect(rowsText.some((t) => /Box 2.*3.*2/.test(t || ''))).toBe(true)
    expect(screen.getAllByText(/never what was typed/).length).toBeGreaterThan(0)
  })
  it('says nothing was recorded yet when no form was started', () => {
    render(<InsightsPanel stats={stats} events={sessions()} />)
    expect(screen.getByText(/No form progress recorded yet/)).toBeTruthy()
  })
})

describe('cue click rate, last box touched, and the A/B empty state (real recorded events only)', () => {
  const viewer = (s: string, ts = 1) => ev(s, 'view', ts)
  const puck = { content: [{ type: 'Hero', props: { viewerCues: JSON.stringify([{ id: 'c1', type: 'cta', label: 'Book a call', start: 2, action: { kind: 'link', value: 'https://x.io/a' } }, { id: 'f1', type: 'form', label: 'Your details', start: 4 }]) } }] }
  it('lists each cue with how many visits it was shown to, how many used it, and the rate; forms say they open by themselves', () => {
    const rows: any[] = []
    for (let i = 0; i < 4; i += 1) { const s = `c${i}${'k'.repeat(5)}`; rows.push(viewer(s), ev(s, 'cue_shown', 2, { componentId: 'cue-c1' }), ev(s, 'cue_shown', 3, { componentId: 'cue-f1' })); if (i === 0) rows.push(ev(s, 'cue_click', 4, { componentId: 'cue-c1' })) }
    render(<InsightsPanel stats={stats} events={rows} config={{ puck }} />)
    const table = screen.getByRole('table', { name: 'Cue click rate' })
    const cta = within(table).getByText('Book a call (c1)').closest('tr') as HTMLElement
    expect(cta.textContent).toMatch(/cta.*4.*1.*25%/)
    const form = within(table).getByText('Your details (f1)').closest('tr') as HTMLElement
    expect(form.textContent).toMatch(/opens by itself/)
  })
  it('says honestly that nothing was shown when no cue event exists (no placeholder numbers)', () => {
    render(<InsightsPanel stats={stats} events={sessions()} config={{ puck }} />)
    expect(screen.getByText(/No timed buttons, hotspots or questions have been shown to visitors yet/)).toBeTruthy()
    expect(screen.queryByRole('table', { name: 'Cue click rate' })).toBeNull()
  })
  it('shows which box was touched last by visits that left the form, by name, with counts and no typed text', () => {
    const rows: any[] = []
    const ff = (s: string, ts: number, name: string) => ev(s, 'form_start', ts, { componentId: `ff-1-${name}` })
    ;[['name', 'email'], ['name', 'email'], ['name', 'email', 'phone'], ['name']].forEach((path, i) => { const s = `ab${i}${'q'.repeat(5)}`; rows.push(viewer(s)); path.forEach((n, j) => rows.push(ff(s, 2 + j, n))) })
    const sent = `sent${'q'.repeat(5)}`; rows.push(viewer(sent), ff(sent, 2, 'name'), ff(sent, 3, 'email'), ev(sent, 'lead', 9))
    render(<InsightsPanel stats={stats} events={rows} />)
    expect(screen.getByText(/5 visits touched a box, 1 sent it, 4 left without sending/)).toBeTruthy()
    const table = screen.getByRole('table', { name: 'Last box touched before leaving form 1' })
    const body = within(table).getAllByRole('row').slice(1).map((r) => Array.from(r.querySelectorAll('th,td')).map((c) => c.textContent))
    expect(body).toEqual([['email', '4', '2', '50%'], ['name', '5', '1', '25%'], ['phone', '1', '1', '25%']])
    expect(screen.getByText(/Only the name of each box and counts are kept/)).toBeTruthy()
  })
  it('says no box names were recorded when only box numbers exist', () => {
    render(<InsightsPanel stats={stats} events={[viewer('z1zzzzz'), ev('z1zzzzz', 'form_start', 2, { componentId: 'form-1', value: 1 })]} />)
    expect(screen.getByText(/No box names recorded yet/)).toBeTruthy()
  })
  it('A/B: a running test with no recorded exposures shows an empty state, not a table of zeros', () => {
    const arms = [{ id: 'orig', label: 'Original', weight: 50 }, { id: 'new1', label: 'New headline', weight: 50 }]
    render(<InsightsPanel stats={stats} events={sessions()} config={{ experiments: [{ id: 'exp1', name: 'Headline test', goal: 'lead', arms }] }} />)
    expect(screen.getByText(/Headline test: no visitors have been given a version yet/)).toBeTruthy()
    expect(screen.queryByRole('table', { name: 'Results for Headline test' })).toBeNull()
  })
  it('A/B: reads the recorded exposures and leads per arm', () => {
    const arms = [{ id: 'orig', label: 'Original', weight: 50 }, { id: 'new1', label: 'New headline', weight: 50 }]
    const rows: any[] = []
    for (let i = 0; i < 10; i += 1) { const s = `o${i}${'p'.repeat(5)}`; rows.push(viewer(s), ev(s, 'ab_exposure', 2, { variant: 'orig', experimentId: 'exp1' })); if (i < 1) rows.push(ev(s, 'lead', 3)) }
    for (let i = 0; i < 10; i += 1) { const s = `n${i}${'p'.repeat(5)}`; rows.push(viewer(s), ev(s, 'ab_exposure', 2, { variant: 'new1', experimentId: 'exp1' })); if (i < 3) rows.push(ev(s, 'lead', 3)) }
    render(<InsightsPanel stats={stats} events={rows} config={{ experiments: [{ id: 'exp1', name: 'Headline test', goal: 'lead', arms }] }} />)
    const t = screen.getByRole('table', { name: 'Results for Headline test' })
    const r = within(t).getAllByRole('row').slice(1).map((x) => Array.from(x.querySelectorAll('th,td')).slice(0, 4).map((c) => c.textContent))
    expect(r).toEqual([['Original', '10', '1', '10%'], ['New headline', '10', '3', '30%']])
    expect(screen.getByText(/Not enough data yet/)).toBeTruthy()
  })
})
