// apps/video-outreach/src/lib/outreach/review/business.js
//
// Business identity for Video Outreach review and duplicate prevention. Pure functions, no storage, no network.
// One business = one normalized website domain (www removed, lowercase). A prospect with no usable website of its own
// (no site, or only a social page) is identified by company name + address, and only when BOTH are present, so two
// unrelated "Smith & Co" rows are never called the same business.
import { hostOf, cleanText } from '../research/profile.js';
import { isSocialHost } from '../research/identity.js';

const norm = (s) => cleanText(s, 200).toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** The business's own website domain, or '' (empty, unusable, private, or a social profile page). */
export const normalizeDomain = (website) => { const h = hostOf(website); return h && !isSocialHost(h) ? h : ''; };

/** Stable key for the business a prospect works at: "d:<domain>", else "n:<name>|<address>", else ''. */
export function businessKey(contact) {
  const d = normalizeDomain(contact?.website);
  if (d) return `d:${d}`;
  const name = norm(contact?.company); const addr = norm(contact?.address);
  return name && addr ? `n:${name}|${addr}` : '';
}

/** Stable key for the PERSON across devices (not the local random id): email, else name + company, else the local id. */
export function contactKey(contact) {
  const email = String(contact?.email || '').trim().toLowerCase();
  if (email.includes('@')) return `e:${email}`.slice(0, 300);
  const who = norm([contact?.firstName, contact?.lastName].filter(Boolean).join(' '));
  if (who) return `n:${who}|${norm(contact?.company)}`.slice(0, 300);
  return `id:${String(contact?.id || '')}`.slice(0, 300);
}

/** Short human label for a prospect row. */
export const labelOf = (c) => [[c?.firstName, c?.lastName].filter(Boolean).join(' '), c?.company].filter(Boolean).join(' at ') || c?.email || 'Prospect';
