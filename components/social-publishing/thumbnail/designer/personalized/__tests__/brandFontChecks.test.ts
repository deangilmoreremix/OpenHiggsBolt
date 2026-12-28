// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'

const WOFF2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2])
class FakeFace {
  constructor(public family: string, public data: ArrayBuffer) {}
  async load() { if (new Uint8Array(this.data)[16] === 9) throw new Error('bad font data'); return this }
}
type Doc = { fonts: { add: (f: FakeFace) => void; load: (f: string) => Promise<unknown[]>; check: (f: string) => boolean } }
const makeDoc = (check = true): Doc & Document => ({ fonts: { add: () => {}, load: vi.fn(async () => []), check: () => check } }) as unknown as Doc & Document
const file = (bytes: Uint8Array, name: string) => new File([bytes], name)

beforeEach(() => {
  vi.resetModules()
  ;(File.prototype as unknown as { arrayBuffer: () => Promise<ArrayBuffer> }).arrayBuffer = async function (this: Blob) {
    return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result as ArrayBuffer); r.readAsArrayBuffer(this) })
  }
  ;(globalThis as unknown as { FontFace: unknown }).FontFace = FakeFace
})

describe('brand font upload checks', () => {
  it('reads a font format from its first bytes, not its name', async () => {
    const { sniffFontFormat } = await import('../brandFont')
    expect(sniffFontFormat(WOFF2.buffer)).toBe('woff2')
    expect(sniffFontFormat(new Uint8Array([0x77, 0x4f, 0x46, 0x46]).buffer)).toBe('woff')
    expect(sniffFontFormat(new Uint8Array([0, 1, 0, 0, 9]).buffer)).toBe('ttf')
    expect(sniffFontFormat(new Uint8Array([0x4f, 0x54, 0x54, 0x4f]).buffer)).toBe('otf')
    expect(sniffFontFormat(new TextEncoder().encode('<html>not a font').buffer)).toBe('')
  })
  it('refuses a wrong type, a file over 3 MB, an empty file and a missing confirmation, with a plain message', async () => {
    const { checkFontUpload, MAX_FONT_BYTES } = await import('../brandFont')
    expect(checkFontUpload({ name: 'a.png', size: 100 }, true)).toMatch(/WOFF, WOFF2, TTF or OTF/)
    expect(checkFontUpload({ name: 'a.ttf', size: MAX_FONT_BYTES + 1 }, true)).toMatch(/3 MB/)
    expect(checkFontUpload({ name: 'a.ttf', size: MAX_FONT_BYTES }, true)).toBeNull()
    expect(checkFontUpload({ name: 'a.ttf', size: 0 }, true)).toMatch(/empty/)
    expect(checkFontUpload({ name: 'a.woff2', size: 100 }, false)).toMatch(/confirm you may use/)
  })
  it('loadBrandFont refuses without the confirmation and does not register anything', async () => {
    const { loadBrandFont, brandFontReady } = await import('../brandFont')
    const doc = makeDoc()
    await expect(loadBrandFont(file(WOFF2, 'Acme.woff2'), doc, { confirmed: false })).rejects.toThrow(/confirm you may use/)
    expect(brandFontReady('Brand Acme')).toBe(false)
  })
  it('loadBrandFont refuses a file that is not a font, and one the browser cannot parse (never silent)', async () => {
    const { loadBrandFont, brandFontReady } = await import('../brandFont')
    const doc = makeDoc()
    await expect(loadBrandFont(file(new TextEncoder().encode('this is plain text, not a font at all'), 'Fake.ttf'), doc, { confirmed: true })).rejects.toThrow(/not a usable font/)
    const corrupt = new Uint8Array(WOFF2); corrupt[16] = 9
    await expect(loadBrandFont(file(corrupt, 'Broken.woff2'), doc, { confirmed: true })).rejects.toThrow(/could not be read/)
    expect(brandFontReady('Brand Fake')).toBe(false)
    expect(brandFontReady('Brand Broken')).toBe(false)
  })
  it('waits for document.fonts.load for every brand font a design uses and reports the ones that cannot load', async () => {
    const { loadBrandFont, applyBrandFont, waitForBrandFonts, brandFamiliesIn } = await import('../brandFont')
    const { createProject, makeTextLayer } = await import('../../model')
    const doc = makeDoc()
    const family = await loadBrandFont(file(WOFF2, 'Acme.woff2'), doc, { confirmed: true })
    const base = createProject(1280, 720)
    const p = applyBrandFont({ ...base, layers: [makeTextLayer(base, 'headline', 'Hi')] }, family)
    expect(brandFamiliesIn(p)).toEqual([family])
    ;(doc.fonts.load as ReturnType<typeof vi.fn>).mockClear()
    expect(await waitForBrandFonts(p, doc)).toEqual([])
    expect(doc.fonts.load).toHaveBeenCalledWith(`16px "${family}"`)
    // a design that names a font this page does not have (reopened without its file): reported, so the caller can say it fell back
    const ghost = applyBrandFont(p, 'Brand Ghost')
    expect(await waitForBrandFonts(ghost, doc)).toEqual(['Brand Ghost'])
    // the browser says it still cannot draw it
    expect(await waitForBrandFonts(p, makeDoc(false))).toEqual([family])
    expect(await waitForBrandFonts(base, doc)).toEqual([])
  })
})
