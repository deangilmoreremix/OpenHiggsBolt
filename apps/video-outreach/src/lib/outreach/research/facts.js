// apps/video-outreach/src/lib/outreach/research/facts.js
//
// Every fact a generated line may use for ONE prospect, each with its sources. Only the contact's own details, approved or typed research
// values and website observations the user ticked ("use in messages") appear; nothing unapproved is ever used. Pure.
import { researchValues } from './personalize.js';
import { observeSite } from './siteObservations.js';
import { src, gap } from './itemShape.js';
import { itemTokenSource } from './selectedItem.js';
import { varTokenSource } from './approvedVars.js';

const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
const KEY = { businessname: 'businessName' };

/** Where an approved or typed research value came from: your own typing, or the page the matching fact was read from. */
function provenance(token, value, rec, profile, now = Date.now()) {
  const typed = String(rec?.overrides?.[KEY[token] || token] ?? '').trim();
  if (typed && norm(typed) === norm(value)) return [src('Typed by you')];
  // An approved business variable (VO-10) says which page it was read from and when; a typed one says so.
  const approvedVar = varTokenSource(rec, token, { now });
  if (approvedVar) return approvedVar.typed ? [src('Typed by you')] : [src(`From their website${approvedVar.readAt ? `, read ${approvedVar.readAt.slice(0, 10)}` : ''}`, approvedVar.url)];
  const chosen = itemTokenSource(rec, token);
  if (chosen) return chosen.typed ? [src('Typed by you')] : [src('From their website', chosen.url)];
  const p = profile || {};
  const pools = {
    businessname: p.businessName ? [[p.businessName, p.businessName.value]] : [],
    product: (p.products || []).map((f) => [f, f.value?.name]),
    service: (p.services || []).map((f) => [f, f.value?.name]),
    offer: (p.offers || []).map((f) => [f, f.value?.title]),
    location: (p.locations || []).map((f) => [f, f.value?.address]),
    testimonial: (p.testimonials || []).map((f) => [f, f.value?.quote]),
  };
  const hit = (pools[token] || []).find(([, v]) => norm(v) === norm(value));
  if (hit?.[0]?.sourceUrl) return [src('From their website', hit[0].sourceUrl)];
  return [src('Approved by you')];
}

/**
 * Every fact a generated line may use for ONE prospect, each with its sources:
 *   - the contact's own details (first name, company, website),
 *   - approved or typed research values (product, service, offer, city, industry, ...) from researchValues,
 *   - website observations the user ticked "use in messages" for (rec.approved.observations: a list of observation ids).
 * Nothing unapproved appears.
 * @returns {{ facts:Record<string,{value:string,sources:{label,url}[]}>, left:Record<string,string>, observations:object[], observationsLeft:object[] }}
 */
export function resolveFacts(contact, rec, profile, { now = Date.now() } = {}) {
  const facts = {};
  const mine = [src('Your contact list')];
  const c = contact || {};
  if (String(c.firstName || '').trim()) facts.firstname = { value: String(c.firstName).trim(), sources: mine };
  if (String(c.company || '').trim()) facts.company = { value: String(c.company).trim(), sources: mine };
  const rv = researchValues(rec, { now });
  for (const [token, value] of Object.entries(rv.values)) facts[token] = { value, sources: provenance(token, value, rec, profile, now) };
  const left = Object.fromEntries(rv.left.map((l) => [l.token, l.reason]));
  const ok = new Set(Array.isArray(rec?.approved?.observations) ? rec.approved.observations : []);
  const all = profile ? observeSite(profile).observations : [];
  return { facts, left, observations: all.filter((o) => ok.has(o.id)), observationsLeft: all.filter((o) => !ok.has(o.id)) };
}

/** A fact's value in text, or a visible gap; records what was missing and what was used. */
export function take(facts, token, gapName, acc) {
  const f = facts[token];
  if (f) { acc.sources.push(...f.sources); return f.value; }
  acc.missing.push(gapName);
  return gap(gapName);
}
