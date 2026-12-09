/**
 * One contact's approved page variant (VP-047, 048, 050..053, 056), read on the server for that contact's opaque link only.
 *
 * Separate from getContactTokens on purpose: tokens are plain whitelisted strings, a variant is a structured object. This
 * returns ONLY the allow-listed variant keys (sanitizeVariant): never the contact's email, notes or other fields.
 */
import { CONTACT_ID_RE } from '../ids.js';
import { sanitizeVariant, variantStale, VARIANT_LIMITS } from '../enhance/variants.js';
import { getPublishedPage, validPageId } from './pages.js';

// A stored variant much bigger than the allowed size is refused before any work is done on it.
const MAX_RAW_BYTES = VARIANT_LIMITS.bytes * 4;

const rawSize = (v) => { try { return JSON.stringify(v).length; } catch { return Infinity; } };

/**
 * @param {*} db service-role client
 * @param {string} pageId id of a PUBLISHED page
 * @param {string} contactId opaque contact id from ?c=
 * @returns {Promise<object|null>} the sanitized variant, or null (no contact, other page, unpublished, nothing stored,
 *   invalid, oversized or stale): the caller then shows the generic page. Never throws.
 */
export async function getContactVariant(db, pageId, contactId) {
  try {
    if (!validPageId(pageId) || typeof contactId !== 'string' || !CONTACT_ID_RE.test(contactId)) return null;
    const page = await getPublishedPage(db, pageId);
    if (!page || page.id !== pageId) return null;
    const { data, error } = await db.from('landing_page_contacts').select('fields').eq('id', contactId).eq('page_id', page.id).maybeSingle();
    if (error || !data?.fields || typeof data.fields !== 'object') return null;
    const raw = data.fields.variant;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || rawSize(raw) > MAX_RAW_BYTES) return null;
    const variant = sanitizeVariant(raw);
    if (!Object.keys(variant).length) return null;
    // The profile revision the variant was approved against is stored next to it; a newer profile makes it stale.
    // The page's own saved profile revision counts too: editing or refreshing the profile after approval makes the variant stale.
    const current = Math.max(Number(data.fields.profileRevision) || 0, Number(page.config?.profileRevision) || 0);
    if (variantStale(variant, current)) return null;
    return variant;
  } catch {
    return null;
  }
}
