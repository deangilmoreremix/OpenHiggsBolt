// apps/video-outreach/src/lib/outreach/research/messagePack.js
//
// Phase 20: personalized message drafts for ONE prospect, to copy or export. Subject lines, openers, a business-specific introduction,
// product and service messages, a video-introduction message, a website-observation message, call-to-action wording, a proposal, an
// appointment request and a follow-up suggestion.
//
// Hard rules (tests enforce them):
//   - COPY AND EXPORT ONLY. Nothing here sends, fetches, or talks to a mail service; the no-auto-send guard test fails if it ever does.
//   - Only approved or typed facts, your own contact list, and website observations you ticked. A missing fact is a visible gap marker, never invented.
//   - No claim about the recipient's results, traffic, sales or revenue. A customer quote is used only through personalize.js (whole, with permission).
//   - Every draft carries its sources and its missing list: { text, sources:[{label,url}], missing:[...] }.
import { CLOSINGS, ctaSuggestions, senderProposal } from './personalize.js';
import { resolveFacts, take } from './facts.js';
import { gap, makeItem, uniqueSources } from './itemShape.js';
import { SPOKEN_OBSERVATIONS } from './scriptPrep.js';
import { siteOpportunities } from './siteOpportunities.js';
import { proposeFollowUp } from '../followUpText.js';
import { variableLines } from './approvedVars.js';

const CLOSING = CLOSINGS.find((c) => c.id === 'later');

/**
 * @param {{ contact:object, rec?:object, profile?:object|null, sender?:{ctaLabel?:string,ctaUrl?:string,offerTitle?:string,offerPrice?:string}, link?:string, now?:number, stats?:object|null }} o
 *   `link` is the prospect's own video page (defaults to the {{link}} token the email step fills). `stats` is recorded activity, for the follow-up.
 * @returns {{kind,label,text,sources,missing}[]}
 */
