import { describe, it, expect, beforeEach } from 'vitest';
import { scheduleColumns, withScheduleColumns, isMissingScheduleColumn, resetScheduleColumnState, scheduleColumnsKnownMissing } from '../server/scheduleColumns.js';
import { createPage, updatePage } from '../server/pages.js';
import { resetSlugColumnState } from '../server/slugs.js';
import { sanitizePublish } from '../enhance/publishing.js';
import { defaultConfig } from '../templates.js';

beforeEach(() => { resetScheduleColumnState(); resetSlugColumnState(); });

describe('scheduleColumns (the database copy of the go-live / expiry window)', () => {
  it('maps the sanitized publish settings to the four columns', () => {
    const p = sanitizePublish({ publishAt: '2026-12-20T09:00:00Z', expiresAt: '2026-12-31T23:00:00Z', expiredMessage: ' Sold out ', expiredUrl: 'https://example.com/next' });
    expect(scheduleColumns(p)).toEqual({ go_live_at: '2026-12-20T09:00:00.000Z', expires_at: '2026-12-31T23:00:00.000Z', expired_message: 'Sold out', expired_redirect_url: 'https://example.com/next' });
  });
  it('clears everything when nothing is set (null = no limit)', () => {
    expect(scheduleColumns(sanitizePublish({}))).toEqual({ go_live_at: null, expires_at: null, expired_message: null, expired_redirect_url: null });
    expect(scheduleColumns(undefined)).toEqual({ go_live_at: null, expires_at: null, expired_message: null, expired_redirect_url: null });
  });
  it('never writes an end before the start (the table has a check) or a non-https redirect', () => {
    const c = scheduleColumns({ publishAt: '2026-12-20T09:00:00Z', expiresAt: '2026-12-19T09:00:00Z', expiredUrl: 'http://insecure.example', expiredMessage: 'x'.repeat(900) });
    expect(c.expires_at).toBeNull();
    expect(c.expired_redirect_url).toBeNull();
    expect(c.expired_message.length).toBe(500);
    expect(scheduleColumns({ publishAt: 'not a date' }).go_live_at).toBeNull();
  });
  it('recognises only a missing schedule column as "migration not applied"', () => {
    expect(isMissingScheduleColumn({ code: '42703', message: 'column landing_pages.go_live_at does not exist' })).toBe(true);
    expect(isMissingScheduleColumn({ code: 'PGRST204', message: "Could not find the 'expires_at' column of 'landing_pages' in the schema cache" })).toBe(true);
    expect(isMissingScheduleColumn({ code: '23505', message: 'duplicate key value violates unique constraint "landing_pages_slug_lower_uniq"' })).toBe(false);
    expect(isMissingScheduleColumn({ code: '23514', message: 'new row violates check constraint "landing_pages_window_order"' })).toBe(false);
    expect(isMissingScheduleColumn(null)).toBe(false);
  });
});

describe('withScheduleColumns', () => {
  const cols = { go_live_at: 'a', expires_at: null, expired_message: null, expired_redirect_url: null };
  it('adds the columns, then remembers they exist', async () => {
    const seen = []; const save = async (r) => { seen.push(r); return { data: r, error: null }; };
    await withScheduleColumns(save, cols)({ title: 't' });
    expect(seen[0]).toMatchObject({ title: 't', go_live_at: 'a' });
    expect(scheduleColumnsKnownMissing()).toBe(false);
  });
  it('retries once without them when the migration is not applied, and stops asking for a minute', async () => {
    const seen = [];
    const save = async (r) => { seen.push(r); return 'go_live_at' in r ? { data: null, error: { code: 'PGRST204', message: "Could not find the 'go_live_at' column of 'landing_pages' in the schema cache" } } : { data: r, error: null }; };
    const wrapped = withScheduleColumns(save, cols);
    const res = await wrapped({ title: 't' });
    expect(res.error).toBeNull();
    expect(seen).toHaveLength(2);
    expect(scheduleColumnsKnownMissing()).toBe(true);
    await wrapped({ title: 'u' });
    expect(seen).toHaveLength(3); // the second save did not try the columns again
    expect('go_live_at' in seen[2]).toBe(false);
  });
  it('hands any other error back untouched', async () => {
    const err = { code: '23505', message: 'duplicate key' };
    const res = await withScheduleColumns(async () => ({ data: null, error: err }), cols)({ title: 't' });
    expect(res.error).toBe(err);
  });
});

