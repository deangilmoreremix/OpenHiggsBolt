// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error plain JS
import { cleanBrandFont, ensureBrandFont, fallbackNotice, importBrandFont, readyFamily, _resetReady } from '../../apps/video-outreach/src/lib/outreach/thumb/uploadedFont.js'
import { thumbSettings, drawThumbnail } from '../../apps/video-outreach/src/lib/outreach/thumbnail.js'

const WOFF2 = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2])
const memStore = () => { const m = new Map<string, string>(); return { m, get: async (k: string) => m.get(k), set: async (k: string, v: string) => { m.set(k, v) }, del: async (k: string) => { m.delete(k) } } }

// A fake of the shared engine (personalized/brandFont.ts) so this file tests only the Outreach glue.
const fakeBridge = (opts: { corrupt?: boolean } = {}) => {
  const registered = new Map<string, string>()
  const B = {
    loadBrandFont: vi.fn(async (f: File, _doc: unknown, o: { confirmed: boolean }) => {
      if (!o.confirmed) throw new Error('Tick the box to confirm you may use this font.')
      if (opts.corrupt) throw new Error('That font file could not be read by the browser (it may be damaged).')
      const family = `Brand ${f.name.replace(/\.\w+$/, '')}`; registered.set(family, `data:font/woff2;base64,AAAA`); return family
    }),
    brandFontData: (fam: string) => registered.get(fam) || '',
    brandFontReady: (fam: string) => registered.has(fam),
    restoreBrandFonts: vi.fn(async (fonts: Record<string, string>) => { for (const [k, v] of Object.entries(fonts)) registered.set(k, v) }),
  }
  return { B, bridge: async () => B, registered }
}
const doc = (check = true) => ({ fonts: { load: vi.fn(async () => []), check: () => check } }) as unknown as Document

beforeEach(() => { _resetReady() })

describe('thumbnail settings keep only a safe brand font name', () => {
  it('accepts { family, name } and drops anything else', () => {
    expect(thumbSettings({}).brandFont).toBeNull()
    expect(thumbSettings({ brandFont: { family: 'Brand Acme Sans', name: 'Acme Sans' } }).brandFont).toEqual({ family: 'Brand Acme Sans', name: 'Acme Sans' })
    expect(thumbSettings({ brandFont: { family: 'Arial", evil', name: 'x' } }).brandFont).toBeNull()
    expect(thumbSettings({ brandFont: 'Brand Acme' }).brandFont).toBeNull()
    expect(cleanBrandFont({ family: 'Brand ' + 'x'.repeat(40) })).toBeNull()
  })
})

describe('importBrandFont', () => {
  it('registers the font, keeps it on this device and marks it drawable', async () => {
    const { bridge } = fakeBridge(); const store = memStore()
    const r = await importBrandFont(new File([WOFF2], 'Acme.woff2'), { confirmed: true, bridge, store, doc: doc() })
    expect(r).toEqual({ family: 'Brand Acme', name: 'Acme', kept: true })
    expect([...store.m.keys()]).toEqual(['smartvideo-outreach-brand-font-v1:Brand Acme'])
    expect(readyFamily({ family: 'Brand Acme', name: 'Acme' })).toBe('Brand Acme')
  })
  it('refuses without the confirmation and keeps nothing', async () => {
    const { bridge } = fakeBridge(); const store = memStore()
    await expect(importBrandFont(new File([WOFF2], 'Acme.woff2'), { confirmed: false, bridge, store, doc: doc() })).rejects.toThrow(/confirm you may use/)
    expect(store.m.size).toBe(0)
  })
  it('a corrupt font is refused with a message and is never marked drawable', async () => {
    const { bridge } = fakeBridge({ corrupt: true }); const store = memStore()
    await expect(importBrandFont(new File([WOFF2], 'Acme.woff2'), { confirmed: true, bridge, store, doc: doc() })).rejects.toThrow(/could not be read/)
    expect(readyFamily({ family: 'Brand Acme', name: 'Acme' })).toBe('')
  })
  it('says so when the copy could not be kept on this device', async () => {
    const { bridge } = fakeBridge()
    const store = { get: async () => undefined, set: async () => { throw new Error('quota') }, del: async () => {} }
    const r = await importBrandFont(new File([WOFF2], 'Acme.woff2'), { confirmed: true, bridge, store, doc: doc() })
    expect(r.kept).toBe(false)
  })
})

describe('ensureBrandFont (the wait before a preview or an export draws)', () => {
  const bf = { family: 'Brand Acme', name: 'Acme' }
  it('has nothing to wait for when no font is set', async () => {
    expect(await ensureBrandFont(null, { bridge: async () => ({}), store: memStore(), doc: doc() })).toEqual({ ok: true, family: '', reason: '' })
  })
  it('after a reload, re-registers the saved copy and waits for document.fonts.load', async () => {
    const { B, bridge } = fakeBridge(); const store = memStore(); store.m.set('smartvideo-outreach-brand-font-v1:Brand Acme', 'data:font/woff2;base64,AAAA')
    const d = doc()
    const r = await ensureBrandFont(bf, { bridge, store, doc: d })
    expect(r.ok).toBe(true)
    expect(B.restoreBrandFonts).toHaveBeenCalledTimes(1)
    expect(d.fonts.load).toHaveBeenCalledWith('800 20px "Brand Acme"')
    expect(readyFamily(bf)).toBe('Brand Acme')
  })
  it('on another device (no saved copy) it reports a reason and the family is not used', async () => {
    const { bridge } = fakeBridge()
    const r = await ensureBrandFont(bf, { bridge, store: memStore(), doc: doc() })
    expect(r.ok).toBe(false); expect(r.reason).toMatch(/not on this device/)
    expect(readyFamily(bf)).toBe('')
    expect(fallbackNotice(r.reason)).toMatch(/default font \(Inter\) was used/)
  })
  it('a saved copy the browser cannot use is reported, never drawn', async () => {
    const { bridge } = fakeBridge(); const store = memStore(); store.m.set('smartvideo-outreach-brand-font-v1:Brand Acme', 'data:font/woff2;base64,AAAA')
    const r = await ensureBrandFont(bf, { bridge, store, doc: doc(false) })
    expect(r.ok).toBe(false); expect(readyFamily(bf)).toBe('')
  })
})

describe('the classic look draws with the brand font first, then falls back', () => {
  const ctxFor = () => { const fonts: string[] = []; const ctx: Record<string, unknown> = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: (_t, k, v) => { if (k === 'font') fonts.push(String(v)); return true } }) as never; return { ctx: ctx as unknown as CanvasRenderingContext2D, fonts } }
  it('puts the brand family first in the font stack', () => {
    const a = ctxFor(); drawThumbnail(a.ctx, { frame: null, text: 'Hi Ann', play: { show: false }, brandFamily: 'Brand Acme' })
    expect(a.fonts.find((f) => /800 /.test(f))).toMatch(/^800 \d+px "Brand Acme", Inter,/)
    const b = ctxFor(); drawThumbnail(b.ctx, { frame: null, text: 'Hi Ann', play: { show: false } })
    expect(b.fonts.find((f) => /800 /.test(f))).toMatch(/^800 \d+px Inter,/)
    const c = ctxFor(); drawThumbnail(c.ctx, { frame: null, text: 'Hi Ann', play: { show: false }, brandFamily: 'x"; evil' })
    expect(c.fonts.find((f) => /800 /.test(f))).not.toMatch(/evil/)
  })
})
