import { afterEach, describe, expect, it } from 'vitest'
import { decodeMaskFile, encodeMaskFile } from '../maskFile'
import { clearMasks, getMaskAt, getMaskResult, getPresenterBounds, hasMasks, injectMasks, getCutoutStatus } from '../maskStore'
import type { SegmentResult } from '../segmentVideo'

const mask = (w: number, h: number, fill: (x: number, y: number) => number) => {
  const data = new Uint8ClampedArray(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = fill(x, y)
  return { w, h, data }
}
const sample = (): SegmentResult => ({
  fps: 15,
  width: 1920,
  height: 1080,
  masks: [mask(8, 4, (x) => (x > 2 && x < 6 ? 255 : 0)), mask(8, 4, (x) => (x > 3 ? 255 : 0)), mask(8, 4, () => 128)],
})

afterEach(() => clearMasks())

describe('mask files', () => {
  it('round-trips every byte, including a mask with all 256 values', () => {
    const all = mask(16, 16, (x, y) => y * 16 + x)
    const back = decodeMaskFile(JSON.parse(JSON.stringify(encodeMaskFile({ fps: 10, width: 640, height: 360, masks: [all] }))))
    expect(Array.from(back.masks[0].data)).toEqual(Array.from(all.data))
    expect(back.fps).toBe(10)
    expect(back.width).toBe(640)
    expect(back.masks[0].w).toBe(16)
  })

  it('refuses empty, mixed-size and corrupt input', () => {
    expect(() => encodeMaskFile({ fps: 15, width: 10, height: 10, masks: [] })).toThrow()
    expect(() => encodeMaskFile({ fps: 15, width: 10, height: 10, masks: [mask(2, 2, () => 1), mask(3, 2, () => 1)] })).toThrow()
    expect(() => decodeMaskFile(null)).toThrow()
    expect(() => decodeMaskFile({ version: 2, masks: ['AA=='] })).toThrow()
    const f = JSON.parse(JSON.stringify(encodeMaskFile(sample())))
    f.masks[1] = 'AAAA'
    expect(() => decodeMaskFile(f)).toThrow(/wrong size/)
  })
})

describe('injectMasks', () => {
  it('makes injected masks behave like measured ones', () => {
    expect(hasMasks('/v.mp4')).toBe(false)
    injectMasks('/v.mp4', sample())
    expect(hasMasks('/v.mp4')).toBe(true)
    expect(getCutoutStatus('/v.mp4')).toEqual({ state: 'ready', progress: 1, error: undefined })
    expect(getMaskResult('/v.mp4')?.masks).toHaveLength(3)
    // time 0 is the first mask exactly; the presenter sits in the middle columns so the bounds are narrower than the frame
    expect(Array.from(getMaskAt('/v.mp4', 0)!.mask.data.slice(0, 8))).toEqual([0, 0, 0, 255, 255, 255, 0, 0])
    const b = getPresenterBounds('/v.mp4')!
    expect(b.aspect).toBeCloseTo(1920 / 1080)
    expect(b.bounds.w).toBeLessThan(1)
  })

  it('refuses an empty set and is per URL', () => {
    expect(() => injectMasks('/v.mp4', { fps: 15, width: 10, height: 10, masks: [] })).toThrow()
    injectMasks('/a.mp4', sample())
    expect(hasMasks('/b.mp4')).toBe(false)
  })
})
