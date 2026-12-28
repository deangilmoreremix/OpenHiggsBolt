import { describe, expect, it } from 'vitest'
import { fitRects, focalPoint, upscaleFactor, drawFitted } from '../../apps/video-outreach/src/lib/outreach/thumb/cropMath.js'
import { fitText, breakLines } from '../../apps/video-outreach/src/lib/outreach/thumb/fitText.js'
import { contrastRatio, blendHex, checkThumbnailQuality, parseHex, readableOn, qualitySummary } from '../../apps/video-outreach/src/lib/outreach/thumb/quality.js'
import { computeLayout, missingFor, usableLayout, logoPlacement, LAYOUT_IDS } from '../../apps/video-outreach/src/lib/outreach/thumb/layouts.js'
import { buildVariants } from '../../apps/video-outreach/src/lib/outreach/thumb/variants.js'

const mono = (t: string, size: number) => t.length * size * 0.5 // every character is half the font size wide

describe('crop math', () => {
  const box = { x: 0, y: 0, w: 960, h: 540 }
  it('cover fills the box exactly and crops the overflow', () => {
    const r = fitRects(2000, 1000, box, { fit: 'cover' })!
    expect(r.dw).toBe(960); expect(r.dh).toBe(540)
    expect(r.sw / r.sh).toBeCloseTo(960 / 540, 5)
    expect(r.sx).toBeCloseTo((2000 - r.sw) / 2, 3) // centred by default
  })
  it('a focal point moves the crop and stays inside the picture', () => {
    const left = fitRects(2000, 1000, box, { focal: { x: 0, y: 0.5 } })!
    const right = fitRects(2000, 1000, box, { focal: { x: 1, y: 0.5 } })!
    expect(left.sx).toBe(0)
    expect(right.sx + right.sw).toBeCloseTo(2000, 3)
    const tall = fitRects(1000, 2000, box, { focal: { x: 0.5, y: 0 } })!
    expect(tall.sy).toBe(0)
  })
  it('contain shows the whole picture centred with bars', () => {
    const r = fitRects(1000, 1000, box, { fit: 'contain' })!
    expect(r).toMatchObject({ sx: 0, sy: 0, sw: 1000, sh: 1000, dw: 540, dh: 540 })
    expect(r.dx).toBe(210)
  })
  it('zoom crops in further', () => {
    const a = fitRects(2000, 1000, box)!; const b = fitRects(2000, 1000, box, { zoom: 2 })!
    expect(b.sw).toBeCloseTo(a.sw / 2, 3)
  })
  it('bad input gives null / default focal', () => {
    expect(fitRects(0, 100, box)).toBeNull(); expect(fitRects(100, 100, { x: 0, y: 0, w: 0, h: 10 })).toBeNull()
    expect(focalPoint({ x: 'a', y: 9 })).toEqual({ x: 0.5, y: 1 })
  })
  it('reports how much a picture is enlarged', () => {
    expect(upscaleFactor(480, 270, box)).toBeCloseTo(2, 5)
    expect(upscaleFactor(1920, 1080, box)).toBeCloseTo(0.5, 5)
  })
  it('drawFitted calls drawImage with the nine arguments', () => {
    const calls: any[] = []
    drawFitted({ drawImage: (...a: any[]) => calls.push(a) }, { width: 1000, height: 500 }, box)
    expect(calls[0]).toHaveLength(9)
    expect(drawFitted({ drawImage() {} }, { width: 0, height: 0 }, box)).toBeNull()
  })
})

describe('text fitting', () => {
  it('uses the biggest size when the text is short', () => {
    const r = fitText(mono, 'Hi Mike', { maxWidth: 800, maxHeight: 200, maxSize: 46, minSize: 20 })
    expect(r.size).toBe(46); expect(r.lines).toEqual(['Hi Mike']); expect(r.fits).toBe(true); expect(r.shrunk).toBe(false)
  })
  it('shrinks to fit two lines', () => {
    const text = 'A quick idea for Acme Corporation International Holdings'
    const r = fitText(mono, text, { maxWidth: 700, maxHeight: 150, maxLines: 2, maxSize: 46, minSize: 20 })
    expect(r.lines.length).toBeLessThanOrEqual(2); expect(r.fits).toBe(true); expect(r.truncated).toBe(false)
    expect(r.size).toBeLessThan(46)
    for (const l of r.lines) expect(mono(l, r.size)).toBeLessThanOrEqual(700)
  })
  it('shortens with an ellipsis only as a last resort', () => {
    const text = 'word '.repeat(80)
    const r = fitText(mono, text, { maxWidth: 400, maxHeight: 100, maxLines: 2, maxSize: 40, minSize: 20 })
    expect(r.truncated).toBe(true); expect(r.size).toBe(20)
    expect(r.lines[r.lines.length - 1].endsWith('…')).toBe(true)
    for (const l of r.lines) expect(mono(l, 20)).toBeLessThanOrEqual(400)
  })
  it('splits a single word that is wider than the box', () => {
    const lines = breakLines(mono, 'Supercalifragilisticexpialidocious', 20, 100)
    expect(lines.length).toBeGreaterThan(1)
    for (const l of lines) expect(mono(l, 20)).toBeLessThanOrEqual(100)
  })
  it('handles empty text', () => {
    expect(fitText(mono, '   ', { maxWidth: 100 })).toMatchObject({ lines: [], fits: true })
  })
})

