import { describe, expect, it, vi } from 'vitest'

// Integration regression (VO-02): the recorder's single "Reduce background noise" switch now has a strength slider, so the worklet
// mixes the cleaned sound with the original, delayed by the stage's own latency so the two line up.
const rec = '../../apps/video-outreach/src/lib/recorder'

async function loadProcessor(amount: number | undefined) {
  let Registered: any
  vi.stubGlobal('AudioWorkletProcessor', class { port: any = { postMessage() {}, onmessage: null } })
  vi.stubGlobal('registerProcessor', (_n: string, cls: any) => { Registered = cls })
  vi.stubGlobal('sampleRate', 48000)
  const mod = await import(/* @vite-ignore */ `${rec}/rnnoiseDenoise.worklet.js?strength=${amount}`)
  const p = new Registered(amount === undefined ? undefined : { processorOptions: { amount } })
  return { p, mod }
}
const block = (seed: number) => Float32Array.from({ length: 128 }, (_, k) => Math.sin((seed * 128 + k) * 0.05) * 0.4)

describe('noise removal strength', () => {
  it('clamps the strength to 0..1 and falls back for anything that is not a number', async () => {
    const { mod } = await loadProcessor(1)
    expect(mod.clampAmount(0.5)).toBe(0.5)
    expect(mod.clampAmount(7)).toBe(1)
    expect(mod.clampAmount(-3)).toBe(0)
    expect(mod.clampAmount('x', 0.8)).toBe(0.8)
    expect(mod.clampAmount(undefined)).toBe(1)
  })
  it('at strength 0 the take is the original sound, delayed by the whole stage latency (engine queue plus the WASM lag) (never silenced or altered)', async () => {
    const { p } = await loadProcessor(0)
    const delay = p.latencySamples
    const ins: number[] = []; const outs: number[] = []
    for (let b = 0; b < 40; b += 1) {
      const i = block(b); const o = new Float32Array(128)
      p.process([[i]], [[o]])
      ins.push(...i); outs.push(...o)
    }
    for (let k = delay + 600; k < outs.length; k += 97) expect(outs[k]).toBeCloseTo(ins[k - delay], 5)
  })
  it('a strength change message takes effect, and the default is full strength', async () => {
    const full = await loadProcessor(undefined)
    expect(full.p.amount).toBe(1)
    full.p.port.onmessage({ data: { type: 'amount', amount: 0.25 } })
    expect(full.p.amount).toBe(0.25)
    full.p.port.onmessage({ data: { type: 'amount', amount: 'bad' } })
    expect(full.p.amount).toBe(0.25)
  })
})
