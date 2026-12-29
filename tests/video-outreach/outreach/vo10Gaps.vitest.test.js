import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { generationScope, newBatch, restartItems, setStep } from '@vo/lib/outreach/batchRun.js';
import { siteKey } from '@vo/lib/outreach/draft.js';
import { retryAllPlan, retryAllCostMessage, failedProspects } from '@vo/lib/outreach/prospectRetry.js';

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
    expect(studio).toMatch(/generateCampaign\(\{ confirmed: true, only: all\.only, payLipsync: all\.lipsync \}\)/);
  });
});
