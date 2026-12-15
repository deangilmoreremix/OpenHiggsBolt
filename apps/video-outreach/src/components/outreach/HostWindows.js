// apps/video-outreach/src/components/outreach/HostWindows.js
//
// Video Outreach asks the app (the host window) to open its finished windows instead of rebuilding them:
//   Pages                    the Video Pages window: every design, search and categories, the Puck editor, save / publish, personal links
//   Personalized images      the Personalization window (templates, business profile, logos, brand, screenshots, bulk)
//   Personalized thumbnails  the Thumbnail Designer with its 30 personalized templates, play-button styles, quality check, PNG / JPEG / WebP / GIF
// The campaign travels in (video, prospects, their logos and site pictures) and the result travels back into the draft: a saved page's id
// becomes the campaign's master page (draft.personalPages.masterPageId, which the personal-link maker already uses), a designed thumbnail is
// uploaded and attached to that prospect's link. Nothing here is a second editor; with no host (the studio opened on its own) the callers keep
// the in-studio windows.
import { hostOpenVideoPages, hostOpenMyPages, hostOpenPersonalization, hostOpenThumbnailDesigner } from '../../lib/outreach/hostBridge.js';

const el = (tag, cls = '', txt) => { const n = document.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
const https = (u) => (/^https:\/\//i.test(String(u || '')) ? String(u) : '');
const nameOf = (c) => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.company || c.email || 'Prospect';

/** Pure: the prospects as Video Pages customers. */
export function contactsForPages(contacts) {
  return (contacts || []).map((c) => ({ id: c.id, firstName: c.firstName, lastName: c.lastName, company: c.company, email: c.email, jobTitle: c.jobTitle, website: c.website })).filter((c) => c.firstName || c.lastName || c.company || c.email);
}

/** Pure: the designer's start values for one prospect (the names are the designer's own: ThumbData). Missing details are simply left out. */
export function thumbDataFor({ contact, link, assets = {}, logo = '', siteShot = '', cta = '', durationSeconds = 0, brandColor = '' }) {
  const c = contact || {};
  const list = (...xs) => xs.map(https).filter(Boolean);
  return {
    firstName: c.firstName || '', lastName: c.lastName || '', businessName: c.company || '', website: c.website || '',
    landingUrl: https(link) || '', logoUrl: https(logo || assets.logoUrl), screenshotUrl: https(siteShot),
    productUrls: list(assets.productUrl), serviceUrls: list(assets.serviceUrl),
    cta: cta || '', durationSeconds: durationSeconds > 0 ? durationSeconds : undefined, brandColor: /^#[0-9a-f]{3,8}$/i.test(brandColor) ? brandColor : '',
  };
}

/** Pure: put a designed thumbnail on that prospect's link (and remember the design so it can be reopened). Returns the updated draft fields. */
export function attachThumbnail(draft, contactId, { url, project, type, width, height, stillUrl }) {
  const saved = { url, type, width, height, at: Date.now(), ...(stillUrl ? { stillUrl } : {}) };
  const hostThumbs = { ...(draft.email?.hostThumbs || {}), [contactId]: { ...saved, project } };
  const links = (draft.campaign?.links || []).map((l) => (l.contactId === contactId ? { ...l, thumbnailUrl: url, stillUrl: type === 'image/gif' ? (stillUrl || l.stillUrl) : url, thumbVariant: 'host-designer', thumbLook: 'designer' } : l));
  return { hostThumbs, links, attached: links.some((l) => l.contactId === contactId && l.thumbnailUrl === url) };
}

/** Pure: carry the designer's saved thumbnails onto freshly built campaign links (generate rebuilds the links, so they would be lost otherwise). */
export function applyHostThumbs(links, hostThumbs) {
  const saved = hostThumbs || {};
  return (links || []).map((l) => {
    const t = saved[l.contactId];
    if (!t || !t.url) return l;
    return { ...l, thumbnailUrl: t.url, stillUrl: t.type === 'image/gif' ? t.stillUrl || l.stillUrl || '' : t.url, thumbVariant: 'host-designer', thumbLook: 'designer' };
  });
}

export function createHostWindows({ win = globalThis.window, getDraft, persist, render, say, assetsFor, siteShotFor, logoFor, brandColorFor, upload, legacyThumbnails }) {
  const posterOf = () => (getDraft().campaign?.links || []).map((l) => l.thumbnailUrl).find((u) => https(u) && !/\.gif(\?|$)/i.test(u)) || '';
  const videoOf = () => { const d = getDraft(); return { url: d.video?.url || '', name: d.name || 'My outreach video', duration: d.video?.duration, studio: 'outreach', thumbnail_url: posterOf() || undefined }; };
  const fail = (what, err) => say(`${what}: ${err?.message || 'it could not be opened.'}`);

  return {
    available: { pages: () => !!hostOpenVideoPages(win), images: () => !!hostOpenPersonalization(win), thumbnails: () => !!hostOpenThumbnailDesigner(win) },

    /** Pages -> the app's Video Pages window. Returns false when there is no host (the caller opens its own chooser). */
    async openPages() {
      const open = hostOpenVideoPages(win);
      if (!open) return false;
      const d = getDraft();
      try {
        const picked = await open({ video: videoOf(), contacts: contactsForPages(d.contacts), preselect: 'all' });
        if (picked?.id) {
          const cur = getDraft();
          cur.videoPage = { id: picked.id, url: picked.url, published: !!picked.published, savedAt: Date.now() };
          // The campaign's master page is the saved Video Page: personal links and visit events use this id.
          cur.personalPages = { ...(cur.personalPages || {}), masterPageId: picked.id };
          persist();
          say(`Video Page saved${picked.published ? ' and published' : ' as a draft'}: ${picked.url}. Your campaign keeps working on it.${picked.contactError ? ` ${picked.contactError}` : ''}`);
        }
      } catch (err) { fail('Video Pages', err); return true; }
      render();
      return true;
    },
    openMyPages() { const f = hostOpenMyPages(win); if (f) f(); return !!f; },

    /** Personalized images -> the app's Personalization window. */
    async openImages() {
      const open = hostOpenPersonalization(win);
      if (!open) return false;
      const d = getDraft();
      try {
        const done = await open({
          media: { mediaType: 'video', url: d.video?.url || '', poster: posterOf(), duration: d.video?.duration, aspectRatio: d.video?.width > d.video?.height ? '16:9' : d.video?.width && d.video?.height ? '9:16' : undefined },
          title: d.name || 'Video Outreach', projectId: d.campaign?.id || d.id || 'outreach', prompt: d.greeting || '',
        });
        if (done?.outputs) {
          const cur = getDraft();
          const n = (done.outputs.images || []).length; const v = (done.outputs.videos || []).length;
          cur.personalizedImages = [{ at: Date.now(), projectId: done.projectId || '', images: done.outputs.images || [], videos: done.outputs.videos || [] }, ...(cur.personalizedImages || [])].slice(0, 20);
          persist();
          say(`Personalization finished: ${n} picture${n === 1 ? '' : 's'}${v ? ` and ${v} video${v === 1 ? '' : 's'}` : ''} saved with your Personalization projects.`);
        }
      } catch (err) { fail('Personalized images', err); }
      render();
      return true;
    },

    /** Personalized thumbnails -> a prospect list; each prospect opens the app's Thumbnail Designer (30 templates). */
    openThumbnails() {
      const open = hostOpenThumbnailDesigner(win);
      if (!open) return false;
      const doc = win.document;
      const draft = getDraft();
      const people = draft.contacts?.length ? draft.contacts : [{ id: 'sample', firstName: 'Mike', lastName: 'Ross', company: 'Acme', website: '' }];
      const overlay = el('div', 'fixed inset-0 z-[900] flex items-center justify-center bg-black/70 p-4');
      overlay.setAttribute('data-host-thumb-chooser', ''); overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', 'Personalized thumbnails');
      const box = el('div', 'flex max-h-[85vh] w-full max-w-xl flex-col gap-3 overflow-y-auto rounded-2xl border border-white/10 bg-[#0b0c10] p-5 text-white');
      const head = el('div', 'flex items-start justify-between gap-3');
      const close = el('button', 'h-8 w-8 rounded-full text-xl leading-none text-white/60 hover:bg-white/10 hover:text-white', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close');
      head.append(el('div', 'text-base font-extrabold', 'Personalized thumbnails'), close);
      box.append(head, el('p', 'text-xs text-white/60', 'Pick a prospect to design their thumbnail with the 30 personalized templates, play-button styles, quality check and PNG, JPEG or GIF export. Their name, company, logo and website picture are filled in. The finished picture is attached to their link.'));
      const list = el('div', 'flex flex-col gap-2');
      const stop = () => { overlay.remove(); doc.removeEventListener('keydown', onKey, true); };
      const onKey = (e) => { if (e.key === 'Escape' && doc.querySelector('[data-testid="outreach-thumbnail-designer"]') == null) { e.stopPropagation(); stop(); } };
      doc.addEventListener('keydown', onKey, true);
      close.addEventListener('click', stop);
      const paint = () => {
        list.replaceChildren();
        const d = getDraft();
        for (const c of people) {
          const made = d.email?.hostThumbs?.[c.id];
          const link = (d.campaign?.links || []).find((l) => l.contactId === c.id);
          const row = el('div', 'flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5');
          row.setAttribute('data-host-thumb-row', String(c.id));
          const pic = el('div', 'grid h-10 w-16 shrink-0 place-items-center overflow-hidden rounded-md bg-black/40 text-[10px] text-white/40');
          if (made?.url) { const im = el('img'); im.src = made.url; im.alt = ''; im.className = 'h-full w-full object-cover'; pic.appendChild(im); } else pic.textContent = 'none';
          const who = el('div', 'min-w-0 flex-1'); who.append(el('div', 'truncate text-sm font-bold', nameOf(c)), el('div', 'truncate text-[11px] text-white/50', made ? 'Designed. Open it again to change it.' : (c.company || '')));
          const go = el('button', 'rounded-full border border-white/15 px-3 py-1.5 text-xs font-bold hover:bg-white/10', made ? 'Edit design' : 'Design');
          go.type = 'button'; go.setAttribute('data-host-thumb-design', String(c.id));
          go.addEventListener('click', async () => {
            go.disabled = true;
            try {
              const dd = getDraft();
              const personalization = thumbDataFor({
                contact: c, link: link && (link.pageLink || link.link), assets: assetsFor(c) || {}, logo: logoFor(c), siteShot: siteShotFor(c),
                cta: dd.cta?.enabled ? dd.cta.label : '', durationSeconds: dd.video?.duration || 0, brandColor: brandColorFor ? brandColorFor(c) : '',
              });
              const design = await open({ personalization, videoUrl: dd.video?.url, aspectRatio: '16:9', initialProject: made?.project });
              if (design?.file || design?.dataUrl) {
                const file = design.file || await (await fetch(design.dataUrl)).blob().then((b) => new File([b], `thumbnail-${c.id}.${design.type === 'image/jpeg' ? 'jpg' : design.type === 'image/gif' ? 'gif' : 'png'}`, { type: design.type }));
                // A GIF made with "Create GIF" for exactly this design becomes the link's thumbnail (its first frame is the still for email apps that do not animate); else the exported picture does.
                const gif = design.gif?.gif && design.gif?.still ? design.gif : null;
                const stamp = `${Date.now().toString(36)}-${(globalThis.crypto?.randomUUID?.() || String(Math.random()).slice(2)).replace(/-/g, '').slice(0, 16)}`;
                const url = gif ? await upload(new File([gif.gif], `thumb-${stamp}.gif`, { type: 'image/gif' })) : await upload(file);
                const stillUrl = gif ? await upload(new File([gif.still], `thumb-${stamp}-still.jpg`, { type: 'image/jpeg' })) : '';
                const cur = getDraft();
                const out = attachThumbnail(cur, c.id, { url, stillUrl, project: design.project, type: gif ? 'image/gif' : design.type, width: design.width, height: design.height });
                cur.email = { ...cur.email, hostThumbs: out.hostThumbs };
                if (cur.campaign?.links) cur.campaign = { ...cur.campaign, links: out.links };
                persist();
                say(out.attached ? `Thumbnail for ${nameOf(c)} saved and attached to their link.` : `Thumbnail for ${nameOf(c)} saved. It is attached when the campaign is generated.`);
              }
            } catch (err) { say(`Thumbnail for ${nameOf(c)}: ${err?.message || 'it could not be saved.'}`); }
            go.disabled = false; paint(); render();
          });
          row.append(pic, who, go);
          list.appendChild(row);
        }
      };
      paint();
      box.appendChild(list);
      if (legacyThumbnails) {
        const q = el('button', 'self-start text-xs font-bold text-primary underline', 'Make thumbnails for everyone with the quick designer'); q.type = 'button'; q.setAttribute('data-host-thumb-quick', '');
        q.addEventListener('click', () => { stop(); legacyThumbnails(); });
        box.appendChild(q);
      }
      overlay.appendChild(box);
      doc.body.appendChild(overlay);
      return true;
    },
  };
}
