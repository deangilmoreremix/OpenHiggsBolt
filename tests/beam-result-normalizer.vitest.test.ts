import { describe, expect, it } from 'vitest'
import { normalizeBeamResult, normalizeBeamUsage } from '../src/server/discoveryBeamPoll'
// @ts-expect-error plain JS module without types
import { adaptWorkerProfile } from '../src/lib/landingPages/enhance/workerProfile.js'

const base = {
  job_id: 'j1', status: 'complete', depth: 'deep', provider_used: 'scrapling_beam',
  pages_crawled: 7, raw_candidates: 40, duration_ms: 1200, cache_hit: false,
}

describe('normalizeBeamResult', () => {
  it('maps worker assets to the modal contract with provenance', () => {
    const out = normalizeBeamResult({
      ...base,
      discovered_assets: [{
        id: 'a1', source_url: 'https://x.example/p', preview_url: 'https://x.example/a.jpg',
        category: 'product', confidence: 0.8, extraction_method: 'scrapling_static', extracted_at: '2026-01-01T00:00:00Z', source_page: 'https://x.example/shop',
      }],
    })!
    const a = (out.discoveredAssets as any[])[0]
    expect(a).toMatchObject({ id: 'a1', previewUrl: 'https://x.example/a.jpg', sourceType: 'WEBSITE', category: 'product', selected: false, rejected: false, sourcePage: 'https://x.example/shop' })
    expect(out.pagesCrawled).toBe(7)
  })
  it('keeps the asset detail the worker found, and drops values that are not plausible', () => {
    const out = normalizeBeamResult({
      ...base,
      discovered_assets: [{
        id: 'a2', source_url: 'https://x.example/p', preview_url: 'https://x.example/logo.svg', category: 'logo', extraction_method: 'm', extracted_at: 't',
        subtype: 'light_on_dark', width: 400, height: 100, aspect_ratio: 4, orientation: 'landscape', transparency_hint: 'likely', reason: 'words in its address or text: logo',
      }, {
        id: 'a3', source_url: 'https://x.example/p', preview_url: 'https://x.example/b.png', category: 'logo', extraction_method: 'm', extracted_at: 't',
        width: -5, height: 10, orientation: 'sideways', transparency_hint: 'maybe',
      }],
    })!
    const [a, b] = out.discoveredAssets as any[]
    expect(a).toMatchObject({ subtype: 'light_on_dark', width: 400, height: 100, aspectRatio: 4, orientation: 'landscape', transparencyHint: 'likely' })
    expect(b.width).toBeUndefined()
    expect(b.orientation).toBeUndefined()
    expect(b.transparencyHint).toBeUndefined()
  })
  it('drops non-http previews and demotes unknown categories', () => {
    const out = normalizeBeamResult({
      ...base,
      discovered_assets: [
        { id: 'b', source_url: 's', preview_url: 'javascript:alert(1)', category: 'logo', extraction_method: 'm', extracted_at: 't' },
        { id: 'c', source_url: 's', preview_url: 'https://x.example/c.png', category: 'weird', extraction_method: 'm', extracted_at: 't' },
      ],
    })!
    const list = out.discoveredAssets as any[]
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ category: 'irrelevant', rejected: true })
  })
  it('returns null without a result', () => { expect(normalizeBeamResult(undefined)).toBeNull() })
  it('carries Phase 26 usage and blocked_reason through, camelCased', () => {
    const out = normalizeBeamResult({
      ...base,
      discovered_assets: [],
      usage: { pages_crawled: 7, bytes_fetched: 123456, duration_ms: 1200, pages_blocked: 1 },
      blocked_reason: 'challenge-marker:cdn-cgi/challenge-platform',
    } as any)!
    expect(out.usage).toEqual({ pagesCrawled: 7, bytesFetched: 123456, durationMs: 1200, pagesBlocked: 1 })
    expect(out.blockedReason).toBe('challenge-marker:cdn-cgi/challenge-platform')
    // The pre-existing keys are untouched.
    expect(out).toMatchObject({ pagesCrawled: 7, rawCandidates: 40, duration: 1200, cacheHit: false, providerUsed: 'scrapling_beam' })
  })
  it('leaves usage undefined (never a fake zero) for a worker that has not been redeployed', () => {
    const out = normalizeBeamResult({ ...base, discovered_assets: [] })!
    expect(out.usage).toBeUndefined()
    expect(out.blockedReason).toBeUndefined()
    expect(normalizeBeamUsage(null)).toBeUndefined()
    expect(normalizeBeamUsage({})).toBeUndefined()
    expect(normalizeBeamUsage({ pages_crawled: -3, bytes_fetched: Number.NaN, duration_ms: 'x' as any, pages_blocked: 0 })).toEqual({ pagesCrawled: undefined, bytesFetched: undefined, durationMs: undefined, pagesBlocked: 0 })
  })
  it('passes the new business_profile fields through untouched, provenance included', () => {
    const profile = {
      name: 'Acme',
      faqs: [{ question: 'Q?', answer: 'A', source_url: 'https://x.example/', method: 'details-summary', confidence: 0.75 }],
      ratings: [{ kind: 'aggregate', rating_value: 4.8, review_count: 90, source_url: 'https://x.example/', method: 'json-ld', confidence: 0.9, published_by: 'site' }],
      events: [{ name: 'Jazz', start_date: '2026-12-20', source_url: 'https://x.example/e', method: 'json-ld', confidence: 0.9 }],
      team_members: [{ name: 'Ada Lovelace', role: 'Head Plumber', source_url: 'https://x.example/t', method: 'team-section', confidence: 0.65 }],
      headlines: [{ text: 'Acme Plumbing', kind: 'h1', source_url: 'https://x.example/', method: 'html-h1', confidence: 0.8 }],
      industry_hints: [{ value: 'Plumber', label: 'Plumber', kind: 'schema-type', source_url: 'https://x.example/', method: 'json-ld', confidence: 0.9 }],
      ctas: [{ url: 'https://x.example/book', text: 'Book a visit', intent: 'booking', source_url: 'https://x.example/', method: 'anchor-text', confidence: 0.7 }],
    }
    const out = normalizeBeamResult({ ...base, discovered_assets: [], business_profile: profile })!
    expect(out.businessProfile).toBe(profile)
  })
  it('workerProfile maps the Phase 26 rows with provenance, and an old worker profile still maps', () => {
    const src = 'https://x.example/'
    const out = adaptWorkerProfile({
      name: 'Acme', website: src, extraction_method: 'scrapling_static',
      faqs: [{ question: 'Q?', answer: 'A', source_url: src, method: 'details-summary', confidence: 0.75 }],
      ratings: [{ kind: 'aggregate', rating_value: 4.8, best_rating: 5, review_count: 90, item_name: 'Acme', source_url: src, method: 'json-ld', confidence: 0.9, published_by: 'site' }, { kind: 'aggregate', rating_value: null }],
      events: [{ name: 'Jazz', start_date: '2026-12-20', location: 'Hall', source_url: src, method: 'microdata', confidence: 0.85 }],
      team_members: [{ name: 'Ada Lovelace', role: 'Head Plumber', profile_url: src + 't/ada', source_url: src, method: 'team-section', confidence: 0.65 }],
      headlines: [{ text: 'Acme Plumbing', subtext: null, kind: 'h1', source_url: src, method: 'html-h1', confidence: 0.8 }],
      industry_hints: [{ value: 'Plumber', label: 'Plumber', kind: 'schema-type', source_url: src, method: 'json-ld', confidence: 0.9 }, { value: 'business.business', kind: 'og-type', source_url: src, method: 'opengraph', confidence: 0.7 }],
      ctas: [{ url: src + 'book', text: 'Book a visit', intent: 'booking', source_url: src, method: 'booking-platform', confidence: 0.5 }],
    })
    expect(out.faqs[0]).toMatchObject({ q: 'Q?', a: 'A', sourceUrl: src, method: 'page-text', confidence: 0.75 })
    expect(out.ratings).toHaveLength(1)
    expect(out.ratings[0]).toMatchObject({ kind: 'aggregate', value: 4.8, best: 5, reviewCount: 90, publishedBy: 'site', sourceUrl: src, method: 'structured-data', confidence: 0.9 })
    expect(out.events[0]).toMatchObject({ name: 'Jazz', startDate: '2026-12-20', location: 'Hall', method: 'structured-data' })
    expect(out.team[0]).toMatchObject({ name: 'Ada Lovelace', role: 'Head Plumber', profileUrl: src + 't/ada', method: 'page-text', confidence: 0.65 })
    expect(out.headlines[0]).toMatchObject({ text: 'Acme Plumbing', kind: 'h1', method: 'page-text' })
    expect(out.industryHints.map((h: any) => [h.value, h.method])).toEqual([['Plumber', 'structured-data'], ['business.business', 'meta-tag']])
    expect(out.ctas[0]).toMatchObject({ intent: 'booking', method: 'page-text', confidence: 0.5 })
    // A profile from a worker that has not been redeployed has none of the keys: the lists are empty, nothing is invented.
    const old = adaptWorkerProfile({ name: 'Old', website: src, extraction_method: 'scrapling_static', faqs: [{ question: 'Q?', answer: 'A', source_url: src }] })
    expect(old.ratings).toEqual([]); expect(old.events).toEqual([]); expect(old.team).toEqual([]); expect(old.headlines).toEqual([]); expect(old.industryHints).toEqual([])
    expect(old.faqs[0]).toMatchObject({ q: 'Q?', sourceUrl: src })
  })
})
