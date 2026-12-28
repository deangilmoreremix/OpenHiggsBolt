// apps/video-outreach/src/lib/outreach/review/savedBusiness.js
//
// "Research once": a prospect whose website already has a saved business profile uses it instead of being read again.
//
// The host page (src/apps/video-outreach/VideoOutreachStudio.tsx) exposes two read-only getters for the SIGNED-IN user:
//   window.__ovSavedBusinesses()          -> every saved business this user may reuse
//   window.__ovSavedBusiness(website)     -> the one for a website, or null
// The studio is an iframe of the same origin, so they are reached on the iframe's own window or its parent. Nothing here writes to them, and
// nothing is cached across accounts: every lookup asks the host again, and the host answers only for the current user. A profile saved on
// this device before owners were recorded ("deviceLocal") could belong to someone else who used this browser, so it is never used silently.
//
// What the host can hand over is the business identity and brand (name, phone, email, industry, colours, logo, tagline) and the offers the owner
// approved. That is a quick-depth profile: it satisfies a Quick request and never a deeper one, which still reads the site.
import { emptyProfile, sourced, safeUrl, hostOf, PROFILE_SCHEMA } from '../research/profile.js';

const METHOD = 'saved-profile';

/** The host getter, from this window or its parent; null when there is none. */
export function hostGetters(win = globalThis.window) {
  const pick = (w) => { try { return w && typeof w.__ovSavedBusiness === 'function' ? { one: w.__ovSavedBusiness.bind(w), all: typeof w.__ovSavedBusinesses === 'function' ? w.__ovSavedBusinesses.bind(w) : null } : null; } catch { return null; } };
  let parent = null; try { parent = win?.parent && win.parent !== win ? win.parent : null; } catch { parent = null; }
  return pick(win) || pick(parent);
}

/** A business context from the host -> a stored-result entry the research runner can use. Null when it must not be used. */
export function entryFromContext(ctx, { allowDeviceLocal = false } = {}) {
  if (!ctx || typeof ctx !== 'object') return null;
  if (ctx.deviceLocal && !allowDeviceLocal) return null;
  const website = safeUrl(ctx.website);
  if (!website || !hostOf(website)) return null;
  const at = ctx.savedAt && Number.isFinite(Date.parse(ctx.savedAt)) ? new Date(ctx.savedAt).toISOString() : null;
  // The host reports only an age phrase, not a date; without a date the entry cannot be judged fresh, so it is not used.
  if (!at) return null;
  const f = ctx.fields || {};
  const p = emptyProfile(website);
  const mk = (value) => sourced(value, { sourceUrl: website, method: METHOD, discoveredAt: at });
  p.businessName = mk(f.my_company);
  if (f.my_phone) p.contacts.push(mk({ kind: 'phone', value: f.my_phone }));
  if (f.my_email) p.contacts.push(mk({ kind: 'email', value: f.my_email }));
  for (const c of ctx.brand?.colors || []) { const x = mk(c); if (x) p.brand.colors.push(x); }
  if (ctx.brand?.logoUrl && safeUrl(ctx.brand.logoUrl)) { const x = mk(ctx.brand.logoUrl); if (x) p.brand.logos.push(x); }
  if (ctx.brand?.tagline) { const x = mk(ctx.brand.tagline); if (x) p.brand.messaging.push(x); }
  p.contacts = p.contacts.filter(Boolean);
  if (!p.businessName && !p.contacts.length && !p.brand.colors.length && !p.brand.logos.length) return null;
  p.coverage = { visited: [website], skipped: [], incomplete: true, known: false };
  return { schema: PROFILE_SCHEMA, website, depth: 'quick', categories: [], fetchedAt: at, profile: p, degraded: '', fromSavedProfile: true, stale: !!ctx.stale };
}

/**
 * Wrap the research store so a saved business answers when nothing fresher is stored. Same get/set/delete/keys/clear shape as the store.
 * `lookup(identity)` returns the host context for that business (or null); it is called on every get, so a different signed-in user never sees
 * the previous user's profile.
 */
export function withSavedBusinesses(store, lookup) {
  const fromSaved = (identity) => { try { return entryFromContext(lookup(identity)); } catch { return null; } };
  return {
    ...store,
    get(key) {
      const own = store.get(key); const saved = fromSaved(key);
      if (!saved) return own;
      if (!own) return saved;
      // Keep the researched result unless the saved profile is newer and at least as deep.
      return Date.parse(saved.fetchedAt) > Date.parse(own.fetchedAt) && own.depth === 'quick' ? saved : own;
    },
  };
}

/** Which prospects have a usable saved business: { [contactId]: { host, fresh } }. For the "Saved profile" chips. */
export function savedFor(contacts, lookup) {
  const out = {};
  for (const c of contacts || []) {
    const host = hostOf(c?.website); if (!host) continue;
    let ctx = null; try { ctx = lookup(host); } catch { ctx = null; }
    const e = entryFromContext(ctx); if (e) out[String(c.id)] = { host, stale: e.stale };
  }
  return out;
}
