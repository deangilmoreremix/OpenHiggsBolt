import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { STUDIO_DEMOS, STUDIO_DEMO_CATEGORIES, STUDIO_TOUR } from '../src/data/studioDemos'

const publicDir = path.resolve(__dirname, '../public')

describe('studio demos data', () => {
  it('has unique ids and a valid category, tagline, summary and three steps each', () => {
    const ids = new Set<string>()
    for (const d of STUDIO_DEMOS) {
      expect(ids.has(d.id), `duplicate id ${d.id}`).toBe(false)
      ids.add(d.id)
      expect(STUDIO_DEMO_CATEGORIES).toContain(d.category)
      expect(d.tagline.length).toBeGreaterThan(8)
      expect(d.summary.length).toBeGreaterThan(40)
      expect(d.steps).toHaveLength(3)
      d.steps.forEach((s) => expect(s.length).toBeGreaterThan(5))
      expect(d.href.startsWith('/')).toBe(true)
    }
  })

  it('has a video and a poster on disk for every entry, with a real duration', () => {
    for (const d of STUDIO_DEMOS) {
      expect(fs.existsSync(path.join(publicDir, d.videoSrc)), `missing ${d.videoSrc}`).toBe(true)
      expect(fs.existsSync(path.join(publicDir, d.posterSrc)), `missing ${d.posterSrc}`).toBe(true)
      expect(d.seconds, `no duration for ${d.id}`).toBeGreaterThan(10)
    }
  })
  it('has the tour video and poster on disk, with chapters in order inside its length', () => {
    expect(fs.existsSync(path.join(publicDir, STUDIO_TOUR.videoSrc)), 'missing tour video').toBe(true)
    expect(fs.existsSync(path.join(publicDir, STUDIO_TOUR.posterSrc)), 'missing tour poster').toBe(true)
    expect(STUDIO_TOUR.seconds).toBeGreaterThan(60)
    // The tour is a rendered, narrated video: it covers the studios that existed when it was made, so demos added later (like SmartDownloader,
    // which is a plain screen recording) are not in it until the tour is re-rendered. It must never claim more studios than there are demos.
    expect(STUDIO_TOUR.studios).toBeLessThanOrEqual(STUDIO_DEMOS.length)
    let last = -1
    for (const c of STUDIO_TOUR.chapters) {
      expect(c.startSec).toBeGreaterThan(last)
      expect(c.startSec).toBeLessThan(STUDIO_TOUR.seconds)
      expect(STUDIO_DEMO_CATEGORIES).toContain(c.title)
      last = c.startSec
    }
    const counted = STUDIO_TOUR.chapters.reduce((n, c) => n + c.count, 0)
    expect(counted).toBe(STUDIO_TOUR.studios)
    for (const c of STUDIO_TOUR.chapters) {
      expect(c.count).toBeLessThanOrEqual(STUDIO_DEMOS.filter((d) => d.category === c.title).length)
    }
  })
})
