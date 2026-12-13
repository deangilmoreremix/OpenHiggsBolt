import { describe, expect, it } from 'vitest'
import { normalizeBeamResult } from '../src/server/discoveryBeamPoll'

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
})
