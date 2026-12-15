// apps/video-outreach/src/lib/outreach/hostBridge.js
//
// The studio runs in a same-origin iframe of the host page (src/apps/video-outreach/VideoOutreachStudio.tsx). The host exposes a few small
// functions on its window for things the studio must NOT build itself (it has no landing-page builder of its own):
//   window.__ovCreatePersonalPage(input)      make (or update) one prospect's personal page through Video Pages; the page stays a DRAFT
//   window.__ovPageInteractions(pageId, days) the page's recorded visit events: { available, rows }
// This file only finds them (on the iframe's own window or its parent). A missing function means "not available here"; callers say so.

export function hostHook(name, win = globalThis.window) {
  const pick = (w) => { try { return w && typeof w[name] === 'function' ? w[name].bind(w) : null; } catch { return null; } };
  let parent = null; try { parent = win?.parent && win.parent !== win ? win.parent : null; } catch { parent = null; }
  return pick(win) || pick(parent);
}

export const hostCreatePersonalPage = (win) => hostHook('__ovCreatePersonalPage', win);
export const hostPageInteractions = (win) => hostHook('__ovPageInteractions', win);

// The app's finished windows (src/apps/video-outreach/VideoOutreachHostModals.tsx, hooks in src/lib/outreach/hostModalHooks.ts). Each returns
// a Promise that settles when the window closes: with the result, or null when it was closed without one. A missing function means the
// studio is not inside the app (or the app is older): callers keep their own in-studio window as the fallback and say so.
//   window.__ovOpenVideoPages({ video, contacts, preselect })  -> { id, url, published, page, contacts } | null
//   window.__ovOpenMyPages()                                    reopen / edit / publish a saved page
//   window.__ovOpenPersonalization({ media, title, projectId }) -> completion | null
//   window.__ovOpenThumbnailDesigner({ personalization, videoUrl, aspectRatio, headline, initialProject }) -> { dataUrl, type, width, height, project, file } | null
export const hostOpenVideoPages = (win) => hostHook('__ovOpenVideoPages', win);
export const hostOpenMyPages = (win) => hostHook('__ovOpenMyPages', win);
export const hostOpenPersonalization = (win) => hostHook('__ovOpenPersonalization', win);
export const hostOpenThumbnailDesigner = (win) => hostHook('__ovOpenThumbnailDesigner', win);
