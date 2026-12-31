import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
// @ts-expect-error plain JS module
import { renderSmartSocialHtml, smartsocialHead, SMARTSOCIAL_SCREENS, SMARTSOCIAL_FEATURES, SMARTSOCIAL_NAME, SMARTSOCIAL_OPEN_URL, SMARTSOCIAL_LOGO, SMARTSOCIAL_ICONS, SMARTSOCIAL_DEMO_URL, SMARTSOCIAL_HOST } from '../src/smartsocial/renderSmartSocial.js'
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
  it('uses the supplied icon and logo files (they exist; the logo is a transparent PNG)', () => {
    const pub = (u: string) => path.join(process.cwd(), 'public', u)
    for (const i of [...SMARTSOCIAL_ICONS.icon, ...SMARTSOCIAL_ICONS.apple]) expect(fs.existsSync(pub(i.url))).toBe(true)
    expect(SMARTSOCIAL_LOGO).toBe('/smartsocial/logo.png')
    const buf = fs.readFileSync(pub(SMARTSOCIAL_LOGO))
    expect(buf.subarray(1, 4).toString()).toBe('PNG')
    expect(buf[25]).toBe(6) // RGBA
    expect(html).toContain('src="/smartsocial/logo.png"')
    expect(fs.existsSync(pub('/smartsocial/logo-light.png'))).toBe(true)
  })
  it('links to the public demo page, and the sitemap lists it', () => {
    expect(SMARTSOCIAL_DEMO_URL).toBe('/smartsocial-demo/')
    expect(html).toContain(`href="${SMARTSOCIAL_DEMO_URL}">Try the demo`)
    expect(sitemap().some((e: { url: string }) => e.url.endsWith('/smartsocial-demo/'))).toBe(true)
  })
  it('has no testimonials, prices or customer-count claims', () => {
    expect(html).not.toMatch(/\$\s?\d|per month|testimonial|trusted by|\d+\s*\+?\s*(customers|users|channels)/i)
  })
  it('is in the sitemap and has a canonical URL', () => {
    expect(smartsocialHead('https://go.smartvid.app/').canonical).toBe('https://go.smartvid.app/smartsocial/')
    expect(sitemap().some((e: { url: string }) => /\/smartsocial\/$/.test(e.url))).toBe(true)
  })
  it("carries this app's own branding: SmartVideo GO AI, a way back, links to this app's own Terms, Privacy and Support", () => {
    expect(SMARTSOCIAL_HOST.name).toBe('SmartVideo GO AI')
    expect(html).toContain('Back to SmartVideo GO AI')
    expect(html).toContain('part of SmartVideo GO AI')
    expect(smartsocialHead('https://go.smartvid.app').title).toMatch(/\| SmartVideo GO AI$/)
    // The links are this app's own pages (app/terms, app/privacy, app/support); nothing may point at another app's.
    expect(html).toContain('class="ss-legal"')
    expect(html).toContain('<a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/support">Support</a>')
    expect(html).not.toMatch(/https?:\/\/(www\.)?smartvid\.app\/(terms|privacy)|mailto:/)
  })
  it('the SmartSocial tab is in the studio menu and opens in place (no navigation to /social)', () => {
    const shell = fs.readFileSync(path.resolve(process.cwd(), 'components/StandaloneShell.js'), 'utf8')
    expect(shell).toContain("{ id: 'smartsocial', label: 'SmartSocial' }")
    expect(shell).not.toContain("router.push('/social')")
    expect(shell).toContain("<SocialStudio />")
  })
})
