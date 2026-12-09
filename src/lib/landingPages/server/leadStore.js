/**
 * Storing one lead idempotently (VP-078) with its attribution (VP-079).
 *
 *  1. The same submission id (a double click, a retry after a timeout) is stored once: unique (page_id, submission_id).
 *  2. Repeat policy, chosen as the simplest safe option: the SAME e-mail address submitting the SAME form kind on the SAME page
 *     within REPEAT_WINDOW_MS is merged into the first lead: its answers are updated with the newer non-empty answers and
 *     `repeat_count` goes up by one. No second row, so no second alert and no second webhook. A later inquiry (outside the
 *     window) is a new lead. Matching is exact on the stored e-mail text; no new data is kept.
 *  3. Soft degrade: if the migration (20261210120000) is not applied yet, the insert is retried in the old shape, so a lead
 *     is never lost and the route works as before.
 */
export const REPEAT_WINDOW_MS = 10 * 60_000;
export const SUBMISSION_ID_RE = /^[A-Za-z0-9_-]{8,40}$/;

/** A column / constraint / index of the new migration is missing (PostgREST or Postgres wording). */
export const isMissingSchema = (error) => !!error && (/^(42703|42P10|PGRST204|PGRST205|42P01)$/.test(String(error.code || '')) || /submission_id|attribution|repeat_count|no unique or exclusion constraint|does not exist|schema cache/i.test(String(error.message || '')));

/** The key that holds an e-mail address (same rule the form check uses), if any. */
const emailKey = (clean) => Object.keys(clean).find((k) => /MAIL/i.test(k) && clean[k]);

/** @returns {Promise<{status:'stored'|'duplicate'|'merged'}>} */
export async function storeLead(db, { pageId, contact, clean, kind, submissionId = '', attribution = null, now = Date.now() }) {
  const sid = SUBMISSION_ID_RE.test(String(submissionId)) ? String(submissionId) : '';
  if (sid) {
    try {
      const { data, error } = await db.from('landing_page_leads').select('id').eq('page_id', pageId).eq('submission_id', sid).limit(1);
      if (!error && data && data.length) return { status: 'duplicate' };
    } catch { /* lookup is best effort; the unique index still protects the insert */ }
  }
  const key = emailKey(clean);
  if (key) try {
    const since = new Date(now - REPEAT_WINDOW_MS).toISOString();
    const { data, error } = await db.from('landing_page_leads').select('id, data, repeat_count').eq('page_id', pageId).eq('kind', kind).gte('created_at', since).contains('data', { [key]: clean[key] }).order('created_at', { ascending: false }).limit(1);
    const hit = !error && data && data[0];
    if (hit) {
      const merged = { ...(hit.data && typeof hit.data === 'object' ? hit.data : {}), ...clean };
      const { error: upErr } = await db.from('landing_page_leads').update({ data: merged, repeat_count: (Number(hit.repeat_count) || 0) + 1 }).eq('id', hit.id);
      if (!upErr) return { status: 'merged' };
    }
  } catch { /* no merge: store it as a new lead */ }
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
