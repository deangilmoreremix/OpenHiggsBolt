// src/lib/outreach/thumb/studioBridge.js
//
// Glue between the studio's data (prospects, research profiles, website screenshots, uploads) and the picture-layout thumbnails.
// The studio passes small callbacks in, so this file has no knowledge of OutreachStudio's internals and can be tested on its own.
import { picturesFor } from '../research/pictures.js';
import { planProspect, dedupeJobs, jobKey } from './plan.js';
import { renderBulk } from './bulk.js';
import { composedSettings } from './settings.js';
import { thumbnailRef, attachThumbnailRef } from './link.js';
import { mapBrandFont, fontById } from './fonts.js';

const https = (u) => (/^https:\/\/\S+$/i.test(String(u || '')) ? String(u) : '');

/**
 * Everything the planner needs about one prospect.
 * @param {object} i  { contact, siteShot, logo, profile, rec }  profile = the research profile (or null), rec = the research record (or null)
 * Product / service pictures come from what the scan found on their site (labelled product or service), or the picture you chose for this prospect.
 */
export function assetsForProspect({ contact, siteShot = '', logo = '', profile = null, rec = null } = {}) {
  const chosen = https(rec?.overrides?.thumbImage);
  const best = (kind) => https(picturesFor(profile, rec, kind)[0]?.url);
  const chosenIsService = chosen && picturesFor(profile, { rejectedAssets: [] }, 'service').some((a) => a.url === chosen);
  const productUrl = (chosen && !chosenIsService ? chosen : '') || best('product');
  const serviceUrl = (chosen && chosenIsService ? chosen : '') || best('service');
  const profileFonts = (profile?.brand?.fonts || []).map((f) => (typeof f === 'string' ? f : f?.value)).filter(Boolean);
  return { contactId: contact?.id, siteUrl: https(siteShot), productUrl, serviceUrl, logoUrl: https(logo), profileFonts, prospectFont: String(rec?.overrides?.font || '') };
}

/** The plan for a list of prospects (one entry per prospect and variation), with the font each one will use. */
export function planCampaign({ contacts, assetsOf, settings, text, fallbacks, seconds }) {
  const c = composedSettings(settings.composed);
  const oneFont = c.fontMode === 'one' ? fontById(c.fontId).name : '';
  return contacts.flatMap((contact) => {
    const a = assetsOf(contact);
    return planProspect({
      contact, settings, assets: a, profileFonts: oneFont ? [] : a.profileFonts, prospectFont: oneFont || a.prospectFont, text, fallbacks,
      count: c.variations, preferredLayouts: c.layouts, seconds, imageFit: c.fit, imageFocal: c.focal,
    });
  });
}

/** A one-line note for a prospect's font ("Gotham is not available, Montserrat is used"), or '' when the brand font is used as it is. */
export const fontNote = (name) => { const m = mapBrandFont(name); return m.match === 'exact' ? '' : m.note; };

const fileOf = (blob, name) => new File([blob], name, { type: blob.type || 'image/jpeg' });

/**
 * Make every prospect's thumbnail variations, upload them and put them on the links.
 * @param {object} i
 *   links, contactOf(link), assetsOf(contact), settings (thumbSettings), text, fallbacks, videoUrl, duration
 *   upload(file) -> url   (the studio's uploadWithRetry)
 *   T                     the thumbnail.js module (grabFrames, renderThumbnailSet, THUMB_W/H, frameTimes)
 *   signal, onProgress(0..1), onStatus(text)
 * @returns {{ links:object[], distinct:number, problems:{ contactId:string, name:string, issues:object[] }[], notice:string }}
 */
