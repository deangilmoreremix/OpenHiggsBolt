import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { generationScope, newBatch, restartItems, setStep, everyoneCostText, lipsyncRebuildPlan, carryVariants, windowChanged, droppedClips } from '@vo/lib/outreach/batchRun.js';
import { lipsyncContacts, introSeconds, paidJobCount, clipKey, everyoneLipsyncUpperBound } from '@vo/lib/outreach/lipsync.js';
import { siteKey } from '@vo/lib/outreach/draft.js';
import { retryAllPlan, retryAllCostMessage, failedProspects, lipsyncPayIds } from '@vo/lib/outreach/prospectRetry.js';

// SYNTHETIC contacts. Nothing here calls a service.
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, firstName: `P${i}`, company: `Co${i}`, website: `https://co${i}.test` }));
const studio = fs.readFileSync(new URL('../../../apps/video-outreach/src/components/OutreachStudio.js', import.meta.url), 'utf8');

describe('gap 2: "Try all the failed ones again" retries only the failed prospects', () => {
  const draft = {
    kind: 'greeting', greeting: 'Hi {{firstName}}', voice: { lipsync: true }, background: { mode: 'website' }, contacts: people(6),
    siteErrors: { [siteKey('https://co1.test')]: 'blocked' }, voiceErrors: { c3: 'no speech' }, campaign: { links: [{ contactId: 'c4', name: 'P4', lipsyncError: 'timeout' }] },
  };
  it('plans exactly the failed prospects, not everyone', () => {
    const all = retryAllPlan(draft);
    expect(failedProspects(draft).map((f) => f.contactId).sort()).toEqual(['c1', 'c3', 'c4']);
    expect(all.only.sort()).toEqual(['c1', 'c3', 'c4']);
    expect(all.lipsync).toBe(true);
    expect(retryAllPlan({ ...draft, siteErrors: {}, voiceErrors: {}, campaign: { links: [] } })).toBeNull();
  });
  it('a retry list is a "only" scope: the other prospects are skipped ("kept as it was"), never regenerated', () => {
    const only = retryAllPlan(draft).only;
    const scope = generationScope({ contacts: draft.contacts, review: null, only });
    expect(scope.mode).toBe('only'); expect(scope.ids.sort()).toEqual(['c1', 'c3', 'c4']);
    expect(scope.skipped.map((s) => s.id).sort()).toEqual(['c0', 'c2', 'c5']);
  });
  it('restarting those rows leaves every other row exactly as it was (no reset to waiting)', () => {
    let b = newBatch({ id: 'r1', scope: generationScope({ contacts: draft.contacts, review: null, only: null }), contacts: draft.contacts, flags: { site: true, voice: true, lipsync: true } });
    for (const c of draft.contacts) for (const k of ['site', 'voice', 'lipsync', 'thumb']) b = setStep(b, c.id, k, 'done');
    b = setStep(b, 'c3', 'voice', 'failed', 'no speech');
    const next = restartItems(b, retryAllPlan(draft).only, { site: true, voice: true, lipsync: true });
    for (const id of ['c0', 'c2', 'c5']) expect(next.items.find((i) => i.id === id)).toEqual(b.items.find((i) => i.id === id));
    for (const id of ['c1', 'c3', 'c4']) expect(Object.values(next.items.find((i) => i.id === id).steps)).toContain('wait');
  });
  it('asks once, in words, before any paid request, and stays silent when all is saved or free', () => {
    const { plans } = retryAllPlan(draft);
    const msg = retryAllCostMessage(plans, { c1: { voiceCached: true, lipsyncCached: true }, c3: { voiceCached: false, lipsyncCached: false }, c4: { voiceCached: true, lipsyncCached: false } });
    expect(msg).toMatch(/^Try 3 failed prospects again\?/); expect(msg).toMatch(/up to 1 paid speech request/); expect(msg).toMatch(/up to 2 paid lip-sync video requests/); expect(msg).toMatch(/Nobody else is charged or changed/);
    const free = Object.fromEntries(plans.map((p) => [p.contactId, { voiceCached: true, lipsyncCached: true }]));
    expect(retryAllCostMessage(plans, free)).toBeNull();
    expect(retryAllCostMessage(plans, { c3: { voiceCached: false } }, { localVoice: true })).toMatch(/lip-sync/); // local voice is free; lip-sync still paid
  });
  it('the studio button goes through the failed-only path, not a whole-campaign run', () => {
    const m = studio.match(/again\.setAttribute\('data-outreach-retry-failed', ''\);[\s\S]{0,300}/);
    expect(m).toBeTruthy();
    expect(m[0]).toMatch(/retryFailedProspects\(\)/);
    expect(m[0]).not.toMatch(/only: null/);
    expect(studio).toMatch(/generateCampaign\(\{ confirmed: true, only: all\.only, payLipsync: all\.lipsyncIds }\)/);
  });
});

