// apps/video-outreach/src/lib/outreach/hostBridge.js
//
// The studio runs in a same-origin iframe of the host page (src/apps/video-outreach/VideoOutreachStudio.tsx). The host exposes a few small
// functions on its window for things the studio must NOT build itself (it has no landing-page builder of its own):
//   window.__ovCreatePersonalPage(input)      make (or update) one prospect's personal page through Video Pages; the page stays a DRAFT
//   window.__ovPageInteractions(pageId, days) the page's recorded visit events: { available, rows }
//   window.__ovHoldPersonalLinks(pageId, { revoke, restore })  switch personal links off / on again (the page's own revoke / restore calls), one by one, stopping at the first failure
//   window.__ovPublishPersonalPages(pageId)   publish the campaign's master page (every personal link on it opens): called ONLY from the review table's Publish button, after a person ticked and confirmed
// This file only finds them (on the iframe's own window or its parent). A missing function means "not available here"; callers say so.

export function hostHook(name, win = globalThis.window) {
  const pick = (w) => { try { return w && typeof w[name] === 'function' ? w[name].bind(w) : null; } catch { return null; } };
  let parent = null; try { parent = win?.parent && win.parent !== win ? win.parent : null; } catch { parent = null; }
  return pick(win) || pick(parent);
}

export const hostCreatePersonalPage = (win) => hostHook('__ovCreatePersonalPage', win);
export const hostPageInteractions = (win) => hostHook('__ovPageInteractions', win);
export const hostHoldPersonalLinks = (win) => hostHook('__ovHoldPersonalLinks', win);
export const hostPersonalPagesLive = (win) => hostHook('__ovPublishPersonalPages', win);

// The host's own windows (src/lib/outreach/hostModals.ts): the same Video Pages template library + Puck editor, and the same Personalization modal, the
// main app uses. Each returns a promise; a missing function means "not available here" and the caller falls back to the embedded flow.
//   window.__ovOpenVideoPages({ video, campaignId, prospectId, masterPageId, customers }) -> { id, url, published, title } | null
//   window.__ovOpenPersonalization({ media, business, title, projectId })                -> { images, videos, projectId } | null
//   window.__ovOpenMyPages()                                                              -> void
export const hostOpenVideoPages = (win) => hostHook('__ovOpenVideoPages', win);
export const hostOpenPersonalization = (win) => hostHook('__ovOpenPersonalization', win);
export const hostOpenMyPages = (win) => hostHook('__ovOpenMyPages', win);
