import { describe, expect, it, vi } from 'vitest'
import { APPLY_LIMIT_BYTES, TARGET_BYTES, encodeFreeEditorResult, hasTransparentPixel, planShrinkScale, type EncodeDeps } from '../freeEditorResult'

const blobOf = (size: number, type = 'image/png') => new Blob([new Uint8Array(size)], { type })
const deps = (over: Partial<EncodeDeps> = {}): EncodeDeps => ({
  decode: vi.fn(async () => ({ width: 4000, height: 3000 })),
  hasAlpha: vi.fn(async () => false),
  reencode: vi.fn(async (b: Blob, _s: number, type: string) => blobOf(Math.round(b.size / 4), type)),
  toDataUrl: vi.fn(async () => 'data:image/png;base64,AAAA'),
  ...over,
})

describe('Free Editor result', () => {
  it('sees transparency in any single pixel, not just a sample', () => {
    const data = new Uint8ClampedArray(4 * 100).fill(255)
    expect(hasTransparentPixel(data)).toBe(false)
    data[4 * 57 + 3] = 0
    expect(hasTransparentPixel(data)).toBe(true)
  })

  it('leaves a small picture untouched', async () => {
    const d = deps()
    const r = await encodeFreeEditorResult(blobOf(500_000), d)
    expect(r).toMatchObject({ transparent: false, shrunk: false, width: 4000, height: 3000 })
    expect(d.reencode).not.toHaveBeenCalled()
  })

  it('turns a large opaque PNG into a JPEG first, then shrinks until it fits under the Apply limit', async () => {
    const d = deps()
    const r = await encodeFreeEditorResult(blobOf(TARGET_BYTES * 3), d)
    expect(d.reencode).toHaveBeenCalled()
    expect((d.reencode as ReturnType<typeof vi.fn>).mock.calls[0]![2]).toBe('image/jpeg')
    expect(r.dataUrl).toMatch(/^data:/)
  })

  it('keeps transparency as PNG and reports the shrunk size', async () => {
    const d = deps({ hasAlpha: vi.fn(async () => true) })
    const r = await encodeFreeEditorResult(blobOf(TARGET_BYTES * 2), d)
    expect(r.transparent).toBe(true)
    expect(r.shrunk).toBe(true)
    expect(r.width).toBeLessThan(4000)
    expect((d.reencode as ReturnType<typeof vi.fn>).mock.calls.every((c) => c[2] === 'image/png')).toBe(true)
  })

  it('refuses a picture that stays over 10 MB after shrinking, with a plain message', async () => {
    const d = deps({ reencode: vi.fn(async () => blobOf(APPLY_LIMIT_BYTES + 1)) })
    await expect(encodeFreeEditorResult(blobOf(APPLY_LIMIT_BYTES * 2, 'image/jpeg'), d)).rejects.toThrow(/over 10 MB/)
  })

  it('plans a smaller scale the further over the target it is', () => {
    expect(planShrinkScale(TARGET_BYTES)).toBe(1)
    expect(planShrinkScale(TARGET_BYTES * 4)).toBeLessThan(planShrinkScale(TARGET_BYTES * 2))
    expect(planShrinkScale(TARGET_BYTES * 4, TARGET_BYTES, 2)).toBeLessThan(planShrinkScale(TARGET_BYTES * 4))
  })
})
