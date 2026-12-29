/* eslint-disable @typescript-eslint/no-explicit-any */
// VO-10 gap fix: the approved price on the real public route (app/p/[slug]/page.tsx) with the default template's hero, whose label already holds text. The data layer is a fake; the route code,
// the allow-list (sanitizeVariant) and the per-contact read (resolvePublicContact) are the real ones.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const state: { page: any; contacts: Record<string, any>; published: boolean; viewer: string | null; owner: string } = { page: null, contacts: {}, published: true, viewer: null, owner: 'user_owner' }
const db = {
  from: (table: string) => {
    const f: [string, any][] = []
    const api: any = {
      select: () => api, eq: (k: string, v: any) => { f.push([k, v]); return api },
      maybeSingle: async () => {
        if (table === 'landing_page_contacts') { const c = state.contacts[f.find(([k]) => k === 'id')?.[1]]; return { data: c && c.page_id === f.find(([k]) => k === 'page_id')?.[1] ? c : null, error: null } }
        if (table === 'landing_pages') return { data: state.published ? state.page : null, error: null }
        return { data: null, error: null }
      },
    }
    return api
  },
}
vi.mock('@/lib/supabase', () => ({ createServerClient: () => db }))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'go.example', 'x-forwarded-proto': 'https' }) }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND') }, redirect: () => { throw new Error('REDIRECT') } }))
vi.mock('@/src/lib/landingPages/server/http', () => ({ signedInUser: async () => state.viewer }))
vi.mock('@/src/lib/landingPages/server/publicAccess.js', () => ({ loadPublicPage: async () => ({ page: state.published ? state.page : null, decision: { allowed: !!state.published } }), isPageOwner: async (_db: any, _id: string, user: string | null) => !!user && user === state.owner }))
vi.mock('../../../../app/p/[slug]/PublicPage', () => ({ default: () => null }))

const PAGE_ID = 'pgabcdefgh1'
const A = 'cta_ann_000001'; const B = 'cta_bob_000002'; const C = 'cta_cat_000003'
const hero = () => ({ type: 'Hero', props: { id: 'hero', headline: 'GENERIC', subhead: '', chip: 'Hi {{firstname|there}}!', bullets: [{ text: 'Takes two minutes' }], buttons: [], formFields: [], showForm: 'no' } })
const ago = (ms: number) => new Date(Date.now() - ms).toISOString()

beforeEach(() => {
  state.published = true; state.viewer = null
  state.page = { id: PAGE_ID, title: 'Campaign video', video_url: 'https://cdn.example/v.mp4', published: true, config: { puck: { root: { props: {} }, content: [hero()] }, publish: { visibility: 'unlisted' } } }
  state.contacts = {
    [A]: { id: A, page_id: PAGE_ID, fields: { firstname: 'Ann', variant: { headline: 'For Acme', price: '$1,200.00', priceMethod: 'researched', priceReadAt: ago(3600000) } } },
    [B]: { id: B, page_id: PAGE_ID, fields: { firstname: 'Bob', variant: { headline: 'For Bobs', price: '$99', priceMethod: 'typed' } } },
    [C]: { id: C, page_id: PAGE_ID, fields: { firstname: 'Cat', variant: { headline: 'For Cats' } } },
  }
})

const view = async (c?: string, preview?: string) => { const el: any = await (await import('../../../../app/p/[slug]/page')).default({ params: Promise.resolve({ slug: PAGE_ID }), searchParams: Promise.resolve({ ...(c ? { c } : {}), ...(preview ? { preview } : {}) }) } as any); return el.props }
const heroOf = (v: any) => v.data.content.find((c: any) => c.type === 'Hero').props
const priceText = (v: any) => JSON.stringify(heroOf(v))

describe('the approved price on a personal page whose hero label already has text', () => {
  it('shows a fresh researched price and a typed price, each only on its own link, and keeps the sender\u2019s label and bullets', async () => {
    const a = await view(A); const b = await view(B)
    expect(heroOf(a).bullets).toEqual([{ text: 'Takes two minutes' }, { text: 'Price: $1,200.00' }]); expect(heroOf(a).chip).toMatch(/^Hi (Ann|\{\{firstname\|there\}\})!$/)
    expect(heroOf(b).bullets).toEqual([{ text: 'Takes two minutes' }, { text: 'Price: $99' }])
    expect(priceText(a)).not.toContain('$99'); expect(priceText(b)).not.toContain('1,200')
  })
  it('a prospect with no approved price, an expired researched price, an unknown link and the generic link show no price', async () => {
    state.contacts[A].fields.variant.priceReadAt = ago(2 * 86400000)
    for (const c of [A, C, 'nosuchcontact1', undefined]) {
      const v = await view(c as any)
      expect(priceText(v), String(c)).not.toMatch(/Price:|\$/); expect(heroOf(v).bullets).toEqual([{ text: 'Takes two minutes' }])
    }
  })
  it('an unapproved price (no source method) is dropped by the allow-list, and markup in an approved one never reaches the page as markup', async () => {
    state.contacts[B].fields.variant = { price: '$99' }
    expect(priceText(await view(B))).not.toContain('$99')
    state.contacts[B].fields.variant = { price: '<img src=x onerror=alert(1)>$5', priceMethod: 'typed' }
    const t = priceText(await view(B))
    expect(t).toContain('Price: $5'); expect(t).not.toMatch(/[<>]/)
  })
})
