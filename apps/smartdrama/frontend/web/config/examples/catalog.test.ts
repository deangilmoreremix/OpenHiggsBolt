import { describe, expect, it } from 'vitest'
import { EXAMPLE_PROJECTS, GALLERY_CARDS } from './catalog'

describe('example catalog', () => {
  it('only embeds or hosts media, never a raw GitHub file', () => {
    for (const project of EXAMPLE_PROJECTS) {
      for (const episode of project.episodes) {
        const url = episode.media.type === 'file' ? episode.media.src : episode.poster
        expect(url).toMatch(/^https:\/\/([a-z]+\.supabase\.co|i\.ytimg\.com)\//)
      }
    }
  })

  it('keeps attribution with every template', () => {
    for (const project of EXAMPLE_PROJECTS) {
      expect(project.projectDescription.length).toBeLessThanOrEqual(500)
      for (const { template } of project.episodes) {
        if (template) expect(template.script).toMatch(/CC BY 4\.0|MIT License/)
      }
    }
  })

  it('offers 50 cards, the credited third-party ones first', () => {
    expect(GALLERY_CARDS).toHaveLength(50)
    expect(new Set(GALLERY_CARDS.map((item) => item.id)).size).toBe(50)
    GALLERY_CARDS.forEach((card, index) => {
      // The create window allows 25 characters; the server keeps 500 of description.
      expect(card.template.description.length).toBeLessThanOrEqual(500)
      if (index < 12) {
        expect(card.template.script).toMatch(/CC BY 4\.0|MIT License/)
        expect(card.template.description).toBe(card.example!.project.projectDescription)
      } else {
        expect(card.author).toBe('SmartDrama starter script · no example video')
        expect(card.example).toBeUndefined()
        expect(card.poster).toBeUndefined()
        expect(card.template.title.length).toBeLessThanOrEqual(25)
        expect(card.template.script.length).toBeLessThanOrEqual(10_000)
      }
    })
    for (const genre of ['Romance', 'Revenge', 'Luxury', 'Mystery', 'Thriller', 'Horror', 'Comedy', 'Science Fiction', 'Action', 'Animation']) {
      expect(GALLERY_CARDS.filter((card) => card.genres.includes(genre as never)).length, genre).toBeGreaterThanOrEqual(3)
    }
  })

  it('makes the whole series from one card', () => {
    const card = GALLERY_CARDS[11]
    expect(card.template.kind).toBe('series-script')
    expect(card.template.title.length).toBeLessThanOrEqual(25)
    // Exactly the ten heading lines the server's splitter would match, and each episode within its limit.
    const parts = card.template.script.split(/^\s*Episode \d+(?:[\s:：\-—~·、.。]+.*)?$/m).slice(1)
    expect(parts).toHaveLength(10)
    for (const part of parts) {
      expect(part).toContain('MIT License')
      expect(part.length).toBeLessThanOrEqual(10_000)
    }
    expect(card.prompt.match(/--- Visual prompts ---/g)).toHaveLength(10)
    expect(card.prompt).toContain('Permission is hereby granted')
  })

  it('lists the ten episodes in order', () => {
    const phone = EXAMPLE_PROJECTS.find((project) => project.id === 'phone-from-tomorrow')!
    expect(phone.episodes).toHaveLength(10)
    expect(phone.episodes[9].title).toBe('Delete My Number')
  })
})
