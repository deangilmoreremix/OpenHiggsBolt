import { describe, it, expect } from 'vitest'
import { normalizeSeededPreviewSettings, collectBlobUrls, blobUrlsNotIn } from '../preview/seedSettings'
// @ts-expect-error plain JS module
import { buildPracticeInput } from '../practice/practiceInput.js'

const build = (opts: Record<string, unknown>) => buildPracticeInput(
  { videoUrl: 'https://cdn.example/v.mp4', title: 'Demo', width: 1920, height: 1080, duration: 12 },
  { inputs: { firstName: 'Dana', company: 'Globex' }, brand: { accent: '#12ab34' } },
  opts,
).settings

describe('seeded preview settings', () => {
  it('keeps typed text that looks like a placeholder, and still restores the real blob URL', () => {
    const settings = build({ headline: 'https://seed.invalid/0', music: { url: 'blob:http://localhost/music', name: 'Song', volume: 0.4 } })
    const seeded = normalizeSeededPreviewSettings(settings)
    expect(JSON.stringify(seeded)).toContain('https://seed.invalid/0')
    expect(collectBlobUrls(seeded)).toEqual(['blob:http://localhost/music'])
  })

  it('restores the blob URLs of a seed', () => {
    const settings = build({ headline: 'Hi', music: { url: 'blob:http://localhost/music', name: 'Song', volume: 0.4 } })
    expect(collectBlobUrls(normalizeSeededPreviewSettings(settings))).toContain('blob:http://localhost/music')
  })
})

describe('blobUrlsNotIn', () => {
  const settings = { layers: [{ src: 'blob:http://localhost/used' }], label: 'plain' }

  it('returns only studio-made blob URLs the settings do not use', () => {
    expect(blobUrlsNotIn(['blob:http://localhost/used', 'blob:http://localhost/spare'], settings)).toEqual(['blob:http://localhost/spare'])
  })

  it('ignores empty entries and anything that is not a blob URL', () => {
    expect(blobUrlsNotIn([undefined, null, '', 'https://cdn.example/a.jpg'], settings)).toEqual([])
  })
})