describe('gap 2b: the paid lip-sync of "Try all the failed ones again" is authorized per prospect, for exactly what the question quoted', () => {
  // c0: only its website failed, its greeting is saved but its lip-sync clip is not. c1: its lip-sync failed (paid retry).
  const draft = {
    kind: 'greeting', greeting: 'Hi {{firstName}}', voice: { lipsync: true, fallbackDuration: 1 }, background: { mode: 'website' }, contacts: people(3),
    video: { url: 'https://cdn.test/v.mp4', duration: 20 },
    siteErrors: { [siteKey('https://co0.test')]: 'blocked' }, campaign: { links: [{ contactId: 'c1', name: 'P1', lipsyncError: 'timeout' }] },
  };
  const variants = { c0: { url: 'a0', duration: 1.6 }, c1: { url: 'a1', duration: 1.6 }, c2: { url: 'a2', duration: 1.6 } };
  it('the question quotes one lip-sync request and no more than one is made', async () => {
    const all = retryAllPlan(draft);
    expect(all.plans.map((p) => [p.contactId, p.lipsync])).toEqual([['c0', false], ['c1', true]]);
    const cache = { [clipKey(draft.video.url, introSeconds(draft, variants), 'a2')]: 'https://m.test/saved2.mp4' };
    const states = { c0: { voiceCached: true, lipsyncCached: false }, c1: { voiceCached: true, lipsyncCached: false } };
    expect(retryAllCostMessage(all.plans, states)).toMatch(/up to 1 paid lip-sync video request /);
    const asked = [];
    const res = await lipsyncContacts({
      draft, variants, cache: { ...cache }, only: lipsyncPayIds({ mode: 'only', ids: all.only }, all.lipsyncIds), upload: async (f) => `up/${f.name}`,
      lipSync: async ({ audio_url }) => { asked.push(audio_url); return { url: `https://m.test/${asked.length}.mp4` }; },
      deps: { cutIntro: async () => new Blob(['v']), padAudio: async () => new Blob(['a']), copyClip: async (u) => u },
    });
    expect(asked.length).toBeLessThanOrEqual(1);
    expect(res.paid).toBeLessThanOrEqual(1);
    // control: authorizing every id of the retry (the old behaviour) makes two requests while the question quoted one
    const wide = [];
    await lipsyncContacts({
      draft, variants, cache: { ...cache }, only: all.only, upload: async (f) => `up/${f.name}`,
      lipSync: async ({ audio_url }) => { wide.push(audio_url); return { url: `https://m.test/w${wide.length}.mp4` }; },
      deps: { cutIntro: async () => new Blob(['v']), padAudio: async () => new Blob(['a']), copyClip: async (u) => u },
    });
    expect(wide.length).toBe(2);
  });
  it('who may be charged: everyone in a whole run, only the ids whose plan says lip-sync in a subset run, nobody when none', () => {
    expect(lipsyncPayIds({ mode: 'all', ids: ['c0', 'c1'] }, [])).toBeNull();
    expect(lipsyncPayIds({ mode: 'only', ids: ['c0', 'c1'] }, ['c1'])).toEqual(['c1']);
    expect(lipsyncPayIds({ mode: 'only', ids: ['c0', 'c1'] }, ['c9'])).toEqual([]);
    expect(lipsyncPayIds({ mode: 'only', ids: ['c0'] }, true)).toEqual(['c0']);
    expect(lipsyncPayIds({ mode: 'only', ids: ['c0'] }, false)).toEqual([]);
  });
  it('the studio passes the per-prospect list, and asks the cost before "Publish again" of the name-clip panel', () => {
    expect(studio).toMatch(/payLipsync: all\.lipsyncIds/);
    expect(studio).toMatch(/lipsyncPayIds\(scope, payLipsync\)/);
    expect(studio).toMatch(/publish: async \(\) => \{[^}]*everyoneCostText/);
  });
});

