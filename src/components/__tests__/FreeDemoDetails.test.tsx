import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import FreeDemoDetails from '../FreeDemoDetails'

describe('FreeDemoDetails', () => {
  const html = renderToStaticMarkup(createElement(FreeDemoDetails))

  it('explains the three steps, the limits and the questions', () => {
    expect(html).toContain('How the free demo works')
    expect(html).toContain('Step 1')
    expect(html).toContain('Step 3')
    expect(html).toContain('Good to know')
    expect(html).toContain('Questions')
  })

  it('states the real limits of the free pipeline', () => {
    expect(html).toContain('up to 12 assets')
    expect(html).toContain('10 searches in 10 minutes')
  })

  it('shows how a found brand flows into a Video Page, without claiming it builds one', () => {
    expect(html).toContain('From a found brand to a Video Page')
    expect(html).toContain('You approve what was found')
    expect(html).toContain('Branding is applied for you')
    expect(html).toContain('Personalize it for each business')
    expect(html).toContain('href="/studio/image"')
    expect(html).toContain('press Video page')
    expect(html).not.toContain('/studio/video-pages')
    expect(html).toContain('does not build a page')
    expect(html).toContain('call paid services')
  })

  it('keeps every paragraph short', () => {
    const text = html.replace(/<[^>]+>/g, '\n').split('\n').map((t) => t.trim()).filter(Boolean)
    for (const t of text) for (const s of t.split(/(?<=[.!?])\s+/)) expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(35)
  })
})
