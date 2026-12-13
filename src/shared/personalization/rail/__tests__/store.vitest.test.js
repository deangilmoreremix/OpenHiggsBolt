import { describe, it, expect } from 'vitest';
import { createPersonalizeStore } from '../personalizeStore.js';

const fresh = () => createPersonalizeStore({ load: () => ({ inputs: { firstName: 'Alex', company: 'Acme Co', title: 'Founder', painPoint: 'Cut your editing time in half' }, sample: true, brand: {}, website: '', enabled: null, view: 'after', splitPos: 50, approved: false, approvedSnapshot: '' }), save: () => {} });

describe('first real input', () => {
  it('starts from a blank form instead of mixing with the sample data', () => {
    const s = fresh();
    s.setInput('firstName', 'Dana');
    expect(s.get().inputs).toEqual({ firstName: 'Dana', company: '', title: '', painPoint: '' });
  });
  it('also when opening the panel already switched the preview on', () => {
    const s = fresh();
    s.enable();
    s.setInput('firstName', 'Dana');
    expect(s.get().inputs.company).toBe('');
  });
  it('keeps what the visitor typed afterwards', () => {
    const s = fresh();
    s.setInput('firstName', 'Dana');
    s.setInput('company', 'Globex');
    expect(s.get().inputs).toMatchObject({ firstName: 'Dana', company: 'Globex' });
  });
  it('auto-fill also starts blank, and Use sample data still fills the sample', () => {
    const s = fresh();
    s.applyBrand({ company: 'Globex', logo: '', accent: '', palette: [] });
    expect(s.get().inputs).toMatchObject({ firstName: '', company: 'Globex' });
    s.useSample();
    expect(s.get().inputs.company).toBe('Acme Co');
  });
});

describe('sample provenance and lookups', () => {
  it('keeps details the visitor typed even when they equal the sample values', () => {
    const s = fresh();
    for (const [k, v] of Object.entries({ firstName: 'Alex', company: 'Acme Co', title: 'Founder', painPoint: 'Cut your editing time in half' })) s.setInput(k, v);
    s.setInput('company', 'Acme Co 2');
    expect(s.get().inputs).toMatchObject({ firstName: 'Alex', title: 'Founder', painPoint: 'Cut your editing time in half', company: 'Acme Co 2' });
  });
  it('only the newest lookup is current, and Clear or sample data cancel a pending one', () => {
    const s = fresh();
    const a = s.beginLookup();
    const b = s.beginLookup();
    expect(s.isCurrentLookup(a)).toBe(false);
    expect(s.isCurrentLookup(b)).toBe(true);
    s.clear();
    expect(s.isCurrentLookup(b)).toBe(false);
    const c = s.beginLookup();
    s.useSample();
    expect(s.isCurrentLookup(c)).toBe(false);
  });
});


describe('website lookups in flight', () => {
  it('are dropped when the website changes, but not by a write that changes nothing', () => {
    const s = fresh();
    s.setWebsite('acme.com');
    const token = s.beginLookup();
    s.setWebsite('acme.com');
    expect(s.isCurrentLookup(token)).toBe(true);
    s.setWebsite('globex.com');
    expect(s.isCurrentLookup(token)).toBe(false);
  });
});
