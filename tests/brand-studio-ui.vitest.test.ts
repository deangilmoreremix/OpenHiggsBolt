import { describe, expect, it } from 'vitest'
import {
  normalizeHex, addUnique, addLine, addColor, defaultPlatformSelection, runPool, groupAssetsByConcept, fontOptions, brandFontOptions,
  defaultFontFamily, paletteSwatches, blockStyle, SIZE_FONT, photoKey, photoGenerateLabel, parseAnimateQuery, animateHref, ANIMATE_DEFAULTS, truncate,
} from '../src/lib/brandStudio/ui'
import { STUDIO_PLATFORMS } from '../src/lib/brandStudio/platforms'
import { defaultLayout } from '../src/lib/brandStudio/layout'

describe('palette hex normalisation', () => {
  it('accepts #rrggbb, rrggbb and #rgb (expanded, lowercased)', () => {
    expect(normalizeHex('#AABBCC')).toBe('#aabbcc')
    expect(normalizeHex('aabbcc')).toBe('#aabbcc')
    expect(normalizeHex('#ABC')).toBe('#aabbcc')
    expect(normalizeHex('  #3366FF ')).toBe('#3366ff')
  })
  it('rejects anything else', () => {
    for (const bad of ['', '#', '#12', '#12345', '#gggggg', 'red', '#1234567']) expect(normalizeHex(bad)).toBeNull()
  })
  it('addColor ignores invalid and duplicate colours', () => {
    expect(addColor(['#aabbcc'], 'nope')).toEqual(['#aabbcc'])
    expect(addColor(['#aabbcc'], '#ABC')).toEqual(['#aabbcc'])
    expect(addColor(['#aabbcc'], '112233')).toEqual(['#aabbcc', '#112233'])
  })
})

describe('chip and line editors', () => {
  it('chips trim and ignore empty and duplicate values', () => {
    expect(addUnique(['a'], '  b ')).toEqual(['a', 'b'])
    expect(addUnique(['a'], 'a')).toEqual(['a'])
    expect(addUnique(['a'], '   ')).toEqual(['a'])
  })
  it('key messages allow duplicates but not empties', () => {
    expect(addLine(['a'], ' a ')).toEqual(['a', 'a'])
    expect(addLine(['a'], '')).toEqual(['a'])
  })
})

describe('platform pre-selection', () => {
  it('selects the recommended platforms (family match selects both Instagram formats)', () => {
    expect(defaultPlatformSelection(['instagram', 'linkedin'])).toEqual(['instagram-feed', 'instagram-story', 'linkedin'])
  })
  it('falls back to all 8 when nothing matches or nothing is recommended', () => {
    const all = STUDIO_PLATFORMS.map((p) => p.id)
    expect(all).toHaveLength(8)
    expect(defaultPlatformSelection(['google_ad', 'tiktok'])).toEqual(all)
    expect(defaultPlatformSelection([])).toEqual(all)
    expect(defaultPlatformSelection(undefined)).toEqual(all)
  })
})

describe('runPool', () => {
  it('never exceeds the concurrency limit, runs everything, and a failing worker does not stop the rest', async () => {
    let inFlight = 0, peak = 0; const done: number[] = []
    await runPool([1, 2, 3, 4, 5, 6, 7, 8], 3, async (n) => {
      inFlight++; peak = Math.max(peak, inFlight)
      await new Promise((r) => setTimeout(r, 5))
      inFlight--
      if (n === 2) throw new Error('boom')
      done.push(n)
    })
    expect(peak).toBe(3)
    expect(done.sort()).toEqual([1, 3, 4, 5, 6, 7, 8])
  })
  it('handles an empty list', async () => { await runPool([], 3, async () => { throw new Error('never') }) })
})

describe('grouping assets under their concept', () => {
  it('groups by concept_index, defaulting missing or invalid to 0, keeping order', () => {
    const g = groupAssetsByConcept([{ id: 'a', concept_index: 1 }, { id: 'b', concept_index: 0 }, { id: 'c' }, { id: 'd', concept_index: 1 }, { id: 'e', concept_index: -2 }, { id: 'f', concept_index: '2' }])
    expect(g[0].map((x: any) => x.id)).toEqual(['b', 'c', 'e'])
    expect(g[1].map((x: any) => x.id)).toEqual(['a', 'd'])
    expect(g[2].map((x: any) => x.id)).toEqual(['f'])
  })
})

