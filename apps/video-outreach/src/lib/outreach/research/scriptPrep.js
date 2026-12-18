// apps/video-outreach/src/lib/outreach/research/scriptPrep.js
//
// Phase 16: a personalized recording script (for the existing teleprompter) built from fixed templates and ONLY real, approved facts:
// the contact's own name and company, approved or typed product / service / offer / industry / city, website observations you ticked, your call
// to action and a closing line. A fact that is missing is left as a visible gap marker like "[add: a product or service]" for you to fill in
// before you record; nothing is guessed or made up. Deterministic, free, offline; no model is involved (a model may only polish it afterwards, see
// aiWriter.js, and that is optional).
//
//   prepareScript(...)  -> { kind, label, text, sources, missing, sections }   (the {text, sources, missing} shape)
import { CLOSINGS } from './personalize.js';
import { resolveFacts, take } from './facts.js';
import { gap, makeItem, uniqueSources } from './itemShape.js';

/** One spoken sentence per observation kind. Negative judgements about their site (mobile, outdated) are never spoken. */
const SPOKEN = {
  headline: (o) => `I read the headline on your homepage: “${o.value}”.`,
  slogan: (o) => `I read your tagline, “${o.value}”.`,
  video: () => 'I saw you already use video on your site.',
  'video-none': () => 'I did not find a video on the pages I read, so I thought one could help.',
  form: () => 'I saw people can reach you through the form on your site.',
  booking: (o) => `I saw people can book through ${o.value || 'your site'}.`,
  testimonials: () => 'I saw you share what your customers say.',
  rating: (o) => `Your own site shows a ${o.value.value} out of ${o.value.best} rating from ${o.value.count} reviews.`,
};
export const SPOKEN_OBSERVATIONS = Object.freeze(Object.keys(SPOKEN));

const lowerFirst = (s) => s.charAt(0).toLowerCase() + s.slice(1);

function section(id, lines) { return { id, text: lines.map((l) => l.text).join(' '), sources: uniqueSources(lines.flatMap((l) => l.sources)), missing: [...new Set(lines.flatMap((l) => l.missing))] }; }
const line = (text, sources = [], missing = []) => ({ text, sources, missing });

/**
 * @param {{ contact:object, rec?:object, profile?:object|null, sender?:{ctaLabel?:string}, now?:number, closingId?:string, kind?:'intro'|'followup' }} o
 */
export function prepareScript({ contact, rec, profile = null, sender = {}, now = Date.now(), closingId = 'later', kind = 'intro' } = {}) {
  const { facts, observations } = resolveFacts(contact, rec, profile, { now });
  const sections = [];
  const f = (token, name, acc) => take(facts, token, name, acc);

  // 1. Opening
  { const acc = { sources: [], missing: [] };
    const first = f('firstname', 'first name', acc); const company = f('company', 'company name', acc);
    sections.push(section('opening', [line(kind === 'followup' ? `Hi ${first}, following up on the video I made for ${company}.` : `Hi ${first}, I made this short video for ${company}.`, acc.sources, acc.missing)])); }

  // 2. What you noticed on their website (only observations you ticked)
  if (kind === 'intro') {
    const spoken = observations.filter((o) => SPOKEN[o.id]);
    if (spoken.length) sections.push(section('observation', spoken.slice(0, 2).map((o) => line(SPOKEN[o.id](o), o.sources))));
    else sections.push(section('observation', [line(gap('something you noticed on their website (tick one under website observations)'), [], ['a website observation'])]));
  }

  // 3. Talking points: product and service are approved facts; offer, industry and city are optional and simply left out when absent.
  { const lines = [];
    const prod = facts.product; const svc = facts.service;
    if (prod) lines.push(line(kind === 'followup' ? `I am still happy to talk about ${prod.value}.` : `I noticed ${prod.value} and had an idea for how a short video could show it off.`, prod.sources));
    if (svc) lines.push(line(kind === 'followup' ? `I am also happy to talk about ${svc.value}.` : `I also had an idea for how a short video could explain ${svc.value}.`, svc.sources));
    if (!prod && !svc) lines.push(line(gap('a product or service to talk about'), [], ['a product or service']));
    if (kind === 'intro') {
      if (facts.industry) lines.push(line(`I work with ${facts.industry.value} businesses${facts.city ? ` in ${facts.city.value}` : ''}.`, [...facts.industry.sources, ...(facts.city?.sources || [])]));
      if (facts.offer) lines.push(line(`I saw you are running ${facts.offer.value}, and thought a video could help people notice it.`, facts.offer.sources));
    }
    sections.push(section('talking-points', lines)); }

  // 4. Call to action (yours; its destination is never changed here) and a closing line
  { const label = String(sender?.ctaLabel || '').replace(/\s+/g, ' ').trim();
    const cta = label ? line(`If it is useful, you can ${lowerFirst(label)} with the link below.`, [{ label: 'Your call to action (sender settings)', url: '' }]) : line(gap('your call to action'), [], ['your call to action']);
    const closing = CLOSINGS.find((c) => c.id === closingId) || CLOSINGS[2];
    sections.push(section('closing', [cta, line(closing.text, [{ label: 'Reviewed closing line', url: '' }])])); }

  const text = sections.map((s) => s.text).join('\n\n');
  return { ...makeItem({ kind: kind === 'followup' ? 'script-followup' : 'script', label: kind === 'followup' ? 'Follow-up script' : 'Recording script', text, sources: sections.flatMap((s) => s.sources), missing: sections.flatMap((s) => s.missing) }), sections };
}

/** True while the text still holds an unfilled gap, so a screen can warn before recording. */
export const hasGaps = (textOrItem) => /\[add: [^\]]+\]/.test(typeof textOrItem === 'string' ? textOrItem : textOrItem?.text || '');