describe('quality check', () => {
  it('computes WCAG contrast', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5)
    expect(contrastRatio('nope', '#fff')).toBeNull()
    expect(parseHex('#abc')).toEqual([170, 187, 204])
    expect(readableOn('#101010')).toBe('#ffffff'); expect(readableOn('#f5f5f5')).toBe('#000000')
    expect(blendHex('#000000', '#ffffff', 0.5)).toBe('#808080')
  })
  const base = { width: 960, height: 540, text: 'Hi Mike', textColor: '#ffffff', bannerColor: '#000000', fit: { fits: true, truncated: false, shrunk: false, size: 46 }, textRect: { x: 60, y: 40, w: 400, h: 70 }, images: [] }
  it('passes a good thumbnail', () => {
    const r = checkThumbnailQuality(base)
    expect(r.ok).toBe(true); expect(r.issues).toEqual([]); expect(r.score).toBe(100); expect(qualitySummary(r)).toBe('Looks good')
  })
  it('flags low contrast in plain words', () => {
    const r = checkThumbnailQuality({ ...base, textColor: '#777777', bannerColor: '#808080' })
    expect(r.ok).toBe(false)
    const i = r.issues.find((x) => x.id === 'contrast')!
    expect(i.level).toBe('error'); expect(i.message).toMatch(/hard to read/)
  })
  it('warns about shortened and tiny text', () => {
    expect(checkThumbnailQuality({ ...base, fit: { ...base.fit, truncated: true } }).issues[0]).toMatchObject({ id: 'overflow', level: 'warn' })
    expect(checkThumbnailQuality({ ...base, fit: { ...base.fit, shrunk: true, size: 18 } }).issues.some((x) => x.id === 'small-text')).toBe(true)
  })
  it('checks the safe area and overlaps', () => {
    expect(checkThumbnailQuality({ ...base, textRect: { x: 2, y: 2, w: 400, h: 70 } }).issues.some((x) => x.id === 'safe-area')).toBe(true)
    expect(checkThumbnailQuality({ ...base, playRect: { x: 300, y: 60, w: 100, h: 100 } }).issues.some((x) => x.id === 'text-over-play')).toBe(true)
  })
  it('reports a missing or tiny picture', () => {
    const missing = checkThumbnailQuality({ ...base, images: [{ role: 'product', requested: true, loaded: false }] })
    expect(missing.ok).toBe(false); expect(missing.issues[0].message).toMatch(/product picture could not be loaded/)
    const logo = checkThumbnailQuality({ ...base, images: [{ role: 'logo', requested: true, loaded: false }] })
    expect(logo.ok).toBe(true); expect(logo.issues[0].level).toBe('warn')
    const tiny = checkThumbnailQuality({ ...base, images: [{ role: 'website', requested: true, loaded: true, w: 200, h: 100, upscale: 5 }] })
    expect(tiny.issues[0]).toMatchObject({ id: 'tiny-website', level: 'error' })
    const soft = checkThumbnailQuality({ ...base, images: [{ role: 'service', requested: true, loaded: true, w: 800, h: 600, upscale: 2.4 }] })
    expect(soft.issues[0]).toMatchObject({ id: 'soft-service', level: 'warn' })
  })
  it('flags a thumbnail that is too small itself', () => {
    expect(checkThumbnailQuality({ ...base, width: 300, height: 170 }).issues.some((x) => x.id === 'resolution')).toBe(true)
  })
})

describe('layouts and variants', () => {
  it('every layout returns boxes inside the picture', () => {
    for (const id of LAYOUT_IDS) {
      const L = computeLayout(id, 960, 540)
      for (const b of [L.presenter, L.image, L.background, L.text]) {
        if (!b) continue
        expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0)
        expect(b.x + b.w).toBeLessThanOrEqual(961); expect(b.y + b.h).toBeLessThanOrEqual(541)
      }
    }
  })
  it('split layouts keep the words off the product picture', () => {
    const L = computeLayout('split-product', 960, 540)
    expect(L.text.x + L.text.w).toBeLessThanOrEqual(L.image!.x)
    const S = computeLayout('split-service', 960, 540, { logoTakes: 100 })
    expect(S.text.x).toBeGreaterThanOrEqual(S.image!.x + S.image!.w)
  })
  it('knows what a layout needs and falls back', () => {
    expect(missingFor('split-product', { site: true })).toBe('product')
    expect(missingFor('image-bubble', { service: true })).toBe('')
    expect(usableLayout(['split-product', 'pip-site'], { site: true })).toBe('pip-site')
    expect(usableLayout('split-product', {})).toBe('presenter')
  })
  it('places the logo top right and reports the width it takes', () => {
    const p = logoPlacement({ w: 400, h: 100 }, 960, 540)!
    expect(p.plate.x + p.plate.w).toBeLessThan(960); expect(p.takes).toBeGreaterThan(p.plate.w)
    expect(logoPlacement({ w: 0, h: 0 }, 960, 540)).toBeNull()
  })
  it('builds variations from the pictures a prospect has', () => {
    const v = buildVariants({ have: { site: true, product: true }, baseText: 'Hi {{firstname}}', count: 3 })
    expect(v.map((x) => x.layout)).toEqual(['split-product', 'pip-site', 'bubble-site'])
    expect(v[0].textTemplate).toBe('Hi {{firstname}}'); expect(v[0].imageRole).toBe('product')
    expect(new Set(v.map((x) => x.textTemplate)).size).toBe(3)
    const none = buildVariants({ have: {}, count: 2 })
    expect(none.every((x) => x.layout === 'presenter')).toBe(true); expect(none.length).toBe(2)
    expect(buildVariants({ count: 99 }).length).toBe(6)
  })
})
