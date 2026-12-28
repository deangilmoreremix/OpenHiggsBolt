/* eslint-disable @typescript-eslint/no-explicit-any */
// VO-10 slice C on the real public route (app/p/[slug]/page.tsx): the social preview and the video poster of ONE contact's link. The data layer is a fake; the route code,
// the allow-list (sanitizeVariant) and the per-contact read (resolvePublicContact) are the real ones.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const state: { page: any; contacts: Record<string, any>; published: boolean } = { page: null, contacts: {}, published: true }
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
vi.mock('@/src/lib/landingPages/server/http', () => ({ signedInUser: async () => null }))
vi.mock('@/src/lib/landingPages/server/publicAccess.js', () => ({ loadPublicPage: async () => ({ page: state.published ? state.page : null, decision: { allowed: !!state.published } }) }))
vi.mock('../../../../app/p/[slug]/PublicPage', () => ({ default: () => null }))

const PAGE_ID = 'pgabcdefgh1'
const A = 'cta_ann_000001'; const B = 'cta_bob_000002'
const A_THUMB = 'https://cdn.example/thumbs/ann.jpg'; const B_THUMB = 'https://cdn.example/thumbs/bob.jpg'
const puck = () => ({ root: { props: {} }, content: [{ type: 'Hero', props: { id: 'hero', headline: 'GENERIC', subhead: '', buttons: [], formFields: [], showForm: 'no' } }] })

beforeEach(() => {
  state.published = true
  state.page = { id: PAGE_ID, title: 'Campaign video', video_url: 'https://cdn.example/v.mp4', poster_url: 'https://cdn.example/generic-poster.jpg', published: true, config: { puck: puck(), publish: { visibility: 'unlisted' } } }
  state.contacts = {
    [A]: { id: A, page_id: PAGE_ID, fields: { firstname: 'Ann', variant: { headline: 'For Acme', thumbnail: A_THUMB } } },
    [B]: { id: B, page_id: PAGE_ID, fields: { firstname: 'Bob', variant: { headline: 'For Bobs', thumbnail: B_THUMB } } },
    zz_other_00001: { id: 'zz_other_00001', page_id: 'someotherpage', fields: { variant: { headline: 'x', thumbnail: 'https://cdn.example/thumbs/other.jpg' } } },
  }
})

const meta = async (c?: string) => (await import('../../../../app/p/[slug]/page')).generateMetadata({ params: Promise.resolve({ slug: PAGE_ID }), searchParams: Promise.resolve(c ? { c } : {}) } as any) as any
const view = async (c?: string) => { const el: any = await (await import('../../../../app/p/[slug]/page')).default({ params: Promise.resolve({ slug: PAGE_ID }), searchParams: Promise.resolve(c ? { c } : {}) } as any); return el.props }

describe('the social preview of a personal link', () => {
  it('A\u2019s link previews A\u2019s thumbnail and B\u2019s previews B\u2019s; nobody gets the other\u2019s', async () => {
    const a = await meta(A); const b = await meta(B)
    expect(a.openGraph.images).toEqual([A_THUMB]); expect(b.openGraph.images).toEqual([B_THUMB])
    expect(JSON.stringify(a)).not.toContain('bob.jpg'); expect(JSON.stringify(b)).not.toContain('ann.jpg')
    expect(a.robots).toEqual({ index: false, follow: false }); expect(a.title).toBe('Campaign video')
  })
  it('the generic link, an unknown ?c=, another page\u2019s contact and a malformed id keep the page\u2019s own picture', async () => {
    for (const c of [undefined, 'nosuchcontact1', 'zz_other_00001', 'x']) {
      const m = await meta(c)
      expect(m.openGraph.images, String(c)).toEqual(['https://cdn.example/generic-poster.jpg']); expect(JSON.stringify(m)).not.toMatch(/thumbs\//)
    }
  })
  it('a revoked link or an unpublished page previews nothing personal', async () => {
    state.contacts[A].fields.linkRevoked = true
    expect(JSON.stringify(await meta(A))).not.toContain('ann.jpg')
    state.contacts[A].fields.linkRevoked = false; state.published = false
    expect(JSON.stringify(await meta(A))).not.toContain('ann.jpg')
  })
  it('a stored thumbnail that is not a safe https still is never put in the preview', async () => {
    state.contacts[A].fields.variant.thumbnail = 'javascript:alert(1)'
    expect(JSON.stringify(await meta(A))).not.toContain('javascript')
    state.contacts[A].fields.variant.thumbnail = 'https://cdn.example/a.gif'
    expect(JSON.stringify(await meta(A))).not.toContain('a.gif')
  })
})

describe('the page a personal link opens', () => {
  it('shows A\u2019s thumbnail as the video poster and in the hero\u2019s picture slot, and B\u2019s for B', async () => {
    const a = await view(A); const b = await view(B)
    expect(a.page.poster_url).toBe(A_THUMB); expect(b.page.poster_url).toBe(B_THUMB)
    expect(JSON.stringify(a.data)).toContain(A_THUMB); expect(JSON.stringify(a.data)).not.toContain(B_THUMB)
    expect(JSON.stringify(b.data)).toContain(B_THUMB); expect(JSON.stringify(b.data)).not.toContain(A_THUMB)
  })
  it('the generic page and an unknown link carry no personal thumbnail', async () => {
    for (const c of [undefined, 'nosuchcontact1']) {
      const v = await view(c)
      expect(v.page.poster_url).toBe('https://cdn.example/generic-poster.jpg'); expect(JSON.stringify(v)).not.toMatch(/thumbs\//); expect(JSON.stringify(v.data)).toContain('GENERIC')
    }
  })
})