describe('asset editor font options', () => {
  it('lists brand fonts first (filtered), then the six system fonts with the upstream values', () => {
    const opts = fontOptions(['Poppins', '', '-apple-system', 'System-UI', 'Lora'])
    expect(opts.slice(0, 2)).toEqual([
      { value: 'Poppins, system-ui, sans-serif', label: 'Poppins (brand)' },
      { value: 'Lora, system-ui, sans-serif', label: 'Lora (brand)' },
    ])
    expect(opts.slice(2).map((o) => o.label)).toEqual(['System Sans', 'System Serif', 'System Mono', 'Inter', 'Helvetica', 'Georgia'])
    expect(opts[2].value).toBe('ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif')
    expect(opts[3].value).toBe("ui-serif, Georgia, Cambria, 'Times New Roman', serif")
    expect(opts[4].value).toBe('ui-monospace, SFMono-Regular, Menlo, Monaco, monospace')
    expect(opts[7].value).toBe('Georgia, serif')
  })
  it('adds the current value as an extra option when it matches none (no blank select)', () => {
    const opts = fontOptions(['Poppins'], 'ui-sans-serif, system-ui, sans-serif')
    expect(opts[opts.length - 1]).toEqual({ value: 'ui-sans-serif, system-ui, sans-serif', label: 'ui-sans-serif, system-ui, sans-serif' })
    expect(fontOptions(['Poppins'], 'Georgia, serif')).toHaveLength(7)
  })
  it('defaults to the first usable brand font so the select always matches', () => {
    expect(defaultFontFamily(['-apple-system', 'Poppins'])).toBe('Poppins, system-ui, sans-serif')
    expect(brandFontOptions([])).toEqual([])
    expect(defaultFontFamily([])).toBe('ui-sans-serif, system-ui, sans-serif')
  })
})

describe('asset editor colours and block rendering', () => {
  it('swatches are white, black, then the brand palette; background adds "none" first', () => {
    expect(paletteSwatches(['#112233'], ['#445566'])).toEqual(['#ffffff', '#000000', '#112233', '#445566'])
    expect(paletteSwatches(['#ffffff'], [], true)).toEqual(['', '#ffffff', '#000000'])
  })
  it('uses the upstream clamp()/cqw size table', () => {
    expect(SIZE_FONT).toEqual({ small: 'clamp(10px, 1.4cqw, 18px)', medium: 'clamp(14px, 2.2cqw, 26px)', large: 'clamp(20px, 3.4cqw, 44px)', huge: 'clamp(28px, 5.5cqw, 80px)' })
  })
  it('renders blocks like upstream: weights, line-height, CTA pill, padded backgrounds, active outline', () => {
    const l = defaultLayout('H', 'B', 'C', 'F', '#112233')
    const h = blockStyle('headline', l.headline, true)
    expect(h).toMatchObject({ fontWeight: 700, lineHeight: 1.15, maxWidth: '90%', padding: 0, borderRadius: 0, fontSize: SIZE_FONT.huge })
    expect(String(h.outline)).toContain('dashed')
    expect(h.textShadow).toBeTruthy() // readability shadow kept when there is no background
    const body = blockStyle('body', l.body, false)
    expect(body.fontWeight).toBe(400)
    expect(body.outline).toBe('none')
    const cta = blockStyle('cta', l.cta, false)
    expect(cta).toMatchObject({ fontWeight: 600, borderRadius: '9999px', padding: '0.5em 1em', background: '#112233' })
    expect(blockStyle('body', { ...l.body, bg: '#000000' }, false)).toMatchObject({ padding: '0.25em 0.5em', borderRadius: '0.25em' })
  })
})

describe('photo studio helpers', () => {
  it('keys a style by category/style and labels the generate button', () => {
    expect(photoKey('food', 'rustic_wood')).toBe('food/rustic_wood')
    expect(photoGenerateLabel(false, 3, false)).toBe('Upload a product first')
    expect(photoGenerateLabel(true, 0, false)).toBe('Generate 0 shots')
    expect(photoGenerateLabel(true, 1, false)).toBe('Generate 1 shot')
    expect(photoGenerateLabel(true, 2, false)).toBe('Generate 2 shots')
    expect(photoGenerateLabel(true, 2, true)).toBe('Generating…')
  })
  it('truncates error text', () => expect(truncate('x'.repeat(200), 100)).toHaveLength(100))
})

describe('animate query params', () => {
  it('reads image, sourceType, sourceId and brandId', () => {
    expect(parseAnimateQuery('?image=https%3A%2F%2Fa.test%2Fi.png&sourceType=asset&sourceId=a1&brandId=b1')).toEqual({ image: 'https://a.test/i.png', sourceType: 'asset', sourceId: 'a1', brandId: 'b1' })
    expect(parseAnimateQuery('?sourceType=photoshoot').sourceType).toBe('photoshoot')
  })
  it('defaults sourceType to upload for anything else', () => {
    expect(parseAnimateQuery('').sourceType).toBe('upload')
    expect(parseAnimateQuery('?sourceType=weird').sourceType).toBe('upload')
  })
  it('builds the links the asset editor and photo studio use', () => {
    expect(animateHref('https://a.test/i.png?x=1', 'photoshoot', 's1')).toBe('/animate?image=https%3A%2F%2Fa.test%2Fi.png%3Fx%3D1&sourceType=photoshoot&sourceId=s1')
  })
  it('has the three upstream default prompts', () => {
    expect(Object.keys(ANIMATE_DEFAULTS)).toEqual(['asset', 'photoshoot', 'upload'])
    expect(ANIMATE_DEFAULTS.upload).toMatch(/^Cinematic motion/)
  })
})
