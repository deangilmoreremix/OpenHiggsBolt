import { describe, expect, it } from 'vitest'
import { siteMultiCam, previewStyles, candidatePages, captureProblem, normalizeLayout, SITE_LAYOUT_IDS } from '../../apps/video-outreach/src/lib/outreach/siteLayouts.js'
import { normalizeMultiCam, multiCamBox } from '../../apps/video-outreach/src/lib/editor/multiCam.js'
import * as X from '../../apps/video-outreach/src/lib/outreach/experience.js'

describe('presenter-over-website layouts', () => {
  it('every layout is a valid editor multi-cam (so the player draws it)', () => {
    for (const id of SITE_LAYOUT_IDS) {
      const mc = siteMultiCam(id, { mode: 'fixed', corner: 'top-right' }, { mainTrackId: 'a', secondTrackId: 'b' })
      const n = normalizeMultiCam(mc)
      expect(n.mode).toBe(mc.mode)
      const presenter = multiCamBox(n, 'second')!
      expect(presenter.width).toBeGreaterThan(0); expect(presenter.left + presenter.width).toBeLessThanOrEqual(100.01)
      expect(presenter.top + presenter.height).toBeLessThanOrEqual(100.01)
    }
  })
  it('the default is the existing round bubble at 26% (unchanged behaviour)', () => {
    expect(siteMultiCam('bubble', { mode: 'fixed', corner: 'bottom-left' }).pip).toEqual({ corner: 'bottom-left', size: 26, shape: 'circle' })
    expect(siteMultiCam('bubble', { mode: 'spotlight' }).pip).toEqual({ corner: 'bottom-center', size: 40, shape: 'circle' })
    expect(normalizeLayout('weird')).toBe('bubble')
  })
  it('split puts the website on the left and the presenter on the right', () => {
    const n = normalizeMultiCam(siteMultiCam('split', {}, { mainTrackId: 'a', secondTrackId: 'b' }))
    expect(multiCamBox(n, 'main')!.width).toBeCloseTo(62, 5); expect(multiCamBox(n, 'second')!.left).toBeCloseTo(62, 5)
  })
  it('previews match the layouts', () => {
    expect(previewStyles('split').site).toEqual({ right: '38%' })
    expect(previewStyles('window', { corner: 'top-left' }).presenter).toMatchObject({ top: '5.4%', left: '3%', borderRadius: '10px' })
    expect(previewStyles('bubble', { mode: 'spotlight' }).presenter).toMatchObject({ width: '40%', left: '30%' })
  })
  it('finds product and service pages on the prospect’s own site only', () => {
    const profile = {
      products: [{ value: { name: 'Widget' }, sourceUrl: 'https://www.acme.com/products/widget' }, { value: { name: 'Other' }, sourceUrl: 'https://evil.example/products/x' }],
      services: [{ value: { name: 'Repairs' }, sourceUrl: 'https://acme.com/services/repairs' }, { value: { name: 'Home' }, sourceUrl: 'https://acme.com/' }, { value: { name: 'Insecure' }, sourceUrl: 'http://acme.com/a' }],
    }
    const pages = candidatePages('acme.com', profile)
    expect(pages.map((p) => p.kind)).toEqual(['home', 'product', 'service'])
    expect(pages[1].label).toBe('Product: Widget')
    expect(candidatePages('', profile)).toHaveLength(1)
  })
  it('explains capture failures in plain words without suggesting a workaround', () => {
    expect(captureProblem({ code: 'CONTENT_RESTRICTED', status: 422 })).toMatch(/log in|blocks/)
    expect(captureProblem('PAGE_NOT_ON_SITE')).toMatch(/not on this prospect/)
    expect(captureProblem({ status: 502 })).toMatch(/fallback background/)
    expect(captureProblem(undefined)).toMatch(/could not be captured/)
  })
})

