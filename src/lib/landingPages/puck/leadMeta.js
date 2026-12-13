/**
 * What the browser adds to every lead: a stable id for this one form (so a double click or a retry is stored once) and
 * the marketing source (allow-listed campaign tags and the referring site only; see sanitizeAttribution).
 */
import { newSubmissionId, sanitizeAttribution } from '../enhance/formRules.js';

export function makeSubmissionId() {
  try { return newSubmissionId(); } catch { return Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join(''); }
}

/** @returns {{kind:string, submissionId:string, attribution?:object}} the meta handlers.onLead receives. */
export function leadMeta(kind, submissionId, win = globalThis.window, doc = globalThis.document) {
  const attribution = sanitizeAttribution({ search: win?.location?.search || '', referrer: doc?.referrer || '' });
  return { kind, submissionId, ...(Object.keys(attribution).length ? { attribution } : {}) };
}
