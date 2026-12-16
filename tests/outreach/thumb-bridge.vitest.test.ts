import { describe, expect, it } from 'vitest'
import { assetsForProspect, planCampaign, makeComposedThumbnails, chooseVariant, fontNote } from '../../apps/video-outreach/src/lib/outreach/thumb/studioBridge.js'
import { composedSettings } from '../../apps/video-outreach/src/lib/outreach/thumb/settings.js'
import { thumbSettings } from '../../apps/video-outreach/src/lib/outreach/thumbnail.js'

const profile = {
  brand: { fonts: [{ value: 'Gotham' }] },
  assets: [
    { url: 'https://acme.com/p.jpg', category: 'product', relevanceScore: 0.9, qualityScore: 0.9 },
    { url: 'https://acme.com/s.jpg', category: 'service', relevanceScore: 0.8, qualityScore: 0.8 },
  ],
}
const mike = { id: 'c1', firstName: 'Mike', company: 'Acme' }
const ann = { id: 'c2', firstName: 'Ann', company: 'Beta' }

describe('settings', () => {
  it('normalises the composed settings and leaves them off by default', () => {
    expect(thumbSettings({}).composed).toEqual({ on: false, variations: 1, layouts: [], fit: 'cover', focal: { x: 0.5, y: 0.5 }, fontMode: 'prospect', fontId: 'inter' })
    expect(composedSettings({ on: 1, variations: 99, layouts: ['pip-site', 'nope'], fit: 'contain', focal: { x: 5, y: -1 }, fontMode: 'one', fontId: 'lora' }))
      .toEqual({ on: true, variations: 4, layouts: ['pip-site'], fit: 'contain', focal: { x: 1, y: 0 }, fontMode: 'one', fontId: 'lora' })
    expect(composedSettings({ fontId: 'comic-sans' }).fontId).toBe('inter')
  })
})

describe('assets for a prospect', () => {
  it('takes product and service pictures and fonts from the research profile (https only)', () => {
    const a = assetsForProspect({ contact: mike, siteShot: 'https://s/shot.jpg', logo: 'http://insecure/l.png', profile, rec: null })
    expect(a).toMatchObject({ siteUrl: 'https://s/shot.jpg', productUrl: 'https://acme.com/p.jpg', serviceUrl: 'https://acme.com/s.jpg', logoUrl: '', profileFonts: ['Gotham'] })
  })
  it('the picture chosen for the thumbnail wins, and a rejected picture is not offered', () => {
    const a = assetsForProspect({ contact: mike, profile, rec: { overrides: { thumbImage: 'https://own.example/mine.jpg', font: 'Lora' }, rejectedAssets: ['https://acme.com/p.jpg'] } })
    expect(a.productUrl).toBe('https://own.example/mine.jpg'); expect(a.prospectFont).toBe('Lora')
    expect(assetsForProspect({ contact: mike, profile, rec: { rejectedAssets: ['https://acme.com/p.jpg'] } }).productUrl).toBe('')
  })
  it('explains a font that had to be swapped', () => {
    expect(fontNote('Gotham')).toMatch(/similar open font/); expect(fontNote('Inter')).toBe('')
  })
})

