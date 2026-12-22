// @vitest-environment jsdom
// The Video Pages review shows what the website reader found beyond the basics, each fact with its source link and its own tick.
// Fixture: output of the worker's own extractor (see workerProfileMapping.test.js); NOT a live production run.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
import BusinessProfileReview, { approvedView } from '../BusinessProfileReview'
import fixture from '@/src/lib/landingPages/__tests__/fixtures/beamWorkerComplete.json'
import { normalizeDiscovery } from '@/src/lib/landingPages/enhance/businessProfile.js'
import { sanitizeSavedProfile } from '@/src/lib/landingPages/enhance/savedProfile.js'

const bp: any = { ...fixture.business_profile, jobs: [{ title: 'Chef', source_url: 'https://joes.example/jobs' }], credentials: [{ kind: 'award', text: 'Best of Austin' }], brand: { ...fixture.business_profile.brand, personality: 'warm', tone_of_voice: 'friendly' } }
const fresh = () => sanitizeSavedProfile(normalizeDiscovery({ status: 'complete', result: { depth: 'complete_profile', businessProfile: bp } }, { websiteUrl: 'https://joes.example', scope: 'complete_profile', now: '2026-12-02T00:00:00.000Z' }))

let current: any
let root: any
function Harness() {
  const [p, setP] = React.useState<any>(current)
  return <BusinessProfileReview profile={p} onChange={(n: any) => { current = n; setP(n) }} />
}
const mount = () => { const h = document.createElement('div'); document.body.appendChild(h); root = createRoot(h); act(() => { root.render(<Harness />) }); return h }
const box = (label: string) => document.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement
const click = (el: Element) => act(() => { (el as HTMLElement).click() })

beforeEach(() => { document.body.innerHTML = ''; current = fresh() })