describe('personalized experiences', () => {
  const mike = { id: 'c1', firstName: 'Mike', company: 'Acme', email: 'm@acme.com' }
  const ann = { id: 'c2', firstName: 'Ann', company: 'Beta', email: 'a@beta.com' }
  it('one source video, individual overrides and defaults', () => {
    let p: any = { on: true, sourceVideoUrl: 'https://cdn.example/source.mp4' }
    p = X.setDefault(p, 'cta', 'Book with {{firstname}}')
    p = X.setField(p, 'c1', 'headline', 'Ideas for the Acme team')
    p = X.setField(p, 'c1', 'productImage', 'https://cdn.example/widget.jpg')
    p = X.assignVideo(p, 'c2', 'https://cdn.example/ann.mp4')
    const a = X.resolveExperience(p, mike, {}, {}); const b = X.resolveExperience(p, ann, { productImage: 'https://r.example/found.jpg' }, {})
    expect(a.videoUrl).toBe('https://cdn.example/source.mp4'); expect(a.ownVideo).toBe(false)
    expect(b.videoUrl).toBe('https://cdn.example/ann.mp4'); expect(b.ownVideo).toBe(true)
    expect(a.fields.headline).toEqual({ value: 'Ideas for the Acme team', source: 'prospect' })
    expect(b.fields.headline).toEqual({ value: 'A few ideas for Beta', source: 'default' })
    expect(a.fields.cta).toEqual({ value: 'Book with Mike', source: 'default' })
    expect(a.fields.productImage.source).toBe('prospect'); expect(b.fields.productImage).toEqual({ value: 'https://r.example/found.jpg', source: 'research' })
    expect(a.fields.serviceImage.source).toBe('missing')
    expect(a.fields.prospectName.value).toBe('Mike'); expect(a.fields.businessName.value).toBe('Acme')
  })
  it('keeps only safe values', () => {
    let p: any = X.setField({}, 'c1', 'logo', 'http://insecure/x.png')
    expect(p.experiences.c1.fields.logo).toBeUndefined()
    p = X.setField(p, 'c1', 'headline', '<script>alert(1)</script>Hello')
    expect(p.experiences.c1.fields.headline).toBe('alert(1) Hello')
    expect(X.setField(p, 'c1', 'nonsense', 'x')).toEqual(p)
    expect(X.normalizePersonalized(null)).toEqual(X.defaultPersonalized())
  })
  it('text values travel in the prospect link only when switched on and enabled', () => {
    let p: any = X.setField({ on: false }, 'c1', 'cta', 'Call me')
    expect(X.experienceVariables(p, mike)).toEqual({})
    p = { ...p, on: true }
    expect(X.experienceVariables(p, mike)).toMatchObject({ expcta: 'Call me', expheadline: 'A few ideas for Acme', expopening: 'Hi Mike, this one is for you' })
    expect(X.experienceVariables(X.setEnabled(p, 'c1', false), mike)).toEqual({})
    expect(Object.keys(X.experienceVariables(p, mike)).every((k) => X.EXPERIENCE_TOKENS.includes(k))).toBe(true)
  })
  it('plans timed overlays inside the video and in order', () => {
    expect(X.overlayPlan(2).overlays).toEqual([])
    for (const secs of [6, 20, 90]) {
      const { overlays } = X.overlayPlan(secs)
      expect(overlays.length).toBeGreaterThanOrEqual(3)
      for (const o of overlays) { expect(o.start).toBeGreaterThanOrEqual(0); expect(o.end).toBeLessThanOrEqual(secs); expect(o.end - o.start).toBeGreaterThanOrEqual(0.5); expect(/\{\{exp\w+\}\}/.test(o.text)).toBe(true) }
      expect(overlays[0].id).toBe('exp-opening')
    }
  })
  it('previews one prospect with the words filled in', () => {
    const t = X.previewTimeline({ on: true, sourceVideoUrl: 'https://c/v.mp4' }, mike, {}, 20)
    expect(t[0]).toMatchObject({ id: 'exp-opening', text: 'Hi Mike, this one is for you' })
    expect(t.find((x) => x.id === 'exp-name')).toMatchObject({ text: 'Mike', title: 'Acme' })
  })
  it('reports readiness per prospect in plain words', () => {
    const p = X.setEnabled(X.assignVideo({ on: true }, 'c2', 'https://c/ann.mp4'), 'c1', true)
    const r = X.readiness(p, [mike, ann], (c: any) => (c.id === 'c1' ? { logo: 'https://c/l.png' } : {}))
    expect(r[0].ready).toBe(false); expect(r[0].notes[0]).toMatch(/record or choose the source video/)
    expect(r[1].ready).toBe(true); expect(r[1].notes.join(' ')).toMatch(/own video/); expect(r[1].notes.join(' ')).toMatch(/left out/)
    expect(r[0].missing).toContain('Product picture')
  })
  it('never starts paid generation', () => { expect(X.STARTS_PAID_GENERATION).toBe(false) })
})
