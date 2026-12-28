import { describe, expect, it } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'

// VO-02 integration guards: three ported branches touched the same studio files; these keep the merge from regressing into
// duplicate controls, a second engine, or a feature that is built but not reachable from the interface.
const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8')
const studio = read('apps/video-outreach/src/components/OutreachStudio.js')
const recorder = read('apps/video-outreach/src/components/modals/RecorderModal.jsx')

describe('recorder noise removal: one switch, one live engine', () => {
  it('has exactly one noise switch plus its strength slider, wired to the existing denoise worklet through the one-context live chain', () => {
    expect((recorder.match(/sw\('reduceNoise'/g) || []).length).toBe(1)
    expect((recorder.match(/data-audio-amount="reduceNoiseAmount"/g) || []).length).toBe(1)
    // the take's gain, noise removal and leveler run in one AudioContext (liveChain.js), whose noise stage is the existing RNNoise worklet from denoiseStream.js
    expect(recorder).toMatch(/buildLiveChains\(sources, this\.audio/)
    expect(read('apps/video-outreach/src/lib/recorder/liveChain.js')).toMatch(/attachDenoise.*amount: settings\.reduceNoiseAmount/s)
    expect(recorder).not.toMatch(/sw\('rnnoise'|rnnoiseSources|rnnoiseStops/)
  })
  it('does not carry a second live noise engine', () => {
    expect(existsSync(new URL('../../apps/video-outreach/src/lib/recorder/rnnoiseStream.js', import.meta.url))).toBe(false)
    expect(existsSync(new URL('../../apps/video-outreach/src/lib/recorder/rnnoise.worklet.js', import.meta.url))).toBe(false)
  })
  it('keeps the offline engine, its wasm and licence text where the studio asks for them (inside a reserved page-address folder)', () => {
    expect(existsSync(new URL('../../public/media/rnnoise/rnnoise.wasm', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../../public/media/rnnoise/LICENSES.txt', import.meta.url))).toBe(true)
    expect(existsSync(new URL('../../public/models', import.meta.url))).toBe(false)
  })
})

describe('studio wiring after the three merges', () => {
  it('shows the local writer, the compatibility banner and main\'s SmartSales pitch and bulk Stop together', () => {
    expect((studio.match(/localWriter\.render\(\)/g) || []).length).toBe(1)
    expect(studio).toContain('data-smartsales-import')
    expect(studio).toContain('data-outreach-stop-bulk')
    expect(studio).toContain('data-outreach-upload-retry')
    expect((studio.match(/\.\.\.compatEls/g) || []).length).toBe(3)
  })
  it('opens no second video-reply system: replies stay on the existing VideoReply block', () => {
    const cfg = read('src/lib/landingPages/puck/config.jsx')
    expect(cfg).toContain("'VideoReply'")
    expect(cfg).not.toMatch(/VideoResponse|videoResponseConfig/)
    expect(existsSync(new URL('../../supabase/functions/video-response', import.meta.url))).toBe(false)
  })
  it('mirrors the go-live and expiry window into the database through the existing page save', () => {
    expect(read('src/lib/landingPages/server/pages.js')).toContain('withScheduleColumns')
    expect(read('supabase/functions/lead-capture/index.ts')).toContain('go_live_at')
  })
  it('the two migrations this integration carries have versions nobody else uses (older duplicates on main are not touched)', () => {
    const { readdirSync } = require('node:fs')
    const versions = readdirSync(new URL('../../supabase/migrations', import.meta.url)).map((f: string) => f.split('_')[0])
    for (const v of ['20261216090000', '20261216110000']) expect(versions.filter((x: string) => x === v)).toHaveLength(1)
  })
})

