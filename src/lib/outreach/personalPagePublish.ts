/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Video Outreach, host side of the review table's Publish button (VO-10 slice C). Kept apart from personalPageHost.ts, which has no way to publish by design:
 * this file is the only place the studio can ask for a page to go live, and it does so for one page the owner names, after the studio's own confirm.
 * It goes through the same server-side gate as Video Pages (owner check, quality check): a page that cannot be published stays a draft and the reasons come back.
 */
import { PAGE_ID_RE } from '@/src/lib/landingPages/ids.js'

export interface PublishApi { updatePage: (pageId: string, patch: any) => Promise<any> }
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

/** Put the hook on the host window; returns a function that removes it. */
export function installPublishHook(win: any, api: PublishApi): () => void {
  win.__ovPublishPersonalPages = (pageId: string) => publishMasterPage(api, pageId)
  return () => { delete win.__ovPublishPersonalPages }
}
