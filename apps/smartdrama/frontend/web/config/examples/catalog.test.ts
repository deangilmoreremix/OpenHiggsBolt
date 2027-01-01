import { describe, expect, it } from 'vitest'
import { EXAMPLE_PROJECTS, EXAMPLE_TEMPLATES } from './catalog'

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

  it('offers each script once as a credited gallery card', () => {
    expect(EXAMPLE_TEMPLATES).toHaveLength(11)
    expect(new Set(EXAMPLE_TEMPLATES.map((item) => item.id)).size).toBe(11)
    for (const { template, project } of EXAMPLE_TEMPLATES) {
      expect(template.script).toMatch(/CC BY 4\.0|MIT License/)
      expect(template.description).toBe(project.projectDescription)
    }
  })

  it('lists the ten episodes in order', () => {
    const phone = EXAMPLE_PROJECTS.find((project) => project.id === 'phone-from-tomorrow')!
    expect(phone.episodes).toHaveLength(10)
    expect(phone.episodes[9].title).toBe('Delete My Number')
  })
})
