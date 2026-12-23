/**
 * Storing one lead idempotently (VP-078) with its attribution (VP-079).
 *
 *  1. The same submission id (a double click, a retry after a timeout) is stored once: unique (page_id, submission_id).
 *  2. Repeat policy, chosen as the simplest safe option: NOTHING is merged or dropped. A different submission from the same
 *     e-mail address is a genuine new inquiry and is stored (and alerted) like any lead; the Leads list FLAGS it when reading
 *     (withRepeatCounts: "the same e-mail sent N earlier time(s)"), so the owner decides. No data is rewritten or lost.
 *  3. Soft degrade: if the migration (20261210120000) is not applied yet, the insert is retried in the old shape, so a lead
 *     is never lost and the route works as before.
 */
export const SUBMISSION_ID_RE = /^[A-Za-z0-9_-]{8,40}$/;

/** A column / constraint / index of the new migration is missing (PostgREST or Postgres wording). */
export const isMissingSchema = (error) => !!error && (/^(42703|42P10|PGRST204|PGRST205|42P01)$/.test(String(error.code || '')) || /submission_id|attribution|repeat_count|no unique or exclusion constraint|does not exist|schema cache/i.test(String(error.message || '')));

/** @returns {Promise<{status:'stored'|'duplicate'|'error', error?: any}>} */
export async function storeLead(db, { pageId, contact, clean, kind, submissionId = '', attribution = null }) {
  const sid = SUBMISSION_ID_RE.test(String(submissionId)) ? String(submissionId) : '';
  if (sid) {
    try {
      const { data, error } = await db.from('landing_page_leads').select('id').eq('page_id', pageId).eq('submission_id', sid).limit(1);
      if (!error && data && data.length) return { status: 'duplicate' };
    } catch { /* lookup is best effort; the unique index still protects the insert */ }
  }
  const base = { page_id: pageId, contact_id: contact, data: clean, kind };
  if (sid || attribution) {
    const row = { ...base, ...(sid ? { submission_id: sid } : {}), ...(attribution ? { attribution } : {}) };
    const res = sid
      ? await db.from('landing_page_leads').upsert(row, { onConflict: 'page_id,submission_id', ignoreDuplicates: true }).select('id')
      : await db.from('landing_page_leads').insert(row);
    if (!res.error) return { status: sid && Array.isArray(res.data) && !res.data.length ? 'duplicate' : 'stored' };
    if (!isMissingSchema(res.error)) return { status: 'error', error: res.error };
    // the new columns are not there yet: store the lead exactly as before
  }
  const { error } = await db.from('landing_page_leads').insert(base);
  return error ? { status: 'error', error } : { status: 'stored' };
}

const emailOf = (answers) => { const k = Object.keys(answers || {}).find((x) => /MAIL/i.test(x) && answers[x]); return k ? String(answers[k]).trim().toLowerCase() : ''; };
/**
 * Read-time repeat flag for the Leads list: for each lead, how many EARLIER leads on the same page carry the same e-mail
 * address (case-insensitive). Rows may come in any order. Leads without an e-mail answer are never flagged.
 */
export function withRepeatCounts(rows) {
  const seen = new Map();
  const order = [...rows].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || Number(a.id) - Number(b.id));
  const counts = new Map();
  order.forEach((r) => { const e = emailOf(r.data); counts.set(r, e ? (seen.get(e) || 0) : 0); if (e) seen.set(e, (seen.get(e) || 0) + 1); });
  return rows.map((r) => ({ ...r, repeat_count: counts.get(r) || 0 }));
}
