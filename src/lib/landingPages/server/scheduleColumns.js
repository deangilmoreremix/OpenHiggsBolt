/**
 * Database copy of the page's go-live / expiry window (migration 20261216090000_landing_page_schedule_expiry.sql).
 *
 * The owner types the window in the Publish panel and it is saved in `config.publish` (publishAt, expiresAt, expiredMessage,
 * expiredUrl). The app decides at READ time from that config (publicAccess.js). The database enforces the same window for
 * everything that reaches it without this app: the public RLS policy, record_page_event / record_page_interaction /
 * record_page_heat, the personal-link token lookup and the lead-capture and video-response edge functions all read
 * landing_pages.go_live_at / expires_at. This file writes those four columns from the sanitized config on every save so
 * the two copies cannot drift. The config stays the source of truth.
 *
 * Until the migration is applied the columns do not exist: every helper lets the caller save without them (nothing here
 * may turn a missing column into a failed save).
 */

const HTTPS_LINK = /^https:\/\/[^\s"'<>]{1,2000}$/i;

const iso = (v) => { const t = Date.parse(typeof v === 'string' ? v : ''); return Number.isFinite(t) ? new Date(t).toISOString() : null; };

/** The four columns for a sanitized `config.publish`. Null clears a column. Never throws. */
export function scheduleColumns(publish) {
  const p = publish && typeof publish === 'object' && !Array.isArray(publish) ? publish : {};
  const start = iso(p.publishAt);
  let end = iso(p.expiresAt);
  if (start && end && Date.parse(end) <= Date.parse(start)) end = null; // the table has a check (expires_at > go_live_at)
  const message = typeof p.expiredMessage === 'string' ? p.expiredMessage.trim().slice(0, 500) : '';
  const url = typeof p.expiredUrl === 'string' && HTTPS_LINK.test(p.expiredUrl.trim()) ? p.expiredUrl.trim() : '';
  return { go_live_at: start, expires_at: end, expired_message: message || null, expired_redirect_url: url || null };
}

// ---- is the column there? remembered for a minute so a missing column costs one failed query, not one per save
const RECHECK_MS = 60_000;
let missingSince = 0;
export const scheduleColumnsKnownMissing = (now = Date.now()) => missingSince > 0 && now - missingSince < RECHECK_MS;
export const markScheduleColumnsMissing = (now = Date.now()) => { missingSince = now; };
export const markScheduleColumnsPresent = () => { missingSince = 0; };
/** For tests. */
export const resetScheduleColumnState = () => { missingSince = 0; };

/** Postgres 42703 / PostgREST PGRST204 for one of the four schedule columns. */
export function isMissingScheduleColumn(error) {
  if (!error) return false;
  const text = `${error.message || ''} ${error.details || ''} ${error.hint || ''}`;
  if (!/go_live_at|expires_at|expired_message|expired_redirect_url/i.test(text)) return false;
  return error.code === '42703' || error.code === 'PGRST204' || /does not exist|could not find the/i.test(text);
}

/**
 * Wrap a `save(row)` function so it also writes the schedule columns, and retries without them when the migration is not
 * applied. Other errors (a slug conflict, a check violation) are returned untouched for the caller to handle.
 * @param {(row: object) => PromiseLike<{data:any, error:any}>} save
 * @param {object} cols the result of scheduleColumns()
 */
export function withScheduleColumns(save, cols) {
  return async (row) => {
    if (!cols || scheduleColumnsKnownMissing()) return save(row);
    const res = await save({ ...row, ...cols });
    if (res.error && isMissingScheduleColumn(res.error)) { markScheduleColumnsMissing(); return save(row); }
    if (!res.error) markScheduleColumnsPresent();
    return res;
  };
}