describe('Video Pages review: worker facts', () => {
  it('shows each group inside the existing Disclosure sections, with a source link on every fact', () => {
    const h = mount()
    const titles = [...h.querySelectorAll('[data-worker-facts] details > summary')].map((s) => s.textContent)
    ;['Selling points', 'Calls to action', 'Social profiles', 'Brand wording and fonts', 'Jobs', 'Credentials and awards'].forEach((t) => expect(titles.some((x) => x?.startsWith(t))).toBe(true))
    const facts = [...h.querySelectorAll('[data-worker-fact]')]
    expect(facts.length).toBeGreaterThanOrEqual(10)
    facts.forEach((f) => { expect(f.querySelector('input[type="checkbox"]')).toBeTruthy(); expect(f.textContent).toMatch(/from/) })
    const point = h.querySelector('[data-worker-fact^="sell-"]')!
    expect(point.querySelector('a')!.getAttribute('href')).toBe('https://joes.example/')
    expect(point.textContent).toMatch(/50% sure/)
    expect(h.querySelector('[data-worker-meta]')!.textContent).toMatch(/scrapling_static/)
  })
  it('adds no extra buttons: only checkboxes and the rights select', () => {
    const h = mount()
    const inFacts = h.querySelectorAll('[data-worker-facts] button')
    expect(inFacts.length).toBe(0)
  })
  it('nothing is ticked for the owner; ticking a selling point, a social link and a brand line records approval', () => {
    const h = mount()
    expect([...h.querySelectorAll('[data-worker-fact] input[type="checkbox"]')].every((c) => !(c as HTMLInputElement).checked)).toBe(true)
    click(box('Use selling point: Family owned and licensed since 1999.'))
    click(box('Use facebook profile'))
    click(box('Use brand messaging'))
    expect(current.sellingPoints[0].approved).toBe(true)
    expect(current.approvedExtras.sort()).toEqual(['brand.messaging', 'social.facebook'])
    expect(box('Use facebook profile').checked).toBe(true)
    click(box('Use facebook profile'))
    expect(current.approvedExtras).toEqual(['brand.messaging'])
    void h
  })
  it('the approved view carries only ticked worker facts, and a video needs a rights decision as well', () => {
    const h = mount()
    expect(JSON.stringify(approvedView(current).sellingPoints)).toBe('[]')
    click(box('Use selling point: Family owned and licensed since 1999.'))
    click(box('Use video: joes.example'))   // the Videos section (VideosReview) is outside the worker-facts group since Task 03
    click(box('Use facebook profile'))
    click(box('Use personality'.replace('Use personality', 'Use brand personality')))
    let v = approvedView(current)
    expect(v.sellingPoints).toHaveLength(1)
    expect(v.videos).toEqual([])                                // approved but rights not chosen yet
    expect(v.socialProfiles).toEqual({ facebook: 'https://www.facebook.com/joespizza' })
    expect(v.brand.personality).toBe('warm'); expect(v.brand.messaging).toBeUndefined(); expect(v.brand.toneOfVoice).toBeUndefined()
    expect(v.ctas).toEqual([]); expect(v.extras.jobs).toEqual([])
    expect(h.querySelector('[data-video] [data-video-status]')!.textContent).toBe('Confirm you own it or have a licence to use it')
    const select = h.querySelector('[data-video] select') as HTMLSelectElement
    act(() => { select.value = 'owned'; select.dispatchEvent(new Event('change', { bubbles: true })) })
    v = approvedView(current)
    expect(v.videos).toHaveLength(1)
    expect(h.querySelector('[data-video] [data-video-status]')!.textContent).toMatch(/^Ready to use/)
    act(() => { select.value = 'rejected'; select.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(approvedView(current).videos).toEqual([]); expect(current.videos[0].approved).toBe(false)
    expect(box('Use video: joes.example').disabled).toBe(true)
  })
  it('an older saved profile with none of these fields still reviews and approves', () => {
    current = { ...fresh(), sellingPoints: undefined, ctas: undefined, videos: undefined, socialProfiles: undefined, extras: undefined, workerMeta: undefined, approvedExtras: undefined, brand: { colors: [], fonts: [], logoId: '', tone: null } }
    const h = mount()
    expect(h.querySelector('[data-worker-facts]')).toBeNull()
    expect(approvedView(current).sellingPoints).toEqual([])
    expect(h.querySelector('[data-business-profile-review]')).toBeTruthy()
  })
})

describe('Video Pages review: ratings, events, team, headlines, industry hints', () => {
  const SRC = { source_url: 'https://joes.example/about', method: 'structured-data', confidence: 0.8 }
  const extra = {
    ratings: [{ kind: 'aggregate', rating_value: 4.6, best_rating: 5, review_count: 120, ...SRC }],
    events: [{ name: 'Pizza night', start_date: '2026-12-20', ...SRC }],
    team_members: [{ name: 'Joe Rossi', role: 'Owner', ...SRC }],
    headlines: [{ text: 'Wood-fired since 1999', ...SRC }],
    industry_hints: [{ value: 'restaurant', label: 'Restaurant', ...SRC }],
  }
  beforeEach(() => { current = sanitizeSavedProfile(normalizeDiscovery({ status: 'complete', result: { depth: 'complete_profile', businessProfile: { ...bp, ...extra } } }, { websiteUrl: 'https://joes.example', scope: 'complete_profile', now: '2026-12-02T00:00:00.000Z' })) })
  it('shows each with a source link, labels ratings as published by the site, ticks nothing', () => {
    const h = mount()
    const titles = [...h.querySelectorAll('[data-worker-facts] details > summary')].map((s) => s.textContent || '')
    ;['Published ratings', 'Events', 'Team members', 'Headlines', 'Industry hints'].forEach((t) => expect(titles.some((x) => x.startsWith(t))).toBe(true))
    const rating = h.querySelector('[data-worker-fact^="rate-"]')!
    expect(rating.textContent).toMatch(/4\.6 out of 5/)
    expect(rating.querySelector('[data-rating-label]')!.textContent).toMatch(/Published by the site/)
    expect(rating.querySelector('a')!.getAttribute('href')).toBe('https://joes.example/about')
    expect((rating.querySelector('input') as HTMLInputElement).checked).toBe(false)
  })
  it('only ticked items reach the approved view', () => {
    mount()
    const v0 = approvedView(current)
    ;['ratings', 'events', 'team', 'headlines', 'industryHints'].forEach((k) => expect(v0[k]).toEqual([]))
    click(box('Use rating: 4.6 out of 5 (120 reviews)'))
    click(box('Use team member: Joe Rossi'))
    const v = approvedView(current)
    expect(v.ratings).toHaveLength(1); expect(v.team).toHaveLength(1); expect(v.events).toEqual([])
    click(box('Use team member: Joe Rossi'))
    expect(approvedView(current).team).toEqual([])
  })
})
