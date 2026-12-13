import { describe, expect, it, vi } from 'vitest'
import { mapBrandFont, pickBrandFont, canvasFont, FONT_CATALOG, fontById } from '../../apps/video-outreach/src/lib/outreach/thumb/fonts.js'
import { loadBrandFont } from '../../apps/video-outreach/src/lib/outreach/thumb/fontLoader.js'
import { planProspect, dedupeJobs } from '../../apps/video-outreach/src/lib/outreach/thumb/plan.js'
import { thumbnailRef, attachThumbnailRef, shareImageFor, targetPageFor, sharePreviewFor, previewMetaTags, linkProblems } from '../../apps/video-outreach/src/lib/outreach/thumb/link.js'
import { thumbSettings } from '../../apps/video-outreach/src/lib/outreach/thumbnail.js'

describe('brand font mapping', () => {
  it('uses the same open font when it is bundled', () => {
    expect(mapBrandFont('Montserrat')).toMatchObject({ id: 'montserrat', match: 'exact', family: 'Montserrat Variable' })
    expect(mapBrandFont('"Inter Variable", sans-serif')).toMatchObject({ id: 'inter', match: 'exact' })
    expect(mapBrandFont('playfair display').id).toBe('playfair-display')
  })
  it('maps proprietary fonts to a similar open font and says so', () => {
    const g = mapBrandFont('Gotham')
    expect(g).toMatchObject({ id: 'montserrat', match: 'similar' }); expect(g.note).toMatch(/similar open font/)
    expect(mapBrandFont('Helvetica Neue').id).toBe('inter')
    expect(mapBrandFont('Georgia').id).toBe('lora')
    expect(mapBrandFont('Didot').id).toBe('playfair-display')
    expect(mapBrandFont('Impact').id).toBe('anton')
  })
  it('guesses a look from the name, else falls back to Inter', () => {
    expect(mapBrandFont('Acme Handwriting').id).toBe('caveat')
    expect(mapBrandFont('Zorg Rounded').id).toBe('nunito')
    expect(mapBrandFont('Zorg Sans Ultra Condensed').id).toBe('archivo-black')
    expect(mapBrandFont('Qwertyfont')).toMatchObject({ id: 'inter', match: 'default' })
    expect(mapBrandFont('')).toMatchObject({ id: 'inter', match: 'default' })
  })
  it('every mapping target exists in the catalogue', () => {
    for (const n of ['Roboto', 'Open Sans', 'Avenir', 'Futura', 'Courier New', 'Comic Sans MS', 'Bebas', 'Times New Roman', 'Abril Fatface']) {
      expect(FONT_CATALOG.some((f) => f.id === mapBrandFont(n).id)).toBe(true)
    }
  })
  it('prefers an exact bundled match from the prospect profile', () => {
    expect(pickBrandFont({ profileFonts: ['Gotham', { value: 'Lexend' }] }).id).toBe('lexend')
    expect(pickBrandFont({ prospectFont: 'Fraunces', profileFonts: ['Gotham'] }).id).toBe('fraunces')
    expect(pickBrandFont({}).id).toBe('inter')
  })
  it('builds a canvas font that clamps the weight to what the font has', () => {
    expect(canvasFont(fontById('inter'), 40, 800)).toMatch(/^800 40px "Inter Variable"/)
    expect(canvasFont(fontById('anton'), 40, 800)).toMatch(/^400 40px "Anton"/)
    expect(canvasFont('lora', 30, 800)).toBeDefined()
  })
})

describe('font loading', () => {
  it('registers the font face once with the font set', async () => {
    const added: any[] = []
    const fontSet = { add: (f: any) => added.push(f) }
    const load = vi.fn(async () => {})
    class FakeFace { family: string; constructor(family: string, public src: string, public opts: any) { this.family = family } load = load }
    const ok = await loadBrandFont('lora', { fontSet, FontFaceCtor: FakeFace as any, url: '/x/lora.woff2' })
    expect(ok).toBe(true); expect(added).toHaveLength(1); expect(added[0].family).toBe('Lora Variable'); expect(added[0].opts.weight).toBe('400 700')
    await loadBrandFont('lora', { fontSet, FontFaceCtor: FakeFace as any, url: '/x/lora.woff2' })
    expect(added).toHaveLength(1)
  })
  it('returns false (and can retry) when the file will not load, or there is no font API', async () => {
    class Bad { constructor() {} load = async () => { throw new Error('x') } }
    expect(await loadBrandFont('outfit', { fontSet: { add() {} }, FontFaceCtor: Bad as any, url: '/y' })).toBe(false)
    expect(await loadBrandFont('outfit', { fontSet: null as any, FontFaceCtor: Bad as any })).toBe(false)
    expect(await loadBrandFont('not-a-font', { fontSet: { add() {} }, FontFaceCtor: Bad as any, url: '/y' })).toBe(false)
  })
})

