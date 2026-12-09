/**
 * Brand intelligence (VP-014, 023..031) — deterministic, runs in the browser, never calls a paid model.
 *
 *   rankTemplates(profile, templates, {objective})   which existing designs fit this business, with the reason
 *   rankLogoVariants(variants, mode)                 which logo reads best on a light or dark page
 *   pickPalette(colors, {mode})                      accent/background/text that pass contrast, from the site's colours
 *   mapFonts(names)                                  site fonts -> the licensed fonts this app already serves
 *   inferTone(texts)                                 a labelled heuristic guess at tone from the site's own words
 *   suggestTone(profile)                             the same guess from a profile's description, tagline, services and offers
 *   recommendTheme(profile, templates)               design + palette + font together, with an accessibility check
 *   brandKitFrom(profile)                            the reusable, private kit saved with the owner's profile
 *
 * No arbitrary CSS or font files are ever taken from a website: only hex colours and keys from fontChoices.js.
 */
import { FONT_OPTIONS } from '../puck/fontChoices.js';
import { contrastRatio, readableOn } from '../templates.js';

const SUPPORTED_FONTS = new Set(FONT_OPTIONS.map((o) => o.value).filter(Boolean));
const clip = (v, n = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const HEX6 = /^#[0-9a-f]{6}$/i;

// ---------------------------------------------------------------------------------------------------------------
// template matching

/** industry word -> template id fragments that suit it. Order inside a list does not matter; scoring is by overlap. */
const INDUSTRY_TEMPLATES = Object.freeze({
  restaurant: ['pb-eats', 'pa-bistro', 'pd-restaurant'], food: ['pb-eats', 'pa-bistro', 'pd-restaurant'], cafe: ['pa-bistro', 'pd-restaurant'], bar: ['pa-bistro', 'pd-restaurant'],
  'real estate': ['pa-estate', 'pc-realestate', 'realtor', 'dreamhome', 'pb-agent'], realtor: ['realtor', 'pa-estate', 'pc-realestate', 'pb-agent'], property: ['pa-estate', 'pc-realestate', 'dreamhome'],
  automotive: ['pb-auto', 'pa-motors', 'pc-detailing'], auto: ['pb-auto', 'pa-motors', 'pc-detailing'], car: ['pb-auto', 'pa-motors', 'pc-detailing'], dealership: ['pb-auto', 'pa-motors'], detailing: ['pc-detailing'],
  fitness: ['pa-fitness', 'pc-gym'], gym: ['pc-gym', 'pa-fitness'], yoga: ['pa-fitness'], training: ['pc-gym', 'pa-fitness'],
  beauty: ['pd-salon', 'pd-medspa', 'pa-spa'], salon: ['pd-salon'], hair: ['pd-salon'], spa: ['pa-spa', 'pd-medspa'], medspa: ['pd-medspa'], barber: ['pd-salon'],
  health: ['pb-health', 'pd-dental', 'pd-chiro'], dental: ['pd-dental'], dentist: ['pd-dental'], chiropractic: ['pd-chiro'], clinic: ['pb-health', 'pd-chiro'], vet: ['pc-vet'], veterinary: ['pc-vet'], optometry: ['pc-vision'],
  plumbing: ['pc-plumbing'], plumber: ['pc-plumbing'], hvac: ['pc-hvac'], roofing: ['pc-roofing'], solar: ['pc-solar'], pest: ['pc-pest'], landscaping: ['pc-landscape'], cleaning: ['pc-cleaning'], moving: ['pc-moving'],
  septic: ['pc-septic-long', 'pc-septic-short'], radon: ['pc-radon-long', 'pc-radon-short'], 'pool': ['pc-pool-long', 'pc-pool-short'],
  insurance: ['pc-insurance'], preschool: ['pc-preschool'], education: ['pa-learn', 'pc-preschool'], school: ['pa-learn', 'pc-preschool'], travel: ['pa-travel'],
  ecommerce: ['pb-shop', 'pa-local'], shop: ['pb-shop', 'pa-local'], retail: ['pb-shop', 'pa-local'], store: ['pb-shop', 'pa-local'],
  agency: ['pb-agency', 'pa-creative'], creative: ['pa-creative', 'pb-creator'], marketing: ['pb-agency'], creator: ['pb-creator'],
  'professional services': ['pb-pro', 'pa-business', 'pb-enterprise'], consulting: ['pb-pro', 'pa-business'], legal: ['pb-pro'], accounting: ['pb-pro', 'pa-business'], software: ['puck-lead', 'pb-analytics', 'puck-leadiq'], saas: ['puck-lead', 'pb-analytics'],
  'local services': ['pa-local', 'puck-local', 'pb-shop'], local: ['pa-local', 'puck-local', 'pb-shop'],
});
const OBJECTIVES = Object.freeze({
  leads: { blocks: ['ContactBand', 'Hero'], label: 'capture leads' },
  bookings: { blocks: ['ContactBand', 'CtaBar'], label: 'get bookings' },
  awareness: { blocks: ['Showcase', 'FeaturesCard'], label: 'introduce the business' },
  sales: { blocks: ['Grid', 'CtaBar', 'FeaturesCard'], label: 'sell products' },
});
export const OBJECTIVE_KEYS = Object.freeze(Object.keys(OBJECTIVES));

const typesIn = (data) => { const s = new Set(); const walk = (l) => (Array.isArray(l) ? l : []).forEach((c) => { if (c?.type) s.add(c.type); Object.values(c?.props || {}).forEach((v) => { if (Array.isArray(v) && v[0]?.type && v[0]?.props) walk(v); }); }); walk(data?.content); return s; };

/**
 * Rank the existing designs for this business. Deterministic: same input, same order (ties broken by template id).
 * Each result says why, and the person can always pick another one.
 * @returns {{id:string,name:string,score:number,reasons:string[]}[]}
 */
export function rankTemplates(profile, templates, { objective = 'leads', industry = '' } = {}) {
  const ind = `${industry} ${profile?.business?.industry?.value || ''} ${profile?.business?.name?.value || ''} ${(profile?.services || []).map((s) => s.name).join(' ')}`.toLowerCase();
  const obj = OBJECTIVES[objective] || OBJECTIVES.leads;
  const needProducts = (profile?.products || []).length > 0; const needFaq = (profile?.faqs || []).length > 0; const needServices = (profile?.services || []).length > 0; const needOffer = (profile?.offers || []).length > 0;
  return (templates || []).map((t) => {
    let score = 0; const reasons = [];
    Object.entries(INDUSTRY_TEMPLATES).forEach(([word, ids]) => {
      if (!ind.includes(word)) return;
      const hit = ids.find((frag) => t.id === `puck-${frag}` || t.id.includes(frag));
      if (hit) { score += 10 + (t.id.endsWith(hit) ? 2 : 0); if (!reasons.some((r) => r.startsWith('Made for'))) reasons.push(`Made for ${word} businesses`); }
    });
    const types = typesIn(t.puckData);
    const fit = obj.blocks.filter((b) => types.has(b)).length;
    if (fit) { score += fit * 2; reasons.push(`Has the sections to ${obj.label}`); }
    if (needProducts && types.has('FeaturesCard')) { score += 1; }
    if (needServices && types.has('FeaturesCard')) { score += 1; reasons.push('Has a section for your services'); }
    if (needFaq && types.has('FaqCard')) { score += 2; reasons.push('Has an FAQ section for your questions'); }
    if (needOffer && types.has('CtaBar')) { score += 1; reasons.push('Has a banner for your offer'); }
    if (profile?.testimonials?.length && types.has('QuoteCard')) score += 1;
    if (t.id === 'puck-starter') score += 0.5;
    return { id: t.id, name: t.name, score, reasons: [...new Set(reasons)].slice(0, 3) };
  }).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

// ---------------------------------------------------------------------------------------------------------------
// logos

/**
 * variant: { id, url, hasTransparency?, meanLuminance? (0 dark .. 1 light, measured in the browser), width?, height? }
 * On a light page prefer a logo that is dark (or has a transparent background); on a dark page prefer a light one.
 * Without measurements the order is unchanged and `measured:false` tells the UI to ask the person.
 */
export function rankLogoVariants(variants, mode = 'light') {
  const list = (variants || []).filter((v) => v && v.url);
  return list.map((v, i) => {
    const measured = typeof v.meanLuminance === 'number';
    let score = 0;
    if (v.hasTransparency) score += 2;
    if (measured) score += mode === 'dark' ? v.meanLuminance * 3 : (1 - v.meanLuminance) * 3;
    if ((v.width || 0) >= 200) score += 1;
    return { ...v, measured, score, order: i };
  }).sort((a, b) => b.score - a.score || a.order - b.order);
}

// ---------------------------------------------------------------------------------------------------------------
// colours

/**
 * Pick an accent (and, optionally, page colours) from the site's colours that stay readable. Returns the chosen values
 * plus the contrast numbers so the UI can show them and offer undo. Never returns a value that fails 3:1 against the
 * background; falls back to the current accent when no site colour qualifies.
 */
export function pickPalette(colors, { mode = 'light', current = {} } = {}) {
  const bg = HEX6.test(current.background || '') ? current.background : (mode === 'dark' ? '#0b0f19' : '#ffffff');
  const text = HEX6.test(current.text || '') ? current.text : readableOn(bg);
  const list = (colors || []).filter((c) => HEX6.test(c)).map((c) => c.toLowerCase());
  const accent = list.find((c) => contrastRatio(c, bg) >= 3) || (HEX6.test(current.accent || '') ? current.accent : '#2563eb');
  const usedSite = list.includes(accent);
  return {
    accent, background: bg, text, usedSiteColour: usedSite,
    contrast: { accentOnBackground: Number(contrastRatio(accent, bg).toFixed(2)), textOnBackground: Number(contrastRatio(text, bg).toFixed(2)) },
    skipped: list.filter((c) => contrastRatio(c, bg) < 3),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// fonts

const FONT_ALIASES = { helvetica: 'inter', arial: 'inter', 'helvetica neue': 'inter', roboto: 'inter', 'open sans': 'work-sans', lato: 'dm-sans', 'proxima nova': 'montserrat', gotham: 'montserrat', raleway: 'montserrat', 'source sans pro': 'inter', 'segoe ui': 'inter', 'times new roman': 'lora', georgia: 'lora', garamond: 'cormorant', 'playfair display': 'playfair', 'dm sans': 'dm-sans', 'plus jakarta sans': 'plus-jakarta', 'work sans': 'work-sans', 'space grotesk': 'space-grotesk', 'archivo black': 'archivo-black', 'bebas neue': 'bebas', 'dm serif display': 'dm-serif' };
const norm = (s) => String(s || '').toLowerCase().replace(/["']/g, '').replace(/[-_]+/g, ' ').replace(/\s+(variable|regular|bold|light|medium|semibold)\b/g, '').trim();

/** Map website font names to fonts this app already serves. Unknown fonts are reported, never loaded from the site. */
export function mapFonts(names) {
  const mapped = []; const unmatched = [];
  (names || []).map(norm).filter(Boolean).forEach((n) => {
    const direct = [...SUPPORTED_FONTS].find((k) => k.replace(/-/g, ' ') === n);
    const key = direct || FONT_ALIASES[n] || (n.includes('serif') && !n.includes('sans') ? 'lora' : '');
    if (key && SUPPORTED_FONTS.has(key)) { if (!mapped.some((m) => m.key === key)) mapped.push({ key, from: n, exact: !!direct }); } else unmatched.push(n);
  });
  return { mapped, unmatched: [...new Set(unmatched)] };
}

// ---------------------------------------------------------------------------------------------------------------
// tone (heuristic, labelled as inferred)

const TONES = [
  ['friendly', /\b(welcome|friendly|family|neighbou?r|love|happy|community|together|we[’']re here)\b/gi],
  ['professional', /\b(professional|certified|licensed|expert|experience|trusted|quality|reliable|compliance)\b/gi],
  ['premium', /\b(luxury|premium|exclusive|bespoke|signature|curated|elegant|fine)\b/gi],
  ['energetic', /\b(fast|now|today|boost|power|transform|ultimate|best|save)\b/gi],
  ['calm', /\b(relax|calm|gentle|care|wellness|peace|restore|nurture)\b/gi],
];
/** A heuristic guess from the site's own words. Always `kind: 'inferred'`; says how many words it counted. */
export function inferTone(texts) {
  const blob = (Array.isArray(texts) ? texts : [texts]).map((t) => String(t ?? '')).join(' ').slice(0, 20000);
  const counts = TONES.map(([tone, re]) => ({ tone, hits: (blob.match(re) || []).length })).sort((a, b) => b.hits - a.hits);
  const top = counts[0];
  if (!top || top.hits < 2) return { tone: '', kind: 'inferred', evidence: 0, note: 'Not enough text on the site to suggest a tone.' };
  return { tone: top.tone, kind: 'inferred', evidence: top.hits, note: `Guessed from ${top.hits} matching words on your site. Change it if it is wrong.` };
}

/** inferTone over the words a business used about itself (description, tagline, services, products, offers). Labelled `inferred`. */
export function suggestTone(profile) {
  const biz = profile?.business || {};
  const texts = [biz.description?.value, biz.tagline?.value, biz.industry?.value];
  ['services', 'products', 'offers'].forEach((c) => (profile?.[c] || []).forEach((i) => texts.push(i.name, i.description)));
  return inferTone(texts.filter(Boolean));
}

/** Writing hints for each tone, shown beside the AI writer or used by hand. */
export const TONE_GUIDE = Object.freeze({ friendly: 'Short, warm sentences. Use "you" and "we".', professional: 'Plain, precise wording. Lead with experience and credentials.', premium: 'Fewer words. Calm confidence. Avoid exclamation marks.', energetic: 'Active verbs and clear next steps. Keep sentences short.', calm: 'Reassuring, unhurried wording. Focus on comfort and care.' });

// ---------------------------------------------------------------------------------------------------------------
// theme recommendation and brand kit

/** Design + palette + font in one suggestion, with the accessibility numbers. Always overridable. */
export function recommendTheme(profile, templates, { objective = 'leads', mode = 'light' } = {}) {
  const ranked = rankTemplates(profile, templates, { objective });
  const palette = pickPalette(profile?.brand?.colors, { mode });
  const fonts = mapFonts(profile?.brand?.fonts);
  const ok = palette.contrast.accentOnBackground >= 3 && palette.contrast.textOnBackground >= 4.5;
  return { template: ranked[0] || null, alternatives: ranked.slice(1, 4), palette, font: fonts.mapped[0]?.key || '', accessible: ok, notes: [...(palette.skipped.length ? [`${palette.skipped.length} site colour(s) were skipped because they are hard to read on this page.`] : []), ...(fonts.unmatched.length ? [`No licensed match for: ${fonts.unmatched.join(', ')}.`] : [])] };
}

/** The reusable brand kit kept with the owner's private profile (no contacts, no secrets). */
export function brandKitFrom(profile, { tone } = {}) {
  const logo = (profile?.assets || []).find((a) => a.id === profile?.brand?.logoId);
  return {
    version: 1,
    name: clip(profile?.business?.name?.value, 120),
    website: profile?.website || '',
    colors: (profile?.brand?.colors || []).filter((c) => HEX6.test(c)).slice(0, 8),
    fonts: mapFonts(profile?.brand?.fonts).mapped.map((m) => m.key).slice(0, 2),
    logoUrl: logo && !logo.rejected ? logo.url : '',
    tagline: clip(profile?.business?.tagline?.value, 160),
    tone: tone || profile?.brand?.tone || null,
    sourceProfileRevision: profile?.revision || 0,
  };
}

/** Apply a brand kit to a page's root props (accent + fonts); returns a new root-props object. */
export function applyBrandKitToRoot(rootProps, kit) {
  const next = { ...(rootProps || {}) };
  const accent = (kit?.colors || []).find((c) => HEX6.test(c) && contrastRatio(c, HEX6.test(next.background || '') ? next.background : '#ffffff') >= 3);
  if (accent) next.accent = accent;
  if (kit?.fonts?.[0] && SUPPORTED_FONTS.has(kit.fonts[0])) next.headingFont = kit.fonts[0];
  if (kit?.fonts?.[1] && SUPPORTED_FONTS.has(kit.fonts[1])) next.bodyFont = kit.fonts[1];
  return next;
}
