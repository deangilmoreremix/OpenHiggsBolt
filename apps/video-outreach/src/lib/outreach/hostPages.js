// src/lib/outreach/hostPages.js
//
// "Pages" in Video Outreach, through the host's completed Video Pages window (see src/lib/outreach/studioHost.ts in the host).
// Pure mapping + one call, so it is tested without a browser: what the campaign hands over, and what is remembered from the result.
//   openHostVideoPages({ host, draft, logoFor }) -> { ok:true, status, page } | { ok:false, reason }   (never throws; the reason is shown to the user)
// Nothing is published or sent here: a saved page is a draft until its owner publishes it in Video Pages.

const fullName = (c) => [c.firstName, c.lastName].filter(Boolean).join(' ');

/** The campaign as the host's request: its video and the prospects already in it. Only what exists is passed. */
export function buildHostPagesRequest(draft, { logoFor = () => '', selectedId = '' } = {}) {
  const video = draft?.campaign?.url || draft?.video?.url || '';
  return {
    campaignId: String(draft?.campaign?.id || ''),
    prospectId: String(selectedId || ''),
    video: /^https:\/\//i.test(video)
      ? { url: video, title: draft?.name || 'My outreach video', posterUrl: draft?.video?.poster || draft?.campaign?.posterUrl || '', duration: draft?.video?.duration ?? null }
      : null,
    prospects: (draft?.contacts || []).slice(0, 200).map((c) => ({
      id: String(c.id), name: fullName(c), businessName: c.company || '', website: c.website || '', email: c.email || '', logoUrl: (() => { try { return logoFor(c) || ''; } catch { return ''; } })(),
    })).filter((p) => p.name || p.businessName),
  };
}

/** Remembers the saved page as the campaign's master page: the next "personal page" for any prospect is made under it. Returns the draft. */
export function rememberHostPage(draft, page) {
  if (!page?.id) return draft;
  draft.personalPages = { ...(draft.personalPages || {}), masterPageId: page.id };
  draft.hostPage = { id: page.id, url: page.url || '', published: !!page.published };
  return draft;
}

export async function openHostVideoPages({ host, draft, logoFor, selectedId = '' }) {
  if (typeof host !== 'function') return { ok: false, reason: 'Video Pages is not available here.' };
  let res;
  try { res = await host(buildHostPagesRequest(draft, { logoFor, selectedId })); }
  catch (e) { return { ok: false, reason: e?.message || 'Video Pages could not be opened.' }; }
  if (!res || (res.status !== 'saved' && res.status !== 'cancelled')) return { ok: false, reason: 'Video Pages answered with something unexpected.' };
  if (res.status === 'saved') rememberHostPage(draft, res.page);
  return { ok: true, status: res.status, page: res.page || null };
}
