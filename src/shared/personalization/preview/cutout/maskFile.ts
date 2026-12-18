import type { SegmentResult } from './segmentVideo'

/**
 * A file form of a measured mask set, so masks can be measured once (in a real browser) and loaded later by a render. Pure and
 * browser-independent: base64 for the bytes, so it works in Node, in the page and in tests.
 */
export interface MaskFile {
  version: 1
  fps: number
  width: number
  height: number
  /** Mask size in pixels (every mask has the same size). */
  w: number
  h: number
  /** One base64 string per mask: w * h bytes, 0..255 presenter confidence. */
  masks: string[]
}

const toBase64 = (bytes: Uint8ClampedArray): string => {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

const fromBase64 = (b64: string): Uint8ClampedArray => {
  const bin = atob(b64)
  const out = new Uint8ClampedArray(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function encodeMaskFile(result: SegmentResult): MaskFile {
  const first = result.masks[0]
  if (!first) throw new Error('There are no masks to save.')
  if (result.masks.some((m) => m.w !== first.w || m.h !== first.h)) throw new Error('The masks are not all the same size.')
  return { version: 1, fps: result.fps, width: result.width, height: result.height, w: first.w, h: first.h, masks: result.masks.map((m) => toBase64(m.data)) }
}

export function decodeMaskFile(file: unknown): SegmentResult {
  const f = file as Partial<MaskFile> | null
  if (!f || f.version !== 1 || !Array.isArray(f.masks) || !f.masks.length) throw new Error('This is not a mask file.')
  const { w, h, fps, width, height } = f as MaskFile
  if (![w, h, fps, width, height].every((n) => Number.isFinite(n) && n > 0)) throw new Error('The mask file has bad sizes.')
  const masks = (f.masks as string[]).map((b64) => {
    const data = fromBase64(b64)
    if (data.length !== w * h) throw new Error('A mask in the file has the wrong size.')
    return { w, h, data }
  })
  return { masks, fps, width, height }
}