describe('gap 4: a changed lip-sync window is detected, explained in words, and can be remade or regenerated for everyone', () => {
  const draft = { video: { url: 'https://cdn.test/v.mp4', duration: 20 }, voice: { lipsync: true, fallbackDuration: 1 }, contacts: people(4) };
  const published = { c0: { url: 'a0', duration: 1.5 }, c1: { url: 'a1', duration: 1.6 }, c2: { url: 'a2', duration: 1.6 }, c3: { url: 'a3', duration: 1.4 } };
  it('a regenerated greeting that is longer than the rest changes the shared window for every other prospect', () => {
    const only = new Set(['c0']);
    const variants = carryVariants({ contacts: draft.contacts, onlyIds: only, variants: { c0: { url: 'a0-new', duration: 4 } }, previous: published });
    const oldSeconds = introSeconds(draft, published); const newSeconds = introSeconds(draft, variants);
    expect(windowChanged(oldSeconds, newSeconds)).toBe(true);
    // the other prospects' published clips (cut for the old window) are not in the cache for the new window
    const cache = Object.fromEntries(Object.entries(published).map(([id, v]) => [clipKey(draft.video.url, oldSeconds, v.url), `clip-${id}`]));
    const jobs = paidJobCount(draft, variants, cache);
    expect(jobs).toBe(4);
    const plan = lipsyncRebuildPlan({ onlyIds: only, publishedSeconds: oldSeconds, seconds: newSeconds, jobs, others: 3 });
    expect(plan.needed).toBe(true);
    expect(plan.text).toMatch(/longer than the others/); expect(plan.text).toMatch(/3 other prospects/); expect(plan.text).toMatch(/4 paid lip-sync video requests/); expect(plan.text).toMatch(/Nobody.s greeting is voiced again/);
  });
  it('same window, a full run, or an unknown published window needs no rebuild', () => {
    expect(lipsyncRebuildPlan({ onlyIds: new Set(['c0']), publishedSeconds: 2.0, seconds: 2.0, jobs: 0, others: 3 }).needed).toBe(false);
    expect(lipsyncRebuildPlan({ onlyIds: null, publishedSeconds: 2.0, seconds: 5, jobs: 3, others: 3 }).needed).toBe(false);
    expect(lipsyncRebuildPlan({ onlyIds: new Set(['c0']), publishedSeconds: 0, seconds: 5, jobs: 3, others: 3 }).needed).toBe(false);
  });
  it('the rebuild really does remake every prospect\u2019s clip at the new window with the existing lipsync.js, one paid request per distinct greeting, and none when saved', async () => {
    const only = new Set(['c0']);
    const variants = carryVariants({ contacts: draft.contacts, onlyIds: only, variants: { c0: { url: 'a0-new', duration: 4 } }, previous: published });
    const asked = []; const cache = {};
    const run = () => lipsyncContacts({
      draft, variants, cache, only: null, upload: async (f) => `up/${f.name}`, lipSync: async ({ audio_url }) => { asked.push(audio_url); return { url: `https://m.test/${asked.length}.mp4` }; },
      deps: { cutIntro: async () => new Blob(['v']), padAudio: async () => new Blob(['a']), copyClip: async (u) => u },
    });
    const res = await run();
    expect(asked).toHaveLength(4); expect(Object.keys(res.clips).sort()).toEqual(['c0', 'c1', 'c2', 'c3']); expect(res.seconds).toBe(introSeconds(draft, variants));
    expect(droppedClips({ contacts: draft.contacts, onlyIds: only, links: draft.contacts.map((c) => ({ contactId: c.id, lipsynced: true })), clips: res.clips })).toEqual([]);
    await run(); expect(asked).toHaveLength(4); // saved clips are reused: no second paid request
  });
  it('Regenerate everyone never under-counts: greetings not voiced yet can lengthen the window and invalidate saved clips', () => {
    const draft = { video: { url: 'v.mp4', duration: 20 }, voice: { lipsync: true } };
    const known = { c0: { url: 'a0', duration: 1.6 }, c1: { url: 'a1', duration: 1.6 } };
    const cache = {}; const sec = introSeconds(draft, known);
    for (const v of Object.values(known)) cache[clipKey('v.mp4', sec, v.url)] = 'https://m.test/clip.mp4';
    // every saved clip is reusable only while no new, longer greeting is added
    expect(paidJobCount(draft, known, cache)).toBe(0);
    expect(everyoneLipsyncUpperBound(draft, known, cache, 0)).toBe(0);
    // one greeting still to be voiced (it may be 4 s long): the two saved clips may need remaking too, so 2 + 1
    expect(everyoneLipsyncUpperBound(draft, known, cache, 1)).toBe(3);
  });
  it('the studio estimate uses that upper bound', () => {
    expect(studio).toMatch(/everyoneLipsyncUpperBound\(draft, known, draft\.lipsyncCache \|\| \{\}, lines\.size\)/);
  });
  it('the cost of Regenerate everyone is shown in words, free when all is saved', () => {
    expect(everyoneCostText({ prospects: 60, speech: 3, lipsync: 40 })).toMatch(/Regenerate all 60 prospects\? This makes up to 3 paid speech requests on your MuAPI key and up to 40 paid lip-sync video requests/);
    expect(everyoneCostText({ prospects: 1, speech: 0, lipsync: 0 })).toMatch(/Nothing paid is needed/);
    expect(everyoneCostText({ prospects: 5, speech: 5, lipsync: 0, localVoice: true })).toMatch(/Nothing paid is needed/);
  });
  it('the studio no longer ends a single-prospect run on these cases with only a notice: it offers Regenerate everyone and asks before the rebuild', () => {
    expect(studio).toMatch(/data-outreach-regenerate-everyone/);
    expect((studio.match(/await offerRegenerateEveryone\(/g) || []).length).toBe(3); // old snapshot, window declined, dropped clips
    expect(studio).toMatch(/lipsyncRebuildPlan\(/);
    expect(studio).toMatch(/only: onlyIds && !rebuildAll/);
  });
});
