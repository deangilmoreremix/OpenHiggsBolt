import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
// @ts-expect-error plain JS module
import { renderSmartSocialHtml, smartsocialHead, SMARTSOCIAL_SCREENS, SMARTSOCIAL_FEATURES, SMARTSOCIAL_NAME, SMARTSOCIAL_OPEN_URL } from '../src/smartsocial/renderSmartSocial.js'
// @ts-expect-error plain JS module
import sitemap from '../app/sitemap.js'

describe('SmartSocial public page', () => {
  const html: string = renderSmartSocialHtml()
  it('is branded SmartSocial and only mentions Postmill in the licence attribution', () => {
    expect(html).toContain(SMARTSOCIAL_NAME)
    expect(/postmill/i.test(html.replace(/<footer[\s\S]*<\/footer>/, ''))).toBe(false)
    expect(html).toMatch(/AGPL-3\.0/)
    expect(html).toContain('github.com/postmill-ai/postmill-app')
  })
  it('promises no automatic posting and states approval and own-key rules', () => {
    expect(html).toMatch(/nothing is posted automatically/i)
    expect(html).toMatch(/explicitly approve/i)
    expect(html).toMatch(/your own key/i)
  })
  it('every screenshot exists in public/social-preview and the open button goes to /social', () => {
    for (const s of SMARTSOCIAL_SCREENS) expect(fs.existsSync(path.join(process.cwd(), 'public', 'social-preview', `${s.id}.webp`))).toBe(true)
    expect(SMARTSOCIAL_OPEN_URL).toBe('/social')
    expect(html).toContain('href="/social"')
    expect(SMARTSOCIAL_FEATURES.length).toBeGreaterThanOrEqual(6)
  })
  it('has no testimonials, prices or customer-count claims', () => {
    expect(html).not.toMatch(/\$\s?\d|per month|testimonial|trusted by|\d+\s*\+?\s*(customers|users|channels)/i)
  })
  it('is in the sitemap and has a canonical URL', () => {
    expect(smartsocialHead('https://go.smartvid.app/').canonical).toBe('https://go.smartvid.app/smartsocial/')
    expect(sitemap().some((e: { url: string }) => /\/smartsocial\/$/.test(e.url))).toBe(true)
  })
})
