import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { STUDIO_DEMOS, STUDIO_DEMO_CATEGORIES } from '../src/data/studioDemos'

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
})