describe('planning and making a campaign', () => {
  const settings = thumbSettings({ type: 'static', composed: { on: true, variations: 2 } })
  const assetsOf = (c: any) => assetsForProspect({ contact: c, siteShot: c.id === 'c1' ? 'https://s/shot.jpg' : '', profile: c.id === 'c1' ? profile : null })
  it('plans variations per prospect and respects one font for everyone', () => {
    const plan = planCampaign({ contacts: [mike, ann], assetsOf, settings, text: 'Hi {{firstname}}', fallbacks: {}, seconds: 20 })
    expect(plan.map((p) => p.id)).toEqual(['c1:v1', 'c1:v2', 'c2:v1', 'c2:v2'])
    expect(plan[0].job.fontId).toBe('montserrat'); expect(plan[2].job.fontId).toBe('inter')
    expect(plan[2].job.layout).toBe('presenter')
    const one = planCampaign({ contacts: [mike], assetsOf, settings: thumbSettings({ composed: { on: true, fontMode: 'one', fontId: 'lora' } }), text: 'x', fallbacks: {}, seconds: 0 })
    expect(one[0].job.fontId).toBe('lora')
  })
  const T = { THUMB_W: 960, THUMB_H: 540, grabFrames: async () => [{ width: 960, height: 540 }], frameTimes: () => [0], renderThumbnailSet: async () => ({ main: new Blob(['g'], { type: 'image/gif' }), still: null }) }
  const renderer = async (jobs: any[]) => jobs.map((j) => ({ id: j.id, blob: new Blob(['x'], { type: 'image/jpeg' }), quality: { ok: j.id !== 'c2:v2', score: 90, issues: j.id === 'c2:v2' ? [{ id: 'missing-product', level: 'error', message: 'x' }] : [] }, layout: j.layout }))
  it('renders, uploads once per distinct picture, attaches the thumbnail and page link, and reports problems', async () => {
    const uploaded: string[] = []
    const links = [{ contactId: 'c1', name: 'Mike', pageLink: 'https://app.example/p/1' }, { contactId: 'c2', name: 'Ann', link: 'https://app.example/w/2' }]
    const res = await makeComposedThumbnails({
      links, contactOf: (l: any) => (l.contactId === 'c1' ? mike : ann), assetsOf, settings, text: 'Hi {{firstname}}', fallbacks: {}, videoUrl: 'v.mp4', duration: 20,
      upload: async (f: File) => { uploaded.push(f.name); return `https://cdn.example/${uploaded.length}.jpg` }, T, renderer,
    })
    expect(uploaded).toHaveLength(res.distinct)
    const [a, b] = res.links as any[]
    expect(a.thumbnailUrl).toMatch(/^https:\/\/cdn\.example\//); expect(a.thumbRef.pageUrl).toBe('https://app.example/p/1'); expect(a.thumbVariants).toHaveLength(2)
    expect(b.thumbRef.pageUrl).toBe('https://app.example/w/2')
    expect(b.thumbRef.variantId).toBe('v1') // the variant without problems is chosen
    expect(res.problems.map((p) => p.contactId)).toEqual([]) // the chosen ones are clean
    expect(res.notice).toMatch(/2 variations each/)
  })
  it('uses the existing GIF thumbnail for GIF campaigns and keeps the picture as the still', async () => {
    const names: string[] = []
    const res = await makeComposedThumbnails({
      links: [{ contactId: 'c1', name: 'Mike', pageLink: 'https://app.example/p/1' }], contactOf: () => mike, assetsOf, settings: thumbSettings({ type: 'gif', composed: { on: true } }), text: 'Hi', fallbacks: {}, videoUrl: 'v.mp4', duration: 20,
      upload: async (f: File) => { names.push(f.name); return `https://cdn.example/${f.name}` }, T, renderer,
    })
    const l: any = res.links[0]
    expect(l.thumbnailUrl).toMatch(/\.gif$/); expect(l.stillUrl).toMatch(/\.jpg$/)
  })
  it('a prospect whose picture failed gets the problem listed, and the others still finish', async () => {
    const bad = async (jobs: any[]) => jobs.map((j) => ({ id: j.id, error: 'boom' }))
    const res = await makeComposedThumbnails({ links: [{ contactId: 'c1', name: 'Mike' }], contactOf: () => mike, assetsOf, settings, text: 'x', fallbacks: {}, videoUrl: 'v.mp4', duration: 20, upload: async () => 'https://x/y.jpg', T, renderer: bad })
    expect(res.problems[0].issues[0].message).toBe('boom'); expect((res.links[0] as any).thumbnailUrl).toBeUndefined()
  })
  it('switching variation updates the link and its page reference', () => {
    const link: any = { contactId: 'c1', pageLink: 'https://app.example/p/1', thumbnailUrl: 'https://c/1.jpg', thumbVariants: [{ variantId: 'v1', url: 'https://c/1.jpg', layout: 'presenter' }, { variantId: 'v2', url: 'https://c/2.jpg', layout: 'pip-site', quality: { score: 70, issues: [] } }] }
    const next: any = chooseVariant(link, 'v2')
    expect(next.thumbnailUrl).toBe('https://c/2.jpg'); expect(next.thumbRef).toMatchObject({ variantId: 'v2', layout: 'pip-site', pageUrl: 'https://app.example/p/1' })
    expect(chooseVariant(link, 'v9')).toBe(link)
  })
})
