// A question the site publishes with no answer is "question found, answer needed". It is kept apart from `faqs`, never gets answer text
// from us, survives a save, and never reaches a page.
import { describe, it, expect } from 'vitest';
import { adaptWorkerProfile } from '../enhance/workerProfile.js';
import { normalizeDiscovery } from '../enhance/businessProfile.js';
import { sanitizeSavedProfile } from '../enhance/savedProfile.js';
import { approvedView } from '../enhance/approvedView.js';

const NOW = '2026-12-02T00:00:00.000Z';
const U = 'https://joes.example/faq';
const worker = {
  name: "Joe's", faqs: [{ question: 'Do you deliver?', answer: 'Within 5 miles.', source_url: U, method: 'json-ld', confidence: 0.95 }],
  unanswered_questions: [
    { question: 'Are you open Sundays?', source_url: U, method: 'json-ld', confidence: 0.95 },
    { question: '   ', source_url: U, method: 'json-ld', confidence: 0.9 },
  ],
};
const profile = () => normalizeDiscovery({ status: 'complete', jobId: 'j', result: { businessProfile: worker, discoveredAssets: [] } }, { websiteUrl: 'https://joes.example', scope: 'complete_profile', now: NOW });

describe('unanswered questions from the worker', () => {
  it('the adapter keeps them in their own list with the page they came from, and drops blank ones', () => {
    const a = adaptWorkerProfile(worker);
    expect(a.openQuestions).toEqual([expect.objectContaining({ question: 'Are you open Sundays?', sourceUrl: U, method: 'structured-data' })]);
    expect(a.faqs).toHaveLength(1);
    expect(JSON.stringify(a.openQuestions)).not.toMatch(/"a"|answer/);   // nothing to hold an answer
  });
  it('an old worker with no such key gives an empty list', () => {
    expect(adaptWorkerProfile({ name: 'x', about_text: 'about' }).openQuestions).toEqual([]);
  });
  it('the Video Pages profile lists them as open questions, never as FAQs, never approved, with provenance', () => {
    const p = profile();
    expect(p.faqs.map((f) => f.q)).toEqual(['Do you deliver?']);
    expect(p.openQuestions).toHaveLength(1);
    expect(p.openQuestions[0]).toMatchObject({ question: 'Are you open Sundays?', approved: false });
    expect(p.openQuestions[0].provenance.sourceUrl).toBe(U);
    expect(p.openQuestions[0]).not.toHaveProperty('answer');
    expect(p.openQuestions[0]).not.toHaveProperty('a');
  });
  it('they survive a save and reload, still without an answer and still unapproved', () => {
    const saved = sanitizeSavedProfile(JSON.parse(JSON.stringify(profile())));
    expect(saved.openQuestions).toHaveLength(1);
    expect(saved.openQuestions[0]).toMatchObject({ question: 'Are you open Sundays?', approved: false });
    expect(saved.openQuestions[0]).not.toHaveProperty('answer');
    const forged = JSON.parse(JSON.stringify(profile())); forged.openQuestions[0].approved = true;
    expect(sanitizeSavedProfile(forged).openQuestions[0].approved).toBe(false);
  });
  it('they never reach a page: the approved view drops them even if everything else is ticked', () => {
    expect(approvedView(profile()).openQuestions).toEqual([]);
  });
});