export function buildMessages({ contact, rec, profile = null, sender = {}, link = '{{link}}', now = Date.now(), stats = null } = {}) {
  const { facts, observations } = resolveFacts(contact, rec, profile, { now });
  const out = [];
  const make = (kind, label, fn) => { const acc = { sources: [], missing: [] }; const text = fn((t, name) => take(facts, t, name, acc), acc); out.push(makeItem({ kind, label, text, sources: acc.sources, missing: acc.missing })); };

  // Subject lines
  make('subject', 'Subject: the company', (g) => `A short video for ${g('company', 'company name')}`);
  make('subject', 'Subject: by name', (g) => `${g('firstname', 'first name')}, a quick idea for ${g('company', 'company name')}`);
  make('subject', 'Subject: a product', (g) => `An idea for ${g('product', 'a product')} at ${g('company', 'company name')}`);

  // Opener: one line about something you noticed, or a plain one.
  const spoken = observations.find((o) => SPOKEN_OBSERVATIONS.includes(o.id));
  make('opener', 'Opener', (g, acc) => {
    const hello = `Hi ${g('firstname', 'first name')},`;
    if (spoken) { acc.sources.push(...spoken.sources); return `${hello} I had a look at the ${g('company', 'company name')} website and noticed: ${spoken.text.replace(/^Homepage headline: /, 'the headline ')}`; }
    acc.missing.push('a website observation');
    return `${hello} I had a look at the ${g('company', 'company name')} website. ${gap('something you noticed (tick a website observation)')}`;
  });

  make('intro', 'Business introduction', (g, acc) => {
    const city = facts.city ? ` in ${g('city', 'city')}` : '';
    return `Hi ${g('firstname', 'first name')}, I work with ${g('industry', 'their industry')} businesses${city}, and I made a short video for ${g('company', 'company name')}. ${link}`;
  });
  make('product', 'Product message', (g) => `Hi ${g('firstname', 'first name')}, I noticed ${g('product', 'a product')} on the ${g('company', 'company name')} site and had an idea for how a short video could show it off. ${link}`);
  make('service', 'Service message', (g) => `Hi ${g('firstname', 'first name')}, I had an idea for how a short video could explain ${g('service', 'a service')} for ${g('company', 'company name')}. ${link}`);
  make('video-intro', 'Video introduction message', (g) => `Hi ${g('firstname', 'first name')},\n\nI recorded a short video for ${g('company', 'company name')}. It takes about a minute.\n\n${link}\n\n${CLOSING.text}`);
  make('website-observation', 'Website observation message', (g, acc) => {
    if (!spoken) { acc.missing.push('a website observation'); return `Hi ${g('firstname', 'first name')}, ${gap('something you noticed on their website (tick a website observation)')} I made a short video about it for ${g('company', 'company name')}: ${link}`; }
    acc.sources.push(...spoken.sources);
    const sentence = spoken.text.replace(/^Homepage headline: /, 'The headline on your homepage: ');
    return `Hi ${g('firstname', 'first name')}, ${sentence} That made me think a short video could help, so I made one for ${g('company', 'company name')}: ${link}`;
  });

  // Call-to-action wording: yours, never changed.
  const cta = ctaSuggestions(sender);
  if (cta.primary) for (const w of cta.wording) out.push(makeItem({ kind: 'cta', label: 'Call to action', text: w, sources: [{ label: 'Your call to action (sender settings)', url: '' }] }));
  else out.push(makeItem({ kind: 'cta', label: 'Call to action', text: gap('your booking or contact link'), missing: ['your booking or contact link'] }));

  // Approved business details (VO-10): each approved value with the page and time it was read, or a visible gap. Nothing unapproved appears.
  const vars = variableLines(rec, { now });
  out.push(makeItem({ kind: 'details', label: 'Approved business details', text: vars.text, sources: vars.sources, missing: vars.missing }));

  // Proposal: their evidence-backed ideas plus YOUR price and scope (never invented, never theirs).
  make('proposal', 'Proposal outline', (g, acc) => {
    const ideas = siteOpportunities(profile).filter((o) => o.status === 'supported');
    const mine = senderProposal(sender, []);
    const lines = [`Proposal for ${g('company', 'company name')}`, ''];
    if (ideas.length) for (const o of ideas.slice(0, 4)) { lines.push(`- ${o.title}: ${o.text}`); acc.sources.push(...o.sources); }
    else { lines.push(`- ${gap('what you propose (no evidence-backed idea was found yet)')}`); acc.missing.push('what you propose'); }
    lines.push('', `Your offer: ${mine.title || gap('your offer')}`, `Price: ${mine.price || gap('your price')}`);
    if (!mine.title) acc.missing.push('your offer'); if (!mine.price) acc.missing.push('your price');
    return lines.join('\n');
  });

  // Appointment request
  make('appointment', 'Appointment request', (g, acc) => {
    const url = String(sender.ctaUrl || '').trim();
    if (!url) acc.missing.push('your booking link'); else acc.sources.push({ label: 'Your booking link (sender settings)', url: '' });
    return `Hi ${g('firstname', 'first name')}, would you be open to a short call about ${g('company', 'company name')}? You can pick a time here: ${url || gap('your booking link')}`;
  });

  // Follow-up from recorded activity (the same reasons followUp.js ranks on).
  const fu = proposeFollowUp(stats, { firstName: facts.firstname?.value, company: facts.company?.value, link: link.startsWith('{{') ? '' : link, now });
  out.push(makeItem({ kind: 'follow-up', label: `Follow-up suggestion (${fu.reasons.join(', ')})`, text: link.startsWith('{{') ? fu.text.replace(gap('the prospect’s video link'), link) : fu.text, sources: fu.sources, missing: link.startsWith('{{') ? fu.missing.filter((m) => !/video link/.test(m)) : fu.missing }));
  return out.map((i) => ({ ...i, sources: uniqueSources(i.sources) }));
}
