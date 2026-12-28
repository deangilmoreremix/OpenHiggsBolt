import { describe, expect, it, vi } from 'vitest'
import { drawComposedThumbnail } from '../../apps/video-outreach/src/lib/outreach/thumb/compose.js'
import { renderComposedStill, cachedLoader } from '../../apps/video-outreach/src/lib/outreach/thumb/render.js'
import { renderBulk, workerRenderingSupported } from '../../apps/video-outreach/src/lib/outreach/thumb/bulk.js'
import { drawPlay, drawDuration, durationLabel, thumbSettings } from '../../apps/video-outreach/src/lib/outreach/thumbnail.js'

function fakeCtx() {
  const calls: any[] = []
  const grad = { addColorStop() {} }
  const ctx: any = {
    calls, font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textBaseline: '',
    fillRect: (...a: any[]) => calls.push(['fillRect', ...a]), drawImage: (...a: any[]) => calls.push(['drawImage', ...a]),
    fillText: (...a: any[]) => calls.push(['fillText', ...a]), measureText: (t: string) => ({ width: String(t).length * 20 }),
    createLinearGradient: () => grad, save() {}, restore() {}, beginPath() {}, closePath() {}, clip() {}, rect() {}, arc() {}, fill() {}, stroke() {}, moveTo() {}, lineTo() {},
    roundRect() {},
  }
  return ctx
}
const pic = (w: number, h: number) => ({ width: w, height: h })
const DRAW = { play: drawPlay, duration: drawDuration, durationLabel }
const base = { width: 960, height: 540, frame: pic(1280, 720), text: 'Hi Mike, this is for you', textColor: '#ffffff', bannerColor: '#000000', fontId: 'inter', play: thumbSettings().play, draw: DRAW }

describe('drawComposedThumbnail', () => {
  it('draws a product split with the picture on its side and reports a clean check', () => {
    const ctx = fakeCtx()
    const out = drawComposedThumbnail(ctx, { ...base, layout: 'split-product', image: pic(1600, 1200), imageRole: 'product', imageFit: 'cover', requested: { image: true } })
    expect(out.layout).toBe('split-product')
    const draws = ctx.calls.filter((c: any[]) => c[0] === 'drawImage')
    expect(draws.length).toBeGreaterThanOrEqual(2) // product + presenter
    expect(out.quality.ok).toBe(true)
    expect(ctx.calls.some((c: any[]) => c[0] === 'fillText')).toBe(true)
  })
  it('puts the brand font first in the canvas font', () => {
    const ctx = fakeCtx(); const fonts: string[] = []
    Object.defineProperty(ctx, 'font', { set: (v) => fonts.push(v), get: () => fonts[fonts.length - 1] || '' })
    drawComposedThumbnail(ctx, { ...base, fontId: 'playfair-display', layout: 'presenter' })
    expect(fonts.some((f) => f.includes('"Playfair Display Variable"'))).toBe(true)
  })
  it('shrinks long text and warns when it had to be shortened', () => {
    const ctx = fakeCtx()
    const out = drawComposedThumbnail(ctx, { ...base, layout: 'split-product', image: pic(1600, 1200), text: 'An extraordinarily long line about everything your company could possibly do next quarter with us '.repeat(3) })
    expect(out.fit.truncated).toBe(true)
    expect(out.quality.issues.some((i: any) => i.id === 'overflow')).toBe(true)
  })
  it('reports a product picture that did not load as missing (an error)', () => {
    const out = drawComposedThumbnail(fakeCtx(), { ...base, layout: 'split-product', image: null, imageRole: 'product', requested: { image: true } })
    expect(out.quality.ok).toBe(false)
    expect(out.quality.issues.find((i: any) => i.id === 'missing-product')?.message).toMatch(/could not be loaded/)
  })
  it('reports a website that did not load, and a too-small picture', () => {
    expect(drawComposedThumbnail(fakeCtx(), { ...base, layout: 'pip-site', site: null, requested: { site: true } }).quality.issues.some((i: any) => i.id === 'missing-website')).toBe(true)
    const tiny = drawComposedThumbnail(fakeCtx(), { ...base, layout: 'split-service', image: pic(120, 80), imageRole: 'service' })
    expect(tiny.quality.issues.some((i: any) => i.id === 'tiny-service')).toBe(true)
  })
  it('flags bad colours', () => {
    const out = drawComposedThumbnail(fakeCtx(), { ...base, layout: 'presenter', textColor: '#808080', bannerColor: '#888888' })
    expect(out.quality.issues.some((i: any) => i.id === 'contrast')).toBe(true)
  })
  it('draws a logo plate and a duration badge when asked', () => {
    const out = drawComposedThumbnail(fakeCtx(), { ...base, layout: 'presenter', logo: pic(400, 120), duration: { show: true, color: '#000', opacity: 0.8 }, seconds: 27 })
    expect(out.rects.logo).not.toBeNull(); expect(out.rects.duration).not.toBeNull()
  })
})