export async function makeComposedThumbnails({ links, contactOf, assetsOf, settings, text, fallbacks, videoUrl, duration, upload, T, signal, onProgress = () => {}, onStatus = () => {}, renderer = renderBulk, hold = async () => {} }) {
  const contacts = links.map(contactOf);
  const plan = planCampaign({ contacts, assetsOf, settings, text, fallbacks, seconds: duration });
  const { jobs, indexOf } = dedupeJobs(plan);
  const [frame] = await T.grabFrames(videoUrl, [Math.min(settings.start, Math.max(0, (duration || Infinity) - 0.05))], { width: T.THUMB_W, height: T.THUMB_H, signal });
  onStatus(`Drawing ${jobs.length} picture${jobs.length === 1 ? '' : 's'}…`);
  await hold(); // Pause holds here, before the pictures are drawn
  const rendered = await renderer(jobs, { frame, signal, onProgress: (d, n) => onProgress(0.1 + 0.5 * (d / n)) });
  // Upload each distinct picture once.
  const urls = [];
  for (let i = 0; i < rendered.length; i += 1) {
    if (signal?.aborted) throw Object.assign(new Error('stopped'), { name: 'AbortError' });
    await hold(); // ...and between pictures, so a pause never waits for the whole list
    onStatus(`Uploading picture ${i + 1} of ${rendered.length}…`);
    onProgress(0.6 + 0.3 * (i / Math.max(1, rendered.length)));
    urls.push(rendered[i].blob ? await upload(fileOf(rendered[i].blob, `thumb-${Date.now().toString(36)}-${i}.jpg`)) : '');
  }
  // Which prospect got which variations.
  const byContact = new Map();
  plan.forEach((p, k) => {
    const r = rendered[indexOf[k]];
    const entry = { variantId: p.variantId, layout: p.job.layout, label: p.label, url: urls[indexOf[k]] || '', quality: r?.quality || null, error: r?.error || '', font: p.font, jobIndex: indexOf[k] };
    byContact.set(String(p.contactId), [...(byContact.get(String(p.contactId)) || []), entry]);
  });
  // An animated GIF reuses the existing GIF thumbnail (3 seconds of the video, play button): the chosen layout's picture goes behind the bubble.
  const gifs = new Map();
  const out = []; const problems = [];
  for (let i = 0; i < links.length; i += 1) {
    const l = links[i]; const c = contacts[i];
    const variants = byContact.get(String(c?.id)) || [];
    const prev = l.thumbRef?.variantId;
    const usable = variants.filter((v) => v.url);
    const chosen = usable.find((v) => v.variantId === prev) || usable.find((v) => v.quality?.ok) || usable[0];
    if (!chosen) { out.push({ ...l, thumbVariants: variants.map(({ font, jobIndex, ...v }) => v) }); problems.push({ contactId: String(c?.id), name: l.name || '', issues: [{ id: 'failed', level: 'error', message: variants[0]?.error || 'The thumbnail could not be made.' }] }); continue; }
    let mainUrl = chosen.url; const stillUrl = chosen.url;
    if (settings.type === 'gif') {
      const job = jobs[chosen.jobIndex];
      const key = jobKey(job);
      if (!gifs.has(key)) {
        onStatus(`Making GIF ${gifs.size + 1}…`);
        const gifFrames = await T.grabFrames(videoUrl, T.frameTimes(settings, duration || Infinity), { signal });
        const set = await T.renderThumbnailSet({ frames: gifFrames, siteUrl: job.siteUrl || job.imageUrl, logoUrl: job.logoUrl, text: job.text, settings: { ...settings, type: 'gif' }, seconds: duration, signal });
        gifs.set(key, await upload(fileOf(set.main, `thumb-${Date.now().toString(36)}-${gifs.size}.gif`)));
      }
      mainUrl = gifs.get(key);
    }
    const ref = thumbnailRef({ thumbnailUrl: mainUrl, stillUrl, pageUrl: l.pageLink || l.link, variantId: chosen.variantId, layout: chosen.layout, quality: chosen.quality });
    const next = attachThumbnailRef(l, ref);
    next.thumbVariants = variants.map(({ font, jobIndex, ...v }) => v);
    out.push(next);
    if (chosen.quality?.issues?.length) problems.push({ contactId: String(c?.id), name: l.name || '', issues: chosen.quality.issues });
  }
  const bad = problems.filter((p) => p.issues.some((x) => x.level === 'error')).length;
  const notice = `Thumbnails ready: ${jobs.length} picture${jobs.length === 1 ? '' : 's'} for ${links.length} prospect${links.length === 1 ? '' : 's'}${plan.length > links.length ? `, ${plan.length / links.length} variations each` : ''}.${bad ? ` ${bad} need${bad === 1 ? 's' : ''} a look (see the checks in the thumbnail designer).` : ''}`;
  return { links: out, distinct: jobs.length, problems, notice };
}

/** Pick another of a prospect's variations as the one their email uses (a still picture: a GIF is made again with "Make thumbnails"). Unknown variant: the same link. */
export function chooseVariant(link, variantId) {
  const v = (link.thumbVariants || []).find((x) => x.variantId === variantId && x.url);
  if (!v) return link;
  return attachThumbnailRef({ ...link, thumbnailUrl: v.url, stillUrl: v.url }, thumbnailRef({ thumbnailUrl: v.url, stillUrl: v.url, pageUrl: link.thumbRef?.pageUrl || link.pageLink || link.link, variantId: v.variantId, layout: v.layout, quality: v.quality }));
}