/** Minimal supabase stand-in: update on landing_pages; `hasColumns` false models a database without the migration. */
function fakeDb({ hasColumns = true } = {}) {
  const rows = [];
  const builder = () => {
    let op = 'select'; let payload = null; const filters = []; let single = false; let maybe = false;
    const run = () => {
      let out = rows.filter((r) => filters.every(([k, v]) => r[k] === v));
      if (op === 'insert') { const made = { view_count: 0, created_at: 'now', updated_at: 'now', ...payload }; rows.push(made); out = [made]; }
      if (op === 'update') {
        if (!hasColumns && Object.keys(payload).some((k) => ['go_live_at', 'expires_at', 'expired_message', 'expired_redirect_url'].includes(k))) return { data: null, error: { code: 'PGRST204', message: "Could not find the 'go_live_at' column of 'landing_pages' in the schema cache" } };
        out.forEach((r) => Object.assign(r, payload));
      }
      if (single || maybe) return { data: out[0] || null, error: single && !out[0] ? { message: 'no rows' } : null };
      return { data: out, error: null };
    };
    const api = {
      select: () => api, order: () => api, limit: () => api,
      insert: (p) => { op = 'insert'; payload = p; return api; }, update: (p) => { op = 'update'; payload = p; return api; },
      eq: (k, v) => { filters.push([k, v]); return api; },
      single: () => { single = true; return Promise.resolve(run()); }, maybeSingle: () => { maybe = true; return Promise.resolve(run()); },
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return api;
  };
  return { rows, from: builder, rpc: async () => ({ data: null, error: null }) };
}
const input = () => ({ title: 'Demo', videoUrl: 'https://cdn.x.io/v.mp4', config: defaultConfig('puck-starter') });

describe('updatePage mirrors the window into the database columns', () => {
  it('writes go_live_at / expires_at with the config', async () => {
    const db = fakeDb(); const page = await createPage(db, 'u1', input());
    await updatePage(db, 'u1', page.id, { config: { ...defaultConfig('puck-starter'), publish: { publishAt: '2026-12-20T09:00:00Z', expiresAt: '2026-12-31T23:00:00Z', expiredMessage: 'Closed', expiredUrl: 'https://example.com/x' } } });
    expect(db.rows[0]).toMatchObject({ go_live_at: '2026-12-20T09:00:00.000Z', expires_at: '2026-12-31T23:00:00.000Z', expired_message: 'Closed', expired_redirect_url: 'https://example.com/x' });
  });
  it('clears the columns when the owner removes the window', async () => {
    const db = fakeDb(); const page = await createPage(db, 'u1', input());
    await updatePage(db, 'u1', page.id, { config: { ...defaultConfig('puck-starter'), publish: { publishAt: '2026-12-20T09:00:00Z' } } });
    await updatePage(db, 'u1', page.id, { config: { ...defaultConfig('puck-starter'), publish: {} } });
    expect(db.rows[0]).toMatchObject({ go_live_at: null, expires_at: null });
  });
  it('does not touch the columns when only the title or published flag changes', async () => {
    const db = fakeDb(); const page = await createPage(db, 'u1', input());
    await updatePage(db, 'u1', page.id, { title: 'New' });
    expect('go_live_at' in db.rows[0]).toBe(false);
  });
  it('still saves when the migration is not applied', async () => {
    const db = fakeDb({ hasColumns: false }); const page = await createPage(db, 'u1', input());
    const saved = await updatePage(db, 'u1', page.id, { title: 'T2', config: { ...defaultConfig('puck-starter'), publish: { publishAt: '2026-12-20T09:00:00Z' } } });
    expect(saved.title).toBe('T2');
    expect(db.rows[0].publish).toBeUndefined();
    expect('go_live_at' in db.rows[0]).toBe(false);
  });
});
