import { describe, expect, it } from 'vitest'
import {
  LATEST_CREATION_EMPTY_HINT,
  PERSONALIZE_CHROME_STUDIOS,
  latestCreationToPersonalizeOptions,
  latestPersonalizableItem,
} from '../latestCreation'
import { assertStudioPersonalizeOptions, buildStudioPersonalizeSource } from '../studioEntry'

const img = { id: 'a', url: 'https://x.test/a.png', type: 'image', timestamp: '2026-12-01T00:00:00Z', prompt: 'a dog' }
const vid = { id: 'b', url: 'https://x.test/b.mp4', type: 'video', timestamp: '2026-12-02T00:00:00Z', thumbnail_url: 'https://x.test/b.jpg', parameters: { aspect_ratio: '9:16', duration: 5 } }
const audio = { id: 'c', url: 'https://x.test/c.mp3', type: 'audio', timestamp: '2026-12-03T00:00:00Z' }

describe('latestPersonalizableItem', () => {
  it('picks the newest image or video, skipping audio and non-https', () => {
    expect(latestPersonalizableItem([img, audio, vid, { ...img, id: 'd', url: 'blob:x', timestamp: '2026-12-09T00:00:00Z' }])?.id).toBe('b')
  })
  it('returns null for nothing usable', () => {
    expect(latestPersonalizableItem([audio])).toBeNull()
    expect(latestPersonalizableItem(undefined)).toBeNull()
  })
  it('keeps input order on equal or missing timestamps', () => {
    expect(latestPersonalizableItem([{ ...img, id: 'first', timestamp: undefined }, { ...img, id: 'second', timestamp: undefined }])?.id).toBe('first')
  })
})

describe('latestCreationToPersonalizeOptions', () => {
  it('maps a video with poster, aspect ratio and duration', () => {
    const o = latestCreationToPersonalizeOptions([img, vid], 'audio')
    expect(o).toMatchObject({ originStudio: 'audio', studioProjectId: 'latest-creation:b', media: { mediaType: 'video', url: vid.url, poster: vid.thumbnail_url, aspectRatio: '9:16', duration: 5 } })
    expect(() => assertStudioPersonalizeOptions(o)).not.toThrow()
    expect(buildStudioPersonalizeSource(o).id).toMatch(/^audio:latest-creation:b#/)
  })
  it('maps an image whose poster is itself', () => {
    expect(latestCreationToPersonalizeOptions([img], 'apps').media).toMatchObject({ mediaType: 'image', poster: img.url })
  })
  it('has no media when the library is empty, so the button stays disabled', () => {
    const o = latestCreationToPersonalizeOptions([audio], 'agents')
    expect(o.media.url).toBeNull()
    expect(LATEST_CREATION_EMPTY_HINT).toMatch(/image or video studio/)
  })
  it('covers every studio without a prompt bar', () => {
    expect(Object.keys(PERSONALIZE_CHROME_STUDIOS).sort()).toEqual(
      ['agents', 'agentsdr', 'apps', 'audio', 'brand-studio', 'go-ai-viral', 'library', 'smartchat', 'smartdownloader', 'smartreports', 'smartsales', 'smartwarmupai', 'video-outreach', 'workflows'])
  })
})
