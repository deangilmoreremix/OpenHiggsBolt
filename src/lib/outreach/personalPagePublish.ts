/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Video Outreach, host side of the review table's Publish button (VO-10 slice C). Kept apart from personalPageHost.ts, which has no way to publish by design:
 * this file is the only place the studio can ask for a page to go live, and it does so for one page the owner names, after the studio's own confirm.
 * It goes through the same server-side gate as Video Pages (owner check, quality check): a page that cannot be published stays a draft and the reasons come back.
 */
import { PAGE_ID_RE, CONTACT_ID_RE } from '@/src/lib/landingPages/ids.js'

export interface PublishApi {
  updatePage: (pageId: string, patch: any) => Promise<any>
  revokeContactLink?: (pageId: string, contactId: string) => Promise<any>
  restoreContactLink?: (pageId: string, contactId: string) => Promise<any>
}
export interface HoldResult { done: { contactId: string; held: boolean }[]; failed: { contactId: string; message: string }[] }
export interface PublishResult { published: boolean; blocked: string[] }

export async function publishMasterPage(api: PublishApi, pageId: string): Promise<PublishResult> {
  if (!PAGE_ID_RE.test(String(pageId || ''))) throw new Error('That page cannot be published from here')
  try {
    const page = await api.updatePage(pageId, { published: true })
    return { published: !!page?.published, blocked: [] }
  } catch (e: any) {
    const issues: any[] = Array.isArray(e?.issues) ? e.issues : []
    const blocked = issues.map((i) => String(i?.message || '').slice(0, 160)).filter(Boolean).slice(0, 8)
    if (blocked.length) return { published: false, blocked }
    throw e
  }
}

/**
 * Switch personal links off (revoke: the link shows the generic page) or on again (restore), with the page's own calls, one at a time. Stops at the first failure and
 * says which links were done, so the caller can fail closed (it publishes nothing while a link that should be off may still be on).
 */
export async function holdPersonalLinks(api: PublishApi, pageId: string, input: { revoke?: string[]; restore?: string[] }): Promise<HoldResult> {
  if (!PAGE_ID_RE.test(String(pageId || '')) || !api.revokeContactLink || !api.restoreContactLink) throw new Error('Switching links off is not available here')
  const ok = (v: unknown) => (Array.isArray(v) ? v : []).filter((c) => typeof c === 'string' && CONTACT_ID_RE.test(c)).slice(0, 500) as string[]
  const out: HoldResult = { done: [], failed: [] }
  // Links to switch off go first: a failure there must stop everything before any link is switched on.
  for (const [ids, held] of [[ok(input?.revoke), true], [ok(input?.restore), false]] as [string[], boolean][]) {
    for (const contactId of ids) {
      try { await (held ? api.revokeContactLink(pageId, contactId) : api.restoreContactLink(pageId, contactId)); out.done.push({ contactId, held }) }
      catch (e: any) { out.failed.push({ contactId, message: String(e?.message || 'failed').slice(0, 160) }); return out }
    }
  }
  return out
}

/** Put the hook on the host window; returns a function that removes it. */
export function installPublishHook(win: any, api: PublishApi): () => void {
  win.__ovPublishPersonalPages = (pageId: string) => publishMasterPage(api, pageId)
  win.__ovHoldPersonalLinks = (pageId: string, input: { revoke?: string[]; restore?: string[] }) => holdPersonalLinks(api, pageId, input || {})
  return () => { delete win.__ovPublishPersonalPages; delete win.__ovHoldPersonalLinks }
}
