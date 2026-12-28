/**
 * Video Outreach, host side of "Create personal page". The studio (an iframe, apps/video-outreach) has no landing-page builder, so it asks
 * this window through `window.__ovCreatePersonalPage`. Everything goes through the existing Video Pages client (src/lib/landingPages/api.js):
 *   createPage (only when the campaign has no master page yet)  ->  addContacts  ->  setContactVariant
 * Pages are created unpublished and nothing here ever publishes or edits a page's published state: a prospect's link is a draft until its
 * owner publishes the master page in Video Pages. The variant is the studio's approved-facts variant; the server sanitises it again.
 */
import { defaultConfig } from '@/src/lib/landingPages/templates.js'
import { PAGE_ID_RE, CONTACT_ID_RE, personalUrl } from '@/src/lib/landingPages/ids.js'

export interface PersonalPageApi {
  createPage: (input: any) => Promise<any>
  getPage: (id: string) => Promise<any>
  addContacts: (pageId: string, contacts: any[]) => Promise<any[]>
  setContactVariant: (pageId: string, contactId: string, variant: any) => Promise<any>
  removeContact: (pageId: string, contactId: string) => Promise<any>
}

export interface PersonalPageInput {
  masterPageId?: string
  template?: string
  title?: string
  videoUrl?: string
  posterUrl?: string
  duration?: number | null
  contact?: Record<string, string>
  existing?: { pageId?: string; contactId?: string } | null
  variant?: Record<string, unknown>
}

export interface PersonalPageResult { pageId: string; masterPageId: string; contactId: string; url: string; published: boolean }

const CONTACT_KEYS = ['firstname', 'lastname', 'company', 'role'] as const
const https = (v: unknown) => (typeof v === 'string' && /^https:\/\/[^\s"'<>()\\]+$/i.test(v) && v.length <= 2048 ? v : '')
const isNotFound = (e: any) => e?.status === 404 || e?.code === 'NOT_FOUND'

export async function createPersonalPage(api: PersonalPageApi, input: PersonalPageInput, origin: string): Promise<PersonalPageResult> {
  const variant = input?.variant
  if (!variant || typeof variant !== 'object' || Array.isArray(variant) || !Object.keys(variant).length) throw new Error('There is nothing approved to put on this page')

  // 1. the master page: the campaign's own (must be this owner's: getPage is owner-scoped), else a new unpublished one.
  let master: any = null
  if (input.masterPageId && PAGE_ID_RE.test(input.masterPageId)) {
    try { master = await api.getPage(input.masterPageId) } catch (e) { if (!isNotFound(e)) throw e }
  }
  if (!master) {
    const videoUrl = https(input.videoUrl)
    if (!videoUrl) throw new Error('Add or upload your campaign video first: a page needs a video with a permanent https link')
    const title = String(input.title || '').trim() || 'Personal pages'
    master = await api.createPage({
      title, videoUrl, posterUrl: https(input.posterUrl) || null, duration: Number(input.duration) || null,
      source: { kind: 'outreach', studio: 'outreach', purpose: 'personal-pages' },
      config: defaultConfig(String(input.template || 'clean'), { title }),
    })
  }
  const pageId: string = master.id

  // 2. the prospect's contact on that page (kept when it exists, so the link does not change), then the approved variant.
  const fields: Record<string, string> = {}
  for (const k of CONTACT_KEYS) { const v = input.contact?.[k]; if (typeof v === 'string' && v.trim()) fields[k] = v.trim().slice(0, 200) }
  let contactId = input.existing?.pageId === pageId && input.existing?.contactId && CONTACT_ID_RE.test(input.existing.contactId) ? input.existing.contactId : ''
  if (contactId) {
    try { await api.setContactVariant(pageId, contactId, variant) } catch (e) { if (!isNotFound(e)) throw e; contactId = '' }
  }
  if (!contactId) {
    if (!Object.keys(fields).length) throw new Error('The prospect needs a name or company for a personal link')
    const rows = await api.addContacts(pageId, [{ fields }])
    contactId = rows?.[0]?.id
    if (!contactId) throw new Error('The personal link could not be made')
    try { await api.setContactVariant(pageId, contactId, variant) } catch (e) {
      // Never leave a link that shows the generic page where a personal one was expected.
      try { await api.removeContact(pageId, contactId) } catch { /* best effort */ }
      throw e
    }
  }
  return { pageId, masterPageId: pageId, contactId, url: personalUrl(pageId, contactId, origin), published: !!master.published }
}

/** Put the hooks on the host window; returns a function that removes them. */
export function installPersonalPageHooks(win: any, api: PersonalPageApi, interactions: (id: string, o: { days: number }) => Promise<{ available: boolean; rows: unknown[] }>): () => void {
  win.__ovCreatePersonalPage = (input: PersonalPageInput) => createPersonalPage(api, input || {}, win.location?.origin || '')
  win.__ovPageInteractions = (pageId: string, days = 30) => (PAGE_ID_RE.test(String(pageId)) ? interactions(pageId, { days: Math.max(1, Math.min(400, Number(days) || 30)) }) : Promise.resolve({ available: false, rows: [] }))
  return () => { delete win.__ovCreatePersonalPage; delete win.__ovPageInteractions }
}
