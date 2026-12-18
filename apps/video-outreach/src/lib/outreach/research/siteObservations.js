// apps/video-outreach/src/lib/outreach/research/siteObservations.js
//
// Phase 14, part 1: what a prospect's own public pages OBSERVABLY show, from the profile the research layer already returns (no new crawler,
// no new request). Each observation is a plain statement of something seen, with the page it was seen on.
//
// Rules (each has a test):
//   - Only what is in the profile. Nothing is invented; no traffic, sales, revenue, ranking or conversion figure appears anywhere.
//   - "Not found" means "not found on the pages read". When the scan's coverage is unknown the answer is UNKNOWN (listed in `notChecked`), never "absent".
//   - Every observation has at least one source address.
//   - The text is untrusted page text already cleaned by the profile adapters; it is capped here again.
import { cleanText } from './profile.js';
import { src, uniqueSources } from './itemShape.js';

const MAX_SOURCES = 4;
const t = (v, n = 160) => cleanText(v, n);
const names = (facts, pick, n = 3) => {
  const list = [...new Set((facts || []).map((f) => t(pick(f), 80)).filter(Boolean))];
  return list.length ? `${list.slice(0, n).join(', ')}${list.length > n ? ` and ${list.length - n} more` : ''}` : '';
};
const pageSources = (facts, label) => uniqueSources((facts || []).map((f) => src(label, f.sourceUrl))).filter((s) => s.url).slice(0, MAX_SOURCES);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * @param {object|null} profile a PublicBusinessProfile
 * @returns {{ observations:{id:string,kind:string,text:string,sources:{label:string,url:string}[]}[], notChecked:{id:string,text:string}[] }}
 */
export function observeSite(profile) {
  const p = profile;
  const out = { observations: [], notChecked: [] };
  if (!p || !p.website) return out;
  const add = (id, kind, text, sources, value) => { const s = uniqueSources(sources).slice(0, MAX_SOURCES); if (text && s.some((x) => x.url)) out.observations.push({ id, kind, text, sources: s, ...(value !== undefined ? { value } : {}) }); };
  const sig = p.signals || {};
  const cov = p.coverage || {};

  // Headline and tagline
  const msg = (kind) => (p.brand?.messaging || []).find((m) => m.value?.kind === kind && t(m.value.text));
  const headline = msg('headline'); const slogan = msg('slogan');
  if (headline) add('headline', 'headline', `Homepage headline: “${t(headline.value.text, 200)}”`, [src('Page with the headline', headline.sourceUrl)], t(headline.value.text, 200));
  else out.notChecked.push({ id: 'headline', text: 'The homepage headline was not read.' });
  if (slogan) add('slogan', 'headline', `Tagline: “${t(slogan.value.text, 200)}”`, [src('Page with the tagline', slogan.sourceUrl)], t(slogan.value.text, 200));

  // Video
  const vids = p.videos || [];
  if (vids.length) {
    const kinds = [...new Set(vids.flatMap((v) => v.value?.kinds || []))];
    add('video', 'video', `The site already shows a video${kinds.length ? ` (${kinds.join(', ')})` : ''}.`, vids.map((v) => src('Page with the video', v.value?.onPage || v.sourceUrl)));
  } else if (cov.known === true) {
    const read = (cov.visited || []).slice(0, MAX_SOURCES);
    add('video-none', 'video', `No video was found on the ${plural((cov.visited || []).length, 'page', 'pages')} read${cov.incomplete ? ' (the scan was partial, so one may exist on a page that was not read)' : ''}.`, read.map((u) => src('Page read', u)));
  } else out.notChecked.push({ id: 'video', text: 'Whether the site uses video was not checked (how much was scanned is unknown).' });

  // Lead form and booking
  if (sig.contactForm) add('form', 'lead-form', 'The site has a contact form.', [src('Page with the form', sig.contactForm.sourceUrl)]);
  if (sig.booking) add('booking', 'booking', `Booking goes through ${sig.booking.provider ? sig.booking.provider : 'a booking link'}.`, [src('Page with the booking link', sig.booking.sourceUrl), src('Booking destination', sig.booking.href)], sig.booking.provider || '');
  if (!sig.contactForm && !sig.booking) out.notChecked.push({ id: 'cta', text: 'Forms, booking links and button wording were not found in what was read; the wording of calls to action was not read.' });

  // Testimonials and published rating
  const quotes = (p.testimonials || []).filter((q) => t(q.value?.quote));
  if (quotes.length) add('testimonials', 'testimonial', `${plural(quotes.length, 'customer quote is', 'customer quotes are')} published on the site.`, pageSources(quotes, 'Page with the quote'));
  if (sig.rating) add('rating', 'rating', `The site itself publishes a rating of ${sig.rating.value} out of ${sig.rating.best} from ${plural(sig.rating.count, 'review', 'reviews')} (their own data, not checked elsewhere).`, [src('Page with the rating', sig.rating.sourceUrl)], { value: sig.rating.value, best: sig.rating.best, count: sig.rating.count });

  // Products and services
  const prodNames = names(p.products, (f) => f.value?.name);
  if (prodNames) add('products', 'product', `Products listed: ${prodNames}.`, pageSources(p.products, 'Page with the product'));
  const svcNames = names(p.services, (f) => f.value?.name);
  if (svcNames) add('services', 'service', `Services listed: ${svcNames}.`, pageSources(p.services, 'Page with the service'));

  // Imagery
  const byCat = {};
  for (const a of p.assets || []) byCat[a.category] = (byCat[a.category] || 0) + 1;
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  if (cats.length) add('imagery', 'imagery', `Pictures found: ${cats.slice(0, 4).map(([c, n]) => `${n} ${c.replace(/_/g, ' ')}`).join(', ')}.`, (p.assets || []).slice(0, MAX_SOURCES).map((a) => src('Page with the picture', a.sourceUrl)));

  // Contact details
  const kinds = (p.contacts || []).map((c) => c.value?.kind || '');
  const have = [kinds.includes('email') && 'an email address', kinds.includes('phone') && 'a phone number', kinds.some((k) => k.startsWith('social:')) && 'social pages'].filter(Boolean);
  if (have.length) add('contact', 'contact', `Contact details published: ${have.join(', ')}.`, pageSources(p.contacts, 'Page with the contact detail'));

  // Homepage quality hints (observations, not verdicts)
  const q = sig.quality;
  if (q) {
    if (q.mobileViewport === false) add('mobile', 'quality', 'No mobile viewport tag was found on the homepage.', [src('Homepage', q.sourceUrl)]);
    if (q.looksOutdated && q.copyrightYear) add('outdated', 'quality', `The homepage footer shows a copyright year of ${q.copyrightYear}.`, [src('Homepage', q.sourceUrl)]);
  }
  return out;
}
