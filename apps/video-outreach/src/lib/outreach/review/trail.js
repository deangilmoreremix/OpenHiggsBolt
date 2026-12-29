// apps/video-outreach/src/lib/outreach/review/trail.js
//
// The visible, compact approval trail of ONE prospect (VO-10): what was approved, rejected or taken back, when, against which research revision, with
// which note, and where an approved value came from. Built only from records that already exist:
//   - the review record's items (approvals.js stamp(): decision, profileRevision, at, note, plus a short `history`, newest first, at most TRAIL_MAX), and
//   - the approved business variables on the research record (research/approvedVars.js: one trail per field, at most VAR_TRAIL_MAX).
// Pure: it reads, it never changes a record and nothing here reaches a server.
import { KINDS, KIND_LABELS, trailOf } from './approvals.js';
import { VAR_KEYS, VAR_FIELDS, varTrail } from '../research/approvedVars.js';

const WORD = { approved: 'Approved', overridden: 'Went ahead without it', revoked: 'Taken back', rejected: 'Rejected', conflict: 'Changed on two devices (needs review)' };
const day = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso || '')) ? String(iso).slice(0, 10) : '');
/** The date a research revision was read: 'acme.com@2026-12-27T10:00:00Z' -> '2026-12-27'. */
export const revisionDay = (rev) => day(String(rev || '').split('@')[1]);

/** One line of text for one trail entry. */
export function describeEntry(e) {
  const parts = [`${WORD[e.decision] || e.decision}${day(e.at) ? ` ${day(e.at)}` : ''}`];
  const rd = revisionDay(e.profileRevision ?? e.revision); if (rd) parts.push(`research of ${rd}`);
  if (e.value) parts.push(`“${e.value}”`);
  if (e.method === 'typed') parts.push('typed by you');
  else if (e.sourceUrl) parts.push(`from ${e.sourceUrl}${day(e.readAt) ? ` (read ${day(e.readAt)})` : ''}`);
  if (e.note) parts.push(`note: ${e.note}`);
  return parts.join(' · ');
}

/**
 * @param {{ record?:object|null, rec?:object|null }} i  the prospect's review record and research record
 * @returns {{ key:string, label:string, entries:object[], lines:string[] }[]}  only fields that have a trail, review items first, then variables
 */
export function approvalTrail({ record = null, rec = null } = {}) {
  const out = [];
  for (const kind of KINDS) {
    const entries = trailOf(record?.items?.[kind]);
    if (entries.length) out.push({ key: kind, label: KIND_LABELS[kind], entries, lines: entries.map(describeEntry) });
  }
  for (const field of VAR_KEYS) {
    const entries = varTrail(rec, field);
    if (entries.length) out.push({ key: `var:${field}`, label: VAR_FIELDS[field].label, entries, lines: entries.map(describeEntry) });
  }
  return out;
}
