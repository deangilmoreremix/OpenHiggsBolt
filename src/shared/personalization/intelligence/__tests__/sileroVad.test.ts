import { describe, it, expect } from 'vitest'
import { resampleMonoTo16k, vadSpansFromProbabilities } from '../sileroVad'

describe('Silero speech check helpers', () => {
  it('leaves 16 kHz audio alone and shortens higher rates to 16 kHz', () => {
    const a = new Float32Array(1600).fill(0.5)
    expect(resampleMonoTo16k(a, 16000)).toBe(a)
    const b = new Float32Array(48000).map((_, i) => Math.sin(i / 50))
    expect(resampleMonoTo16k(b, 48000).length).toBe(16000)
  })

  it('turns per-window probabilities into millisecond spans and joins windows separated by a short gap', () => {
    const p = new Float32Array(40)
    for (let i = 5; i < 12; i += 1) p[i] = 0.9          // 7 windows of speech
    for (let i = 13; i < 18; i += 1) p[i] = 0.8         // one quiet window later: still the same phrase
    p[30] = 0.95                                         // a separate, much later burst
    const { spans, confidence } = vadSpansFromProbabilities(p, 0.3)
    expect(spans).toHaveLength(2)
    expect(spans[0]!.startMs).toBe(160)                  // window 5 x 32 ms
    expect(spans[0]!.endMs).toBe(576)                    // end of window 17 = (17 + 1) x 32 ms
    expect(spans[1]!.startMs).toBe(960)
    expect(confidence).toBeGreaterThan(0.6)
  })

  it('finds no speech in silence', () => {
    expect(vadSpansFromProbabilities(new Float32Array(30), 0.3).spans).toEqual([])
  })
})
