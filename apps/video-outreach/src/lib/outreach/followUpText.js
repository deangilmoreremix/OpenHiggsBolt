// apps/video-outreach/src/lib/outreach/followUpText.js
//
// Follow-up suggestions that follow what the prospect OBSERVABLY did. followUp.js ranks prospects from recorded activity and says why;
// this module turns the same reasons into a suggested message to copy. It reads followUp.js's scoring and never changes it.
//
// Rules: the text never tells the prospect they were watched ("I saw you clicked...") and never claims interest; it only picks a gentler or
// more direct nudge from the strongest recorded signal. Each suggestion carries the recorded reasons as its sources. A missing name, company or
// link is a visible gap, never invented. Nothing is sent: this returns text for you to copy.
import { scoreProspect } from './followUp.js';
import { gap, makeItem, src } from './research/itemShape.js';

const TIERS = [
  { id: 'lead', when: (s) => (s.leads || 0) > 0, body: 'Thank you for sending your details. I will reply personally soon. If you would like to choose a time in the meantime, the link is here:' },
  { id: 'cta', when: (s) => (s.ctaClicks || 0) > 0, body: 'In case it is easier to find a time, here is the link again:' },
  { id: 'watched', when: (s) => (s.completes || 0) > 0 || (s.progress || 0) >= 75, body: 'If the video was useful, I am happy to talk it through. You can reply here or use this link:' },
  { id: 'opened', when: (s) => (s.plays || 0) > 0 || (s.views || 0) > 0, body: 'In case it got buried, here is the short video again:' },
];
const IDLE = 'Following up on my earlier note. Here is the short video again, and a short reply is enough if now is not the right time:';

/**
 * @param {object|null} stats recorded activity for one prospect ({ views, plays, completes, ctaClicks, progress, leads, lastSeen })
 * @param {{ firstName?:string, company?:string, link?:string, now?:number }} ctx  `link` is that prospect's own video page
 * @returns {{kind,label,text,sources,missing, tier:string, reasons:string[], score:number}}
 */
export function proposeFollowUp(stats, { firstName = '', company = '', link = '', now = Date.now() } = {}) {
  const s = stats || {};
  const { score, reasons } = scoreProspect(s, { now });
  const tier = TIERS.find((t) => t.when(s));
  const missing = [];
  const first = String(firstName || '').trim() || (missing.push('first name'), gap('first name'));
  const co = String(company || '').trim() || (missing.push('company name'), gap('company name'));
  const url = String(link || '').trim() || (missing.push('the prospect’s video link'), gap('the prospect’s video link'));
  const text = `Hi ${first},\n\n${tier ? tier.body : IDLE}\n\n${url}\n\n(For ${co}.)`;
  const sources = reasons.map((r) => src(`Recorded on the video page: ${r}`, /^https?:/i.test(link) ? link : ''));
  return { ...makeItem({ kind: 'follow-up', label: 'Follow-up message', text, sources, missing }), tier: tier ? tier.id : 'idle', reasons, score };
}
