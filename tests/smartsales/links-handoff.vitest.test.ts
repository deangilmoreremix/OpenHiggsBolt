// @vitest-environment jsdom
/**
 * The links between SmartSales AI and the studios around it (ported from the reference): the URL contract, target extraction (never invents
 * an id) and the approved-pitch hand-off's single-use semantics. The router is now the Next route /studio/smartsales.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { practiceTargetFor, leadPracticeParams, videoPracticeParams, videoPracticeProfile, openLeadPractice, openVideoPractice, smartsalesHref } from '@/src/lib/smartsalesLinks.js';
import { savePitch, peekPitch, takePitch, clearPitch, subscribe, MAX_PITCH_LENGTH } from '@/src/lib/smartsalesHandoff.js';
import { practiceContext, withContext } from '@/src/lib/smartsalesContext';

const flush = async (n = 5) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('Lead Finder -> SmartSales AI', () => {
  it('takes the record id and business name without inventing either', () => {
    expect(practiceTargetFor({ id: 'lead_7', business: { name: 'Northwind Dental' } })).toEqual({ id: 'lead_7', name: 'Northwind Dental' });
    expect(practiceTargetFor({ lead_id: 42, business: { place_id: 'pl_1', name: 'Acme' } })).toEqual({ id: '42', name: 'Acme' });
    expect(practiceTargetFor({ business: { name: 'Acme' } })).toEqual({ id: null, name: 'Acme' });
    expect(practiceTargetFor({})).toEqual({ id: null, name: null });
  });

  it('builds the documented URL params, omitting ids that do not exist', () => {
    expect(leadPracticeParams({ id: 'lead_7', business: { name: 'Northwind' } })).toEqual({
      intent: 'practice',
      source: 'leadfinder',
      businessId: 'lead_7',
      businessName: 'Northwind',
    });
    expect(leadPracticeParams({ business: { name: 'Northwind' } })).toEqual({
      intent: 'practice',
      source: 'leadfinder',
      businessName: 'Northwind',
    });
  });

  it('builds the studio link for a lead', () => {
    expect(openLeadPractice({ id: 'lead_7', business: { name: 'Northwind Dental' } }))
      .toBe('/studio/smartsales?intent=practice&source=leadfinder&businessId=lead_7&businessName=Northwind+Dental');
  });
});

describe('personalized video -> SmartSales AI', () => {
  it('carries the profile id as both businessId and videoId, and the business name', () => {
    expect(videoPracticeParams({ id: 'prof_3', businessName: 'Northwind Dental' })).toEqual({
      intent: 'practice',
      source: 'video',
      businessId: 'prof_3',
      videoId: 'prof_3',
      businessName: 'Northwind Dental',
    });
    expect(videoPracticeParams({ businessName: 'Only a name' })).toEqual({
      intent: 'practice',
      source: 'video',
      businessName: 'Only a name',
    });
  });

  it('keeps a real business id and a real project id apart when the surface has both', () => {
    expect(videoPracticeParams({ businessId: 'client_42', videoId: 'project_9', businessName: 'Northwind Dental' })).toEqual({
      intent: 'practice',
      source: 'video',
      businessId: 'client_42',
      videoId: 'project_9',
      businessName: 'Northwind Dental',
    });
  });

  it('sends a project id without inventing a business id for it', () => {
    expect(videoPracticeParams({ videoId: 'project_9', businessName: 'Northwind Dental' })).toEqual({
      intent: 'practice',
      source: 'video',
      videoId: 'project_9',
      businessName: 'Northwind Dental',
    });
  });

  it('builds a profile from only the ids a personalized-video surface really holds', () => {
    expect(videoPracticeProfile({ clientId: 'client_42', videoId: 'project_9', businessName: 'Northwind Dental' })).toEqual({
      id: 'client_42',
      businessId: 'client_42',
      videoId: 'project_9',
      businessName: 'Northwind Dental',
    });
    // A profile id alone keeps the documented single-id contract.
    expect(videoPracticeProfile({ clientId: 'client_42', businessName: 'Northwind Dental' })).toEqual({
      id: 'client_42',
      businessId: 'client_42',
      businessName: 'Northwind Dental',
    });
    expect(videoPracticeProfile({ videoId: 'project_9', businessName: 'Northwind Dental' })).toEqual({
      videoId: 'project_9',
      businessName: 'Northwind Dental',
    });
    expect(videoPracticeProfile({ businessName: 'Only a name' })).toEqual({ businessName: 'Only a name' });
    expect(videoPracticeProfile({ clientId: ' ', videoId: '', businessName: '  ' })).toEqual({});
    expect(videoPracticeProfile()).toEqual({});
  });
});

describe('approved pitch hand-off', () => {
  const pitch = { text: 'Hi Dana, I recorded this for Northwind…', businessName: 'Northwind', score: 74 };

  it('saves, peeks and takes a pitch exactly once', () => {
    const saved = savePitch(pitch);
    expect(saved).toMatchObject({ v: 1, text: pitch.text, businessName: 'Northwind', score: 74 });
    expect(peekPitch()).toMatchObject({ text: pitch.text });
    expect(takePitch()).toMatchObject({ text: pitch.text });
    expect(peekPitch()).toBeNull();
    expect(takePitch()).toBeNull();
  });

  it('refuses empty, non-string and oversized text, and caps what it stores', () => {
    expect(savePitch({ text: '   ' })).toBeNull();
    expect(savePitch({ text: 42 })).toBeNull();
    expect(savePitch()).toBeNull();
    const long = savePitch({ text: 'x'.repeat(MAX_PITCH_LENGTH + 5000) });
    expect(long.text.length).toBe(MAX_PITCH_LENGTH);
  });

  it('treats a corrupt or foreign payload as no pitch', () => {
    localStorage.setItem('smartsales.pitch.v1', '{not json');
    expect(peekPitch()).toBeNull();
    localStorage.setItem('smartsales.pitch.v1', JSON.stringify({ v: 2, text: 'old' }));
    expect(peekPitch()).toBeNull();
    localStorage.setItem('smartsales.pitch.v1', JSON.stringify({ v: 1, text: '' }));
    expect(peekPitch()).toBeNull();
  });

  it('notifies subscribers on save and clear, and stops after unsubscribe', () => {
    const seen = [];
    const off = subscribe((p) => seen.push(p ? p.text : null));
    savePitch({ text: 'first' });
    clearPitch();
    off();
    savePitch({ text: 'ignored' });
    expect(seen).toEqual(['first', null]);
  });

  it('clamps a score into 0..100 and drops unknown provenance fields', () => {
    const saved = savePitch({ text: 'pitch', score: 140, secret: 'should not persist', sessionId: 's1' });
    expect(saved.score).toBe(100);
    expect(saved).not.toHaveProperty('secret');
    expect(JSON.parse(localStorage.getItem('smartsales.pitch.v1'))).not.toHaveProperty('secret');
  });
});

describe('video practice link', () => {
  it('builds /studio/smartsales with only the ids that exist', () => {
    expect(openVideoPractice({ id: 'prof_3', businessName: 'Acme' })).toBe('/studio/smartsales?intent=practice&source=video&businessId=prof_3&videoId=prof_3&businessName=Acme');
    expect(smartsalesHref()).toBe('/studio/smartsales');
    expect(smartsalesHref({ intent: 'practice', empty: '', nil: null })).toBe('/studio/smartsales?intent=practice');
  });
});

describe('practice context (validated again on the server)', () => {
  it('keeps only known keys, trims, stringifies numbers and caps every value at 200 characters', () => {
    expect(practiceContext({ source: ' academy ', lessonId: 'm-3', scenarioId: 12, businessName: 'x'.repeat(300), other: 'no', industryId: ['a'] }))
      .toEqual({ source: 'academy', lessonId: 'm-3', scenarioId: '12', businessName: 'x'.repeat(200) });
  });
  it('drops control characters, ignores non-objects and returns nothing without a source', () => {
    expect(practiceContext({ source: 'a\u0000b\nc' })).toEqual({ source: 'abc' });
    expect(practiceContext(null)).toEqual({});
    expect(practiceContext('x')).toEqual({});
    expect(practiceContext({ businessId: 'b' })).toEqual({});
  });
  it('does not read inherited properties and caps the total size', () => {
    expect(practiceContext(Object.create({ source: 'proto' }))).toEqual({});
    const big = practiceContext({ source: 's', businessId: 'a'.repeat(200), businessName: 'b'.repeat(200), videoId: 'c'.repeat(200), industryId: 'd'.repeat(200), objectionId: 'e'.repeat(200), lessonId: 'f'.repeat(200) });
    expect(Object.values(big).join('').length).toBeLessThanOrEqual(1000);
  });
  it('withContext appends the pairs to the sign-in URL', () => {
    expect(withContext('https://p.example/api/host/sso/exchange?token=t', { source: 'video', videoId: 'v1' })).toBe('https://p.example/api/host/sso/exchange?token=t&source=video&videoId=v1');
  });
});