describe('renderComposedStill', () => {
  const env = (extra: any = {}) => ({
    makeCanvas: () => ({ getContext: () => fakeCtx() }),
    loadImage: async (u: string) => (u.includes('bad') ? null : pic(1600, 1200)),
    loadFont: async () => true, toBlob: async () => new Blob(['x'], { type: 'image/jpeg' }), ...extra,
  })
  const job = { layout: 'split-product', text: 'Hi', fontId: 'inter', imageUrl: 'https://p/x.jpg', imageRole: 'product', frame: pic(1280, 720), textColor: '#fff', bannerColor: '#000', play: thumbSettings().play }
  it('returns a blob and the quality result', async () => {
    const r = await renderComposedStill(env(), job)
    expect(r.blob.type).toBe('image/jpeg'); expect(r.quality.ok).toBe(true); expect(r.fontLoaded).toBe(true)
  })
  it('notes a brand font that failed to load but still renders', async () => {
    const r = await renderComposedStill(env({ loadFont: async () => false }), job)
    expect(r.quality.issues.some((i: any) => i.id === 'font-fallback')).toBe(true)
  })
  it('caches loaded pictures and turns failures into null', async () => {
    const load = vi.fn(async (u: string) => { if (u === 'bad') throw new Error('x'); return u })
    const c = cachedLoader(load)
    expect(await c('a')).toBe('a'); expect(await c('a')).toBe('a'); expect(await c('bad')).toBeNull(); expect(await c('')).toBeNull()
    expect(load).toHaveBeenCalledTimes(2)
  })
})

describe('bulk rendering', () => {
  const env = {
    makeCanvas: () => ({ getContext: () => fakeCtx() }), loadImage: async () => pic(1600, 1200), loadFont: async () => true,
    toBlob: async () => new Blob(['x'], { type: 'image/jpeg' }),
  }
  const jobs = Array.from({ length: 5 }, (_, i) => ({ id: `j${i}`, layout: 'presenter', text: `Hi ${i}`, fontId: 'inter', textColor: '#fff', bannerColor: '#000', play: thumbSettings().play }))
  it('falls back to the main thread when there is no worker, in order, with progress', async () => {
    const seen: number[] = []
    const out = await renderBulk(jobs, { frame: pic(1280, 720) as any, workerFactory: null, env, onProgress: (d) => seen.push(d) })
    expect(out.map((r: any) => r.id)).toEqual(['j0', 'j1', 'j2', 'j3', 'j4']); expect(out.every((r: any) => r.blob)).toBe(true)
    expect(seen).toEqual([1, 2, 3, 4, 5])
  })
  it('keeps going when one job fails and says which', async () => {
    let n = 0
    const flaky = { ...env, toBlob: async () => { n += 1; if (n === 2) throw new Error('boom'); return new Blob(['x']) } }
    const out = await renderBulk(jobs.slice(0, 3), { workerFactory: null, env: flaky })
    expect(out[1]).toMatchObject({ id: 'j1', error: 'boom' }); expect(out[0].blob && out[2].blob).toBeTruthy()
  })
  it('stops when aborted', async () => {
    const ac = new AbortController(); ac.abort()
    await expect(renderBulk(jobs, { workerFactory: null, env, signal: ac.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })
  it('uses a worker when one is given, and falls back to the main thread if the worker cannot start', async () => {
    const posted: any[] = []
    class FakeWorker {
      listeners: any[] = []
      addEventListener(t: string, f: any) { if (t === 'message') this.listeners.push(f) }
      terminate() {}
      postMessage(m: any) {
        posted.push(m.task)
        const reply = m.task === 'init' ? { id: m.id, type: 'result', result: true } : { id: m.id, type: 'result', result: { blob: new Blob(['w']), quality: { ok: true, issues: [] }, layout: m.input.layout } }
        setTimeout(() => this.listeners.forEach((f) => f({ data: reply })), 0)
      }
    }
    const g: any = globalThis; const had = g.createImageBitmap
    g.createImageBitmap = async () => ({ close() {} })
    try {
      const out = await renderBulk(jobs.slice(0, 3), { frame: pic(10, 10) as any, workerFactory: () => new FakeWorker() as any, env })
      expect(posted.filter((t) => t === 'init')).toHaveLength(1); expect(posted.filter((t) => t === 'render')).toHaveLength(3)
      expect(out.every((r: any) => r.blob)).toBe(true)
      const broken = await renderBulk(jobs.slice(0, 2), { frame: pic(10, 10) as any, workerFactory: () => { throw new Error('Worker blocked') }, env })
      expect(broken.every((r: any) => r.blob)).toBe(true)
    } finally { g.createImageBitmap = had }
  })
  it('knows whether the browser can render in a worker', () => {
    expect(workerRenderingSupported({} as any)).toBe(false)
    class OC { convertToBlob() {} }
    expect(workerRenderingSupported({ Worker: function () {}, OffscreenCanvas: OC, createImageBitmap() {} } as any)).toBe(true)
  })
})
