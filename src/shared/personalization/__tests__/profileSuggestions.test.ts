import { describe, expect, it } from 'vitest'
import { importedAssetName, introOutroData, recommendAssets, suggestText, voiceoverVariables } from '../profileSuggestions'
import type { DiscoveredAsset } from '../types'

const asset = (over: Partial<DiscoveredAsset>): DiscoveredAsset => ({
  id: 'a', sourceUrl: 'https://x.example/a.jpg', previewUrl: 'https://x.example/a.jpg', sourceType: 'WEBSITE',
  category: 'product', selected: false, recommended: false, rejected: false, assignedSection: null, autoAssigned: false, ...over,
})

describe('recommendAssets', () => {
  it('prefers the product named in the client list, with reasons', () => {
    const recs = recommendAssets([
      asset({ id: 'faucet', relatedName: 'Faucet' }),
      asset({ id: 'sink', relatedName: 'Sink' }),
      asset({ id: 'plain' }),
    ], { productService: 'Sink', sections: ['products'] })
    expect(recs[0]).toMatchObject({ assetId: 'sink', section: 'products' })
    expect(recs[0].reasons.join(' ')).toMatch(/Matches a product or service you listed/)
  })
  it('never recommends people, rejected or irrelevant assets', () => {
    const recs = recommendAssets([
      asset({ id: 'p', category: 'person' }), asset({ id: 'r', rejected: true }), asset({ id: 'i', category: 'irrelevant' }),
    ])
    expect(recs).toEqual([])
  })
  it('is deterministic and stable on ties', () => {
    const list = [asset({ id: 'b' }), asset({ id: 'a' })]
    expect(recommendAssets(list, { sections: ['products'] })).toEqual(recommendAssets([...list].reverse(), { sections: ['products'] }))
  })
  it('uses storefront and interior photos for backgrounds, a logo for the end screen', () => {
    const recs = recommendAssets([
      asset({ id: 's', category: 'storefront' }), asset({ id: 'l', category: 'logo', sourceUrl: 'https://x.example/logo.svg', hasTransparency: true }),
    ])
    expect(recs.find((r) => r.section === 'brand')?.assetId).toBe('s')
    expect(recs.find((r) => r.section === 'logo')?.assetId).toBe('l')
    expect(recs.some((r) => r.section === 'lastFrame' && r.assetId === 'l')).toBe(true)
  })
})

describe('text suggestions', () => {
  const src = 'https://acme.example/'
  const profile = {
    name: 'Acme', brand: { slogan: 'Done right.' },
    offers: [{ text: '20% off drains', source_url: src }, { text: 'Old deal', valid_until: '2020-01-01', source_url: src }],
    ctas: [{ text: 'Call us', url: 'https://acme.example/contact', intent: 'contact' as const, source_url: src },
           { text: 'Book online', url: 'https://acme.example/book', intent: 'booking' as const, source_url: src }],
  }
  it('labels extracted vs composed, drops expired offers, ranks booking before contact', () => {
    const s = suggestText(profile, { businessName: 'Acme Plumbing' }, new Date('2026-06-01'))
    expect(s.find((x) => x.text === 'Done right.')?.origin).toBe('extracted')
    expect(s.find((x) => x.text === 'Acme Plumbing: 20% off drains')?.origin).toBe('composed')
    expect(s.some((x) => x.text === 'Old deal')).toBe(false)
    expect(s.filter((x) => x.field === 'callToAction').map((x) => x.text)).toEqual(['Book online', 'Call us'])
  })
  it('suggests nothing without a profile', () => { expect(suggestText(null)).toEqual([]) })
})

describe('voiceover variables and intro/outro', () => {
  it('returns only variables that have a value', () => {
    const v = voiceoverVariables({ phone: { value: '555-0100' } }, { businessName: 'Acme' })
    expect(Object.keys(v).sort()).toEqual(['business_name', 'phone'])
  })
  it('typed values win over discovered ones', () => {
    expect(voiceoverVariables({ name: 'Found Name' }, { businessName: 'Typed Name' }).business_name?.value).toBe('Typed Name')
  })
  it('intro/outro picks the best logo and lists only real contact lines', () => {
    const d = introOutroData([asset({ id: 'l', category: 'logo' })], { phone: { value: '555' }, address: '' })
    expect(d).toMatchObject({ logoAssetId: 'l', lines: ['555'] })
  })
})

describe('importedAssetName', () => {
  it('uses the website\'s product name, trimmed and capped, else the fallback', () => {
    expect(importedAssetName({ relatedName: '  Brass   Faucet ' }, 'x.jpg')).toBe('Brass Faucet')
    expect(importedAssetName({ relatedName: 'a'.repeat(100) }, 'x.jpg')).toHaveLength(60)
    expect(importedAssetName({}, 'x.jpg')).toBe('x.jpg')
    expect(importedAssetName({ relatedName: '   ' }, 'x.jpg')).toBe('x.jpg')
  })
})
