import { describe, expect, it } from 'vitest'
import { runSpokenLineQa, paidCheck, qaSummary, type SpokenLineQaInput } from '../spokenLineQa'

const tone = (sec: number, v = 0.3, rate = 1000) => new Float32Array(Math.round(sec * rate)).fill(v)
const base: SpokenLineQaInput = { writtenText: 'Hi Sarah, welcome to Acme Dental.', spokenText: 'Hi Sarah, welcome to Acme Dental.', applied: [], samples: tone(3), sampleRate: 1000, preview: false, asWritten: false, entries: [], videoSec: 10, speed: 1, paid: { calls: [], inspected: 12, complete: true } }
const by = (c: ReturnType<typeof runSpokenLineQa>, id: string) => c.find((x) => x.id === id)!

describe('runSpokenLineQa', () => {
  it('passes a clean line and reports real numbers', () => {
    const c = runSpokenLineQa(base)
    expect(by(c, 'tokens').status).toBe('pass'); expect(by(c, 'silent').detail).toMatch(/0\.300/); expect(by(c, 'fit').status).toBe('pass')
    expect(by(c, 'paid').status).toBe('pass'); expect(by(c, 'paid').detail).toMatch(/12 requests/)
    expect(qaSummary(c).fail).toBe(0)
  })
  it('fails an unresolved {{token}} and warns on sample data', () => {
    expect(by(runSpokenLineQa({ ...base, writtenText: 'Hi {{first_name}}.' }), 'tokens').status).toBe('fail')
    expect(by(runSpokenLineQa({ ...base, preview: true }), 'tokens').status).toBe('warn')
  })
  it('fails silence and warns on clipping, measured from the samples', () => {
    expect(by(runSpokenLineQa({ ...base, samples: tone(3, 0) }), 'silent').status).toBe('fail')
    expect(by(runSpokenLineQa({ ...base, samples: tone(3, 1) }), 'clip').status).toBe('warn')
  })
  it('compares the line with the video and says which speed would fit', () => {
    const over = by(runSpokenLineQa({ ...base, videoSec: 2 }), 'fit')
    expect(over.status).toBe('fail'); expect(over.detail).toMatch(/1s longer/); expect(over.fix).toMatch(/Speed up to 1\.5x/)
    expect(by(runSpokenLineQa({ ...base, videoSec: 1 }), 'fit').fix).toMatch(/shorten/)
    expect(by(runSpokenLineQa({ ...base, videoSec: null }), 'fit').status).toBe('not-checked')
  })
  it('reviews pronunciation changes, warns on an entry that matched but was not applied, and never says pass', () => {
    const applied = by(runSpokenLineQa({ ...base, applied: [{ written: 'Sarah', spoken: 'Sara' }] }), 'pronunciation')
    expect(applied.status).toBe('review'); expect(applied.detail).toMatch(/Sarah → Sara/)
    expect(by(runSpokenLineQa({ ...base, entries: [{ written: 'Dental', spoken: 'den-tal' }] }), 'pronunciation').status).toBe('warn')
    expect(by(runSpokenLineQa({ ...base, asWritten: true }), 'pronunciation').status).toBe('review')
    expect(by(runSpokenLineQa(base), 'pronunciation').status).toBe('review')
  })
  it('paid detector: warns on a paid request, and is not-checked when the browser dropped entries', () => {
    expect(paidCheck({ calls: [{ service: 'MuAPI', count: 2, example: 'https://api.muapi.ai/x' }], inspected: 5, complete: true }).status).toBe('warn')
    expect(paidCheck({ calls: [], inspected: 250, complete: false }).status).toBe('not-checked')
    expect(paidCheck(null).status).toBe('not-checked')
  })
})
