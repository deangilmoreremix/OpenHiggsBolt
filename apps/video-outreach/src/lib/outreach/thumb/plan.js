// src/lib/outreach/thumb/plan.js
//
// Turns "these prospects, these pictures, these settings" into render jobs (render.js): one or several variations per prospect, the brand font
// picked for each, the words filled in and the pictures chosen. Pure and synchronous, so it is unit tested; rendering and uploading are elsewhere.
import { thumbnailText } from '../thumbnail.js';
import { pickBrandFont } from './fonts.js';
import { buildVariants } from './variants.js';
import { usableLayout } from './layouts.js';

const https = (u) => (/^https:\/\/\S+$/i.test(String(u || '')) ? String(u) : '');

/**
 * @param {object} p
 *   contact                 the prospect
 *   settings                thumbSettings() (colours, play button, duration)
 *   assets                  { siteUrl, productUrl, serviceUrl, logoUrl }  (any may be '')
 *   profileFonts            the business profile's brand fonts for this prospect (strings)
 *   prospectFont            a font the user chose for this prospect ('' = none)
 *   text                    the campaign's thumbnail line (template); fallbacks = the studio's fill-in fallbacks
 *   count                   variations per prospect (default 1)
 *   preferredLayouts        layouts to prefer; the classic ones are the default
 *   seconds                 video length (for the time badge)
 *   imageFit / imageFocal   how the product/service picture is cropped
 * @returns {{ id:string, variantId:string, contactId:string, label:string, job:object, font:object }[]}
 */
export function planProspect({ contact, settings, assets = {}, profileFonts = [], prospectFont = '', text = '', fallbacks = {}, count = 1, preferredLayouts = [], seconds = 0, imageFit = 'cover', imageFocal, campaignFont = '' } = {}) {
  const have = { site: !!https(assets.siteUrl), product: !!https(assets.productUrl), service: !!https(assets.serviceUrl) };
  const font = pickBrandFont({ profileFonts, prospectFont, campaignFont: campaignFont || settings?.fontFamily || '' });
  const variants = buildVariants({ have, baseText: text, count, preferred: preferredLayouts });
  return variants.map((v) => {
    const layout = usableLayout(v.layout, have);
    const role = v.imageRole || (layout === 'image-bubble' ? (have.product ? 'product' : 'service') : '');
    return {
      id: `${contact?.id ?? 'x'}:${v.id}`, variantId: v.id, contactId: contact?.id ?? '', label: v.label, font,
      job: {
        id: `${contact?.id ?? 'x'}:${v.id}`, layout, imageRole: role, fontId: font.id,
        text: thumbnailText(v.textTemplate, contact || {}, fallbacks),
        textColor: settings?.textColor, bannerColor: settings?.bannerColor, play: settings?.play, duration: settings?.duration, seconds,
        siteUrl: ['bubble-site', 'pip-site'].includes(layout) ? https(assets.siteUrl) : '',
        imageUrl: role === 'service' ? https(assets.serviceUrl) : role === 'product' ? https(assets.productUrl) : '',
        logoUrl: settings?.logo === false ? '' : https(assets.logoUrl),
        imageFit, imageFocal,
      },
    };
  });
}

/** Jobs that would draw the same picture are made once: the key covers everything that changes the pixels. */
export const jobKey = (j) => JSON.stringify([j.layout, j.fontId, j.text, j.textColor, j.bannerColor, j.siteUrl, j.imageUrl, j.logoUrl, j.imageFit, j.imageFocal, j.imageRole, j.seconds, j.play, j.duration]);

/** Collapse a plan to its distinct jobs. Returns { jobs, indexOf } where indexOf[planIndex] is the job index. */
export function dedupeJobs(plan) {
  const seen = new Map(); const jobs = []; const indexOf = [];
  plan.forEach((p) => {
    const k = jobKey(p.job);
    if (!seen.has(k)) { seen.set(k, jobs.length); jobs.push({ ...p.job, id: p.id }); }
    indexOf.push(seen.get(k));
  });
  return { jobs, indexOf };
}