describe('planning thumbnails', () => {
  const settings = thumbSettings({})
  const contact = { id: 'c1', firstName: 'Mike', lastName: 'Ross', company: 'Acme' }
  const assets = { siteUrl: 'https://s.example/a.jpg', productUrl: 'https://p.example/p.jpg', serviceUrl: '', logoUrl: 'https://l.example/l.png' }
  it('plans several variations with the right pictures and font', () => {
    const plan = planProspect({ contact, settings, assets, profileFonts: ['Gotham'], text: 'Hi {{firstname}}, this is for you', count: 3 })
    expect(plan.map((p) => p.job.layout)).toEqual(['split-product', 'pip-site', 'bubble-site'])
    expect(plan[0].job.imageUrl).toBe(assets.productUrl); expect(plan[0].job.siteUrl).toBe('')
    expect(plan[1].job.siteUrl).toBe(assets.siteUrl); expect(plan[1].job.imageUrl).toBe('')
    expect(plan[0].job.text).toBe('Hi Mike, this is for you')
    expect(plan[0].job.fontId).toBe('montserrat'); expect(plan[0].font.match).toBe('similar')
    expect(plan.every((p) => p.job.logoUrl === assets.logoUrl)).toBe(true)
  })
  it('never passes a non-https picture to a job and honours "no logo"', () => {
    const plan = planProspect({ contact, settings: { ...settings, logo: false }, assets: { siteUrl: 'http://insecure.example/a.jpg', productUrl: 'javascript:alert(1)', logoUrl: 'https://l/x.png' }, count: 2 })
    expect(plan.every((p) => p.job.layout === 'presenter' && !p.job.siteUrl && !p.job.imageUrl && !p.job.logoUrl)).toBe(true)
  })
  it('shares one rendered picture between prospects who would get the same one', () => {
    const a = planProspect({ contact: { ...contact, id: 'a' }, settings, assets: {}, text: 'Same line' })
    const b = planProspect({ contact: { ...contact, id: 'b' }, settings, assets: {}, text: 'Same line' })
    const { jobs, indexOf } = dedupeJobs([...a, ...b])
    expect(jobs).toHaveLength(1); expect(indexOf).toEqual([0, 0])
  })
})

describe('thumbnail to page link', () => {
  const link = { contactId: 'c1', pageLink: 'https://app.example/p/abc', link: 'https://app.example/watch/1?x=1' }
  it('keeps the thumbnail and where it points', () => {
    const ref = thumbnailRef({ thumbnailUrl: 'https://cdn.example/t.gif', stillUrl: 'https://cdn.example/t.jpg', pageUrl: link.pageLink, variantId: 'v2', layout: 'pip-site', quality: { score: 80, issues: [{ level: 'warn' }] }, now: 5 })
    expect(ref).toMatchObject({ variantId: 'v2', layout: 'pip-site', madeAt: 5, quality: { score: 80, problems: 0, suggestions: 1 } })
    const l = attachThumbnailRef(link, ref)
    expect(l.thumbnailUrl).toBe('https://cdn.example/t.gif'); expect(l.stillUrl).toBe('https://cdn.example/t.jpg'); expect(l.thumbRef.pageUrl).toBe(link.pageLink)
  })
  it('uses a still, never a GIF, for the share preview, and falls back to the personal link for the page', () => {
    const l = attachThumbnailRef({ link: link.link }, thumbnailRef({ thumbnailUrl: 'https://cdn.example/t.gif', stillUrl: 'https://cdn.example/t.jpg' }))
    expect(shareImageFor(l)).toBe('https://cdn.example/t.jpg'); expect(targetPageFor(l)).toBe(link.link)
    expect(shareImageFor({ thumbnailUrl: 'https://cdn.example/only.gif' })).toBe('')
  })
  it('drops addresses that are not plain https', () => {
    const ref = thumbnailRef({ thumbnailUrl: 'http://x/t.jpg', pageUrl: 'javascript:alert(1)' })
    expect(ref.thumbnailUrl).toBe(''); expect(ref.pageUrl).toBe('')
  })
  it('writes escaped preview tags', () => {
    const p = sharePreviewFor(attachThumbnailRef(link, thumbnailRef({ thumbnailUrl: 'https://cdn.example/t.jpg' })), { title: 'A "quoted" <b>title</b>' })
    const tags = previewMetaTags(p)
    expect(tags).toContain('property="og:image" content="https://cdn.example/t.jpg"'); expect(tags).toContain('&quot;quoted&quot; &lt;b&gt;')
    expect(previewMetaTags({ image: '' })).toBe('')
  })
  it('lists plain problems', () => {
    expect(linkProblems({})).toEqual(['No thumbnail yet.', 'The thumbnail has no page to open.'])
    expect(linkProblems(attachThumbnailRef(link, thumbnailRef({ thumbnailUrl: 'https://c/t.jpg', quality: { score: 40, issues: [{ level: 'error' }] } })))[0]).toMatch(/1 problem to fix/)
  })
})
