import { describe, it, expect, vi } from 'vitest';
import { getOwnedPage, listPages, updatePage, publicRow } from '../src/lib/landingPages/server/pages.js';
import { withPrivateData } from '../src/lib/landingPages/server/privateData.js';

const PROFILE = { revision: 2, website: 'https://example.com/' };
const IMPORTS = [{ url: 'https://example.com/a.png' }];
const base = { id: 'abcdefghij', title: 't', video_url: 'https://x.com/v.mp4', poster_url: null, duration: 1, source: {}, published: false, view_count: 0, created_at: 'a', updated_at: 'b' };

// Minimal fake supabase: `migrated` mimics the trigger (moves keys into the private table on save).
function fakeDb({ config, priv, migrated = false, privError = null, privThrows = false }) {
  const state = { page: { ...base, config }, priv: priv ? { page_id: base.id, clerk_user_id: 'u1', data: priv } : null };
  const chain = (table) => {
    const q = { op: 'select', patch: null };
    const api = {
      select: () => api, eq: () => api, in: () => api, order: () => api, limit: () => api,
      update: (p) => { q.op = 'update'; q.patch = p; return api; },
      single: () => run(), maybeSingle: () => run(),
      then: (res, rej) => run().then(res, rej),
    };
    async function run() {
      if (table === 'landing_page_private') {
        if (privThrows) throw new Error('boom');
        if (privError) return { data: null, error: privError };
        return { data: state.priv ? [state.priv] : [], error: null };
      }
      if (q.op === 'update') {
        const cfg = { ...q.patch.config };
        if (migrated) {
          const moved = {};
          for (const k of ['businessProfile', 'imports']) if (k in cfg) { if (cfg[k] !== null) moved[k] = cfg[k]; delete cfg[k]; state.priv = { page_id: base.id, clerk_user_id: 'u1', data: { ...Object.fromEntries(Object.entries(state.priv?.data || {}).filter(([kk]) => !(k === kk && cfg[k] === undefined))), ...moved } }; }
          for (const k of ['businessProfile', 'imports']) if (q.patch.config && q.patch.config[k] === null && state.priv) delete state.priv.data[k];
        }
        state.page = { ...state.page, ...q.patch, config: migrated ? cfg : q.patch.config };
        state.last = state.page;
        return { data: state.page, error: null };
      }
      return { data: Array.isArray(state.page) ? state.page : (table === 'landing_pages' ? state.page : null), error: null };
    }
    return api;
  };
  return { from: chain, state };
}
const listDb = (db) => ({ from: (t) => { const a = db.from(t); const orig = a.limit; a.limit = () => { const p = Promise.resolve({ data: [db.state.page], error: null }); return p; }; void orig; return a; } });

describe('owner private data (before and after the landing_page_private migration)', () => {
  it('before: keys stay in config and are returned', async () => {
    const db = fakeDb({ config: { businessProfile: PROFILE, imports: IMPORTS } });
    const p = await getOwnedPage(db, 'u1', base.id);
    expect(p.config.businessProfile).toEqual(PROFILE);
    expect(p.config.imports).toEqual(IMPORTS);
  });
  it('after: keys come back from landing_page_private', async () => {
    const db = fakeDb({ config: { template: 't' }, priv: { businessProfile: PROFILE, imports: IMPORTS } });
    const p = await getOwnedPage(db, 'u1', base.id);
    expect(p.config.businessProfile).toEqual(PROFILE);
    expect(p.config.imports).toEqual(IMPORTS);
    expect(p.config.template).toBe('t');
  });
  it('list merges per row', async () => {
    const db = fakeDb({ config: {}, priv: { businessProfile: PROFILE } });
    const rows = await listPages(listDb(db), 'u1');
    expect(rows[0].config.businessProfile).toEqual(PROFILE);
  });
  it('lookup error and thrown lookup are tolerated', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const a = await getOwnedPage(fakeDb({ config: { x: 1 }, privError: { message: 'relation does not exist' } }), 'u1', base.id);
    expect(a.config.businessProfile).toBeUndefined();
    const b = await getOwnedPage(fakeDb({ config: { x: 1 }, privThrows: true }), 'u1', base.id);
    expect(b.config.businessProfile).toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
  it('save that omits the profile keeps it (after migration)', async () => {
    const db = fakeDb({ config: {}, priv: { businessProfile: PROFILE }, migrated: true });
    const saved = await updatePage(db, 'u1', base.id, { config: { template: 'n' } });
    expect(saved.config.businessProfile?.website).toBe('https://example.com');
    expect(db.state.priv.data.businessProfile).toBeTruthy();
  });
  it('save that omits the profile keeps it (before migration)', async () => {
    const db = fakeDb({ config: { businessProfile: PROFILE } });
    const saved = await updatePage(db, 'u1', base.id, { config: { template: 'n' } });
    expect(saved.config.businessProfile?.website).toBe('https://example.com');
  });
  it('explicit null removes it (sent as JSON null so the trigger deletes the stored copy)', async () => {
    const db = fakeDb({ config: {}, priv: { businessProfile: PROFILE }, migrated: true });
    const saved = await updatePage(db, 'u1', base.id, { config: { template: 'n', businessProfile: null } });
    expect(saved.config.businessProfile).toBeUndefined();
    expect(db.state.priv.data.businessProfile).toBeUndefined();
  });
  it('withPrivateData: config copy wins over table copy', async () => {
    const db = fakeDb({ config: {}, priv: { businessProfile: { revision: 1 } } });
    const r = await withPrivateData(db, 'u1', { ...base, config: { businessProfile: PROFILE } });
    expect(r.config.businessProfile).toEqual(PROFILE);
  });
  it('public output never contains the keys', () => {
    const pub = publicRow({ ...base, config: { businessProfile: PROFILE, imports: IMPORTS, template: 't' } });
    expect(pub.config).toEqual({ template: 't' });
  });
});
