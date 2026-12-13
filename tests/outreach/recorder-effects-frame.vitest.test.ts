import { describe, expect, it, vi } from 'vitest'

// effects.js pulls the MediaPipe wasm in with Vite's `?url` suffix (resolved by the studio's build config); stand them in here.
vi.mock('../../apps/video-outreach/src/lib/recorder/mediapipeAssets.js', () => ({ wasmLoaderPath: '/loader.js', wasmBinaryPath: '/engine.wasm' }))

describe('recorder effects: face framing and the wiring fixes', async () => {
  const fx = await import('../../apps/video-outreach/src/lib/recorder/effects.js')
  it('face framing is off by default, and switching it on needs the person mask', () => {
    const off = fx.effectsSettings({})
    expect(off.frame).toBe(false); expect(fx.effectsActive(off)).toBe(false); expect(fx.needsSegmentation(off)).toBe(false)
    const on = fx.effectsSettings({ frame: true })
    expect(fx.effectsActive(on)).toBe(true); expect(fx.needsSegmentation(on)).toBe(true)
  })
  it('the segmenter model path is a file that exists in the host app (public/mediapipe)', async () => {
    expect(fx.SEGMENTER_MODEL).toBe('/mediapipe/selfie_segmenter.tflite')
    const fs = await import('node:fs')
    expect(fs.existsSync(`${process.cwd()}/public${fx.SEGMENTER_MODEL}`)).toBe(true)
  })
  it('built-in backgrounds are inline images (no missing files)', () => {
    for (const b of fx.BUILTIN_BACKGROUNDS) expect(b.src.startsWith('data:image/svg+xml')).toBe(true)
    expect(fx.backgroundSrc('office')).toBe(fx.BUILTIN_BACKGROUNDS[0].src)
  })
  const ctx = () => { const calls: any[] = []; return { calls, save() {}, restore() {}, setTransform() {}, fillRect() {}, set fillStyle(_v: any) {}, set filter(_v: any) {}, set globalAlpha(_v: any) {}, drawImage: (...a: any[]) => calls.push(a) } }
  it('draws the cropped part of the camera picture when framing is on, the whole picture when not', () => {
    const c = ctx()
    fx.compositeFrame(c as any, { frame: {} as any, settings: fx.effectsSettings({ frame: true }), width: 1280, height: 720, crop: { x: 300, y: 100, w: 640, h: 360 } })
    expect(c.calls[0]).toEqual([{}, 300, 100, 640, 360, 0, 0, 1280, 720])
    const d = ctx()
    fx.compositeFrame(d as any, { frame: {} as any, settings: fx.effectsSettings({}), width: 1280, height: 720 })
    expect(d.calls[0]).toEqual([{}, 0, 0, 1280, 720])
  })
  it('blur mode crops the frame and the person together', () => {
    const c = ctx(); const person = { p: 1 }
    fx.compositeFrame(c as any, { frame: { f: 1 } as any, person: person as any, settings: fx.effectsSettings({ mode: 'blur', frame: true }), width: 100, height: 50, crop: { x: 10, y: 5, w: 50, h: 25 } })
    expect(c.calls).toHaveLength(2)
    expect(c.calls.every((a) => a[1] === 10 && a[3] === 50)).toBe(true)
  })
})
