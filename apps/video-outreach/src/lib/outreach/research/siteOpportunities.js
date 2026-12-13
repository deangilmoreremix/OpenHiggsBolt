// apps/video-outreach/src/lib/outreach/research/siteOpportunities.js
//
// Phase 14, part 2: video opportunity suggestions that rest on what observeSite saw. Every suggestion lists the observations behind it with their
// source addresses and the limits of that evidence. It is a suggestion to raise with the prospect, not a diagnosis, and nothing here estimates
// traffic, sales, revenue or conversions or promises a result.
//
//   siteOpportunities(profile) -> [{ id, title, status:'supported'|'unknown', text, sources:[{label,url}], missing:[], limitations:[] }]
//
// `status: 'unknown'` means the scan cannot support or rule it out (shown as "not checked"). The same shape as every generated item
// ({text, sources, missing}) so the approval workflow can review it.
import { observeSite } from './siteObservations.js';
import { uniqueSources } from './itemShape.js';

export const WEBSITE_OPPORTUNITIES = Object.freeze({
  'video-intro': 'Video introduction',
  'product-demo': 'Product demo video',
  'service-explainer': 'Service explainer video',
  'personalized-website-video': 'Personalized website video',
  'video-lead-capture': 'Video next to the lead form or booking link',
  'branded-landing-page': 'Branded landing page',
  'personalized-proposal': 'Personalized proposal',
});

const PARTIAL = 'The scan only covers the pages that were read; other pages were not checked.';
const NOT_A_FORECAST = 'This is an idea from what is published, not a forecast. No result is promised.';

export function siteOpportunities(profile) {
  const { observations } = observeSite(profile);
  if (!profile || !observations.length) return [];
  const by = Object.fromEntries(observations.map((o) => [o.id, o]));
  const known = profile.coverage?.known === true;
  const out = [];
  const add = (id, status, text, obs, { missing = [], limitations = [] } = {}) => out.push({
    id, kind: id, title: WEBSITE_OPPORTUNITIES[id], status, text,
    sources: uniqueSources(obs.filter(Boolean).flatMap((o) => o.sources)).slice(0, 5), missing, limitations: [...limitations, NOT_A_FORECAST],
    basedOn: obs.filter(Boolean).map((o) => o.id),
  });
  const hasVideo = !!by.video;

  // Video introduction: no video found on the pages read.
  if (!hasVideo && by['video-none']) add('video-intro', 'supported', 'No video was found on the pages read, so a short introduction video from the business or about it is an idea to raise.', [by['video-none']], { limitations: [PARTIAL] });
  else if (!hasVideo && !known) add('video-intro', 'unknown', 'Whether the site has an introduction video was not checked.', [by.headline].filter(Boolean).length ? [by.headline] : [by.products || by.services || by.contact], { limitations: ['How much of the site was scanned is unknown.'] });

  // Product demo / service explainer: offerings are listed and no video was seen.
  if (by.products && !hasVideo) add('product-demo', known ? 'supported' : 'unknown', known ? `${by.products.text} No video was found on the pages read, so a short demo of a product is an idea.` : `${by.products.text} Whether they have product videos was not checked.`, [by.products, by['video-none']], { limitations: [PARTIAL] });
  if (by.services && !hasVideo) add('service-explainer', known ? 'supported' : 'unknown', known ? `${by.services.text} No video was found on the pages read, so a short explainer of a service is an idea.` : `${by.services.text} Whether they have service videos was not checked.`, [by.services, by['video-none']], { limitations: [PARTIAL] });

  // Personalized website video: the site states a headline or tagline a message can refer to.
  if (by.headline || by.slogan) add('personalized-website-video', 'supported', 'The site states its own headline, so a video that refers to it by name and speaks to what they already say is an idea.', [by.headline, by.slogan], { limitations: ['Refer to their words as theirs; do not restate them as your claim.'] });

  // Video lead capture: they already collect leads or bookings.
  if (by.form || by.booking) add('video-lead-capture', 'supported', `${[by.form && 'The site has a contact form', by.booking && by.booking.text.replace(/\.$/, '')].filter(Boolean).join('. ')}. A short video beside that form or booking link is an idea.`, [by.form, by.booking], { limitations: ['Whether people use the form or booking link is not known.'] });

  // Branded landing page: brand pictures exist, or a published sign the page could be refreshed.
  if (by.imagery || by.mobile || by.outdated) add('branded-landing-page', 'supported', `${[by.imagery && by.imagery.text.replace(/\.$/, ''), by.mobile && by.mobile.text.replace(/\.$/, ''), by.outdated && by.outdated.text.replace(/\.$/, '')].filter(Boolean).join('. ')}. A branded landing page using their own pictures is an idea.`, [by.imagery, by.mobile, by.outdated], { limitations: ['A technical hint is an observation about one page, not a verdict on the site.'] });

  // Personalized proposal: there is something specific (a product or service) and a way to reach them.
  if ((by.products || by.services) && (by.contact || by.form || by.booking)) add('personalized-proposal', 'supported', 'They publish what they offer and how to reach them, so a proposal written around those specifics is an idea.', [by.products, by.services, by.contact, by.form, by.booking], { missing: ['your price and scope'], limitations: ['Your price and scope are yours to add; none is suggested here.'] });
  return out;
}
