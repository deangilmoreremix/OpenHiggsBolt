import { describe, expect, it } from 'vitest'
import { faceBoxFromMask, cropForFace, smoothCrop, stepFraming, clampCrop } from '../../apps/video-outreach/src/lib/recorder/faceFrame.js'

/** A fake person mask: a head (ellipse-ish box) on top of wider shoulders. */
function personMask(w: number, h: number, head = { x: 300, y: 80, w: 80, h: 100 }, shoulders = { x: 220, y: 190, w: 240, h: 170 }) {
  const m = new Float32Array(w * h)
  const fill = (r: { x: number; y: number; w: number; h: number }) => {
    for (let y = r.y; y < Math.min(h, r.y + r.h); y++) for (let x = r.x; x < Math.min(w, r.x + r.w); x++) m[y * w + x] = 1
  }
  fill(head); fill(shoulders)
  return m
}

describe('faceBoxFromMask', () => {
  it('finds the head centre and width, not the shoulders', () => {
    const f = faceBoxFromMask(personMask(640, 360), 640, 360)!
    expect(f).not.toBeNull()
    expect(f.cx).toBeCloseTo(340 / 640, 1)
    expect(f.size).toBeGreaterThan(70 / 640)
    expect(f.size).toBeLessThan(120 / 640)
    expect(f.cy).toBeGreaterThan(80 / 360)
  })
  it('returns null for an empty mask or a speck', () => {
    expect(faceBoxFromMask(new Float32Array(640 * 360), 640, 360)).toBeNull()
    const speck = new Float32Array(640 * 360)
    for (let y = 10; y < 20; y++) for (let x = 10; x < 30; x++) speck[y * 640 + x] = 1
    expect(faceBoxFromMask(speck, 640, 360)).toBeNull()
  })
  it('returns null for missing input', () => {
    expect(faceBoxFromMask(null as any, 640, 360)).toBeNull()
    expect(faceBoxFromMask(new Float32Array(10), 640, 360)).toBeNull()
  })
})

describe('cropForFace', () => {
  it('returns the whole picture when no face is known', () => {
    const c = cropForFace(null, 1280, 720)
    expect(c).toMatchObject({ x: 0, y: 0, w: 1280, h: 720, zoom: 1 })
  })
  it('keeps the crop inside the picture and the aspect ratio', () => {
    const c = cropForFace({ cx: 0.05, cy: 0.1, size: 0.1 }, 1280, 720)
    expect(c.x).toBeGreaterThanOrEqual(0); expect(c.y).toBeGreaterThanOrEqual(0)
    expect(c.x + c.w).toBeLessThanOrEqual(1280.001); expect(c.y + c.h).toBeLessThanOrEqual(720.001)
    expect(c.w / c.h).toBeCloseTo(16 / 9, 3)
  })
  it('zooms at most maxZoom and centres the head horizontally when there is room', () => {
    const c = cropForFace({ cx: 0.5, cy: 0.4, size: 0.02 }, 1280, 720, { maxZoom: 2 })
    expect(c.zoom).toBeCloseTo(2, 2)
    expect(c.x + c.w / 2).toBeCloseTo(640, 0)
  })
  it('does not zoom when the head is already big', () => {
    expect(cropForFace({ cx: 0.5, cy: 0.5, size: 0.6 }, 1280, 720).zoom).toBeCloseTo(1, 5)
  })
  it('supports a square output', () => {
    const c = cropForFace({ cx: 0.5, cy: 0.4, size: 0.2 }, 1280, 720, { aspect: 1 })
    expect(c.w).toBeCloseTo(c.h, 3)
  })
})

describe('smoothCrop / stepFraming', () => {
  const a = { x: 100, y: 50, w: 640, h: 360, zoom: 2 }
  it('ignores tiny movements', () => {
    expect(smoothCrop(a, { ...a, x: 104 })).toBe(a)
  })
  it('moves part of the way for a big movement', () => {
    const r = smoothCrop(a, { ...a, x: 300 }, { smoothing: 0.5, deadZone: 0.01 })
    expect(r.x).toBeGreaterThan(100); expect(r.x).toBeLessThan(300)
  })
  it('holds the framing briefly when the face is lost, then eases back to full', () => {
    let s: any = stepFraming(null, { cx: 0.5, cy: 0.4, size: 0.1 }, 1280, 720)
    expect(s.active).toBe(true)
    const framed = s.crop
    s = stepFraming(s, null, 1280, 720, { lostAfter: 3 })
    expect(s.crop).toEqual(framed)
    for (let i = 0; i < 200 && s.active; i++) s = stepFraming(s, null, 1280, 720, { lostAfter: 3, smoothing: 0.3 })
    expect(s.active).toBe(false)
    expect(s.crop).toBeNull()
  })
  it('stays off when nobody was ever found', () => {
    expect(stepFraming(null, null, 1280, 720)).toMatchObject({ active: false, crop: null })
  })
  it('clampCrop keeps boxes in bounds', () => {
    const c = clampCrop({ x: -10, y: 900, w: 2000, h: 100 }, 1280, 720)
    expect(c.x).toBe(0); expect(c.w).toBe(1280); expect(c.y + c.h).toBeLessThanOrEqual(720)
  })
})
