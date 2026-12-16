import { describe, it, expect } from 'vitest'
import { buildEngagement, scoreEngagement, allowedEvents, summarizeEngagement, rankEngagement, engagementCsv, WEIGHTS, BANDS } from '../../../apps/video-outreach/src/lib/outreach/engagement.js'

const ev = (kind: string, session = 's1', over: Record<string, unknown> = {}) => ({ eventId: `${kind}-${session}-${Math.random()}`, session, kind, ts: 1, contactId: 'pc1', ...over })
const map = { pc1: 'p1', pc2: 'p2' }

describe('consent and privacy', () => {
  it('drops opted-out, Do-Not-Track and repeated events before counting', () => {
    const e = ev('view')
    const rows = allowedEvents([e, e, { ...ev('view', 's2'), optedOut: true }, { ...ev('view', 's3'), doNotTrack: true }, { ...ev('view', 's4'), dnt: true }, { ...ev('view', 's5'), consent: false }, { ...ev('weird'), kind: 'weird' }, null])
    expect(rows).toHaveLength(1)
  })
  it('never carries form contents or other free fields', () => {
    const rows = allowedEvents([{ ...ev('form_start'), value: 'typed secret', detail: { email: 'a@b.co' }, ip: '1.2.3.4', userAgent: 'x' }, { ...ev('lead', 's2'), value: 'x', data: { name: 'N' } }, { ...ev('scroll_75', 's3'), value: 75, email: 'q@q.co' }])
    expect(JSON.stringify(rows)).not.toMatch(/secret|a@b|1\.2\.3|userAgent|q@q|"N"/)
    expect(rows[0]).not.toHaveProperty('value'); expect(rows[2].value).toBe(75)
  })
  it('does not attribute visitors that no prospect was named for', () => {
    const { records } = buildEngagement({ pageByContact: { zzz: { views: 5 } }, events: [ev('view', 's1', { contactId: 'zzz' })], pageContactToProspect: map })
    expect(records).toEqual({})
  })
})

describe('scoring', () => {
  it('scores zero with no activity and says so', () => {
    expect(scoreEngagement(null)).toMatchObject({ score: 0, band: 'none', reasons: ['No activity recorded yet'] })
    expect(scoreEngagement({ views: 0, plays: 0 }).score).toBe(0)
  })
  it('adds exactly the rule weights, each with a reason', () => {
    const r = scoreEngagement({ views: 1, plays: 1, watchPercent: 60 })
    expect(r.score).toBe(WEIGHTS.view + WEIGHTS.play + WEIGHTS.watch50)
    expect(r.reasons).toEqual(['Opened the page', 'Played the video', 'Watched at least half'])
    const full = scoreEngagement({ views: 1, plays: 1, watchPercent: 100, completes: 1, ctaClicks: 1, bookingClicks: 1, formSubmits: 1, repeatVisits: 2, maxScroll: 100, productClicks: 1, heatClicks: 3 })
    expect(full.score).toBe(100); expect(full.band).toBe('high')
  })
  it('a form started but not sent scores; once sent only the send counts', () => {
    expect(scoreEngagement({ formStarts: 1 }).score).toBe(WEIGHTS.formStart)
    expect(scoreEngagement({ formStarts: 1, formSubmits: 1 }).score).toBe(WEIGHTS.formSubmit)
  })
  it('bands are ordered and never mention probability', () => {
    expect(BANDS.map((b) => b.id)).toEqual(['none', 'low', 'medium', 'high'])
    expect(scoreEngagement({ views: 1 }).band).toBe('low')
    expect(JSON.stringify(BANDS)).not.toMatch(/probab|likely|predict/i)
  })
})

describe('buildEngagement', () => {
  it('merges video stats, page counters and interaction events per prospect', () => {
    const events = [ev('view', 's1'), ev('view', 's2'), ev('scroll_25', 's1'), ev('scroll_75', 's1'), ev('booking_click', 's2'), ev('form_start', 's2'), ev('cue_click', 's1', { componentId: 'prod-card' }), ev('cue_click', 's1', { componentId: 'svc-card' }), ev('cue_click', 's1', { componentId: 'nav' })]
    const { records, summary } = buildEngagement({
      videoByContact: { p1: { views: 2, plays: 1, completes: 0, ctaClicks: 1, leads: 0, progress: 80, watchSeconds: 40, lastSeen: '2026-12-12T10:00:00Z' }, p2: { views: 0, plays: 0 } },
      pageByContact: { pc1: { views: 1, maxProgress: 95, lastSeen: '2026-12-13T10:00:00Z' } },
      events, heat: { p1: 4 }, componentKinds: { 'prod-card': 'product', 'svc-card': 'service' }, pageContactToProspect: map,
    })
    const a = records.p1
    expect(a).toMatchObject({ views: 3, plays: 1, watchPercent: 95, ctaClicks: 1, maxScroll: 75, productClicks: 1, serviceClicks: 1, heatClicks: 4, visits: 2, repeatVisits: 1, lastSeen: '2026-12-13T10:00:00Z' })
    expect(a.sources.sort()).toEqual(['events', 'heat', 'page', 'video'])
    expect(summary).toMatchObject({ prospects: 2, productOrService: 1 })
  })
  it('counts repeat visits as distinct sessions that viewed', () => {
    const { records } = buildEngagement({ events: [ev('view', 's1'), ev('view', 's1'), ev('view', 's2'), ev('view', 's3')], pageContactToProspect: map })
    expect(records.p1).toMatchObject({ visits: 3, repeatVisits: 2 })
  })
  it('keeps watch at 100 when completed and tolerates empty or odd input', () => {
    expect(buildEngagement({ videoByContact: { p1: { completes: 1, progress: 10 } } }).records.p1.watchPercent).toBe(100)
    expect(buildEngagement()).toMatchObject({ records: {} })
    expect(buildEngagement({ videoByContact: { p1: { views: 'x', progress: 999 } } }).records.p1.watchPercent).toBe(100)
  })
})

describe('summary, ranking, export', () => {
  const records = buildEngagement({ videoByContact: { p1: { views: 1, plays: 1, progress: 100, completes: 1, ctaClicks: 1, leads: 1 }, p2: { views: 1 } } }).records
  it('counts prospects at each step and divides by prospects with a link', () => {
    const s = summarizeEngagement(Object.values(records), { total: 4 })
    expect(s).toMatchObject({ prospects: 4, opened: 2, played: 1, completed: 1, clicked: 1, formSubmitted: 1, withActivity: 2 })
    expect(s.rates.opened).toBe(50); expect(s.bands.none).toBe(2)
    expect(summarizeEngagement([]).rates.opened).toBeNull()
  })
  it('ranks active prospects first, others in their order, and exports without emails', () => {
    const ps = [{ id: 'p3', firstName: 'Z', email: 'z@z.co' }, { id: 'p2', firstName: '=Bad' }, { id: 'p1', firstName: 'A', company: 'Acme, Inc' }]
    const ranked = rankEngagement(ps, records)
    expect(ranked.map((r) => r.prospect.id)).toEqual(['p1', 'p2', 'p3'])
    expect(ranked[2].rec.score).toBe(0)
    const csv = engagementCsv(ranked)
    expect(csv).toContain("'=Bad"); expect(csv).toContain('"Acme, Inc"'); expect(csv).not.toContain('z@z.co')
  })
})
