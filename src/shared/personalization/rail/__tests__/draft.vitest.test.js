// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { readDraft, writeDraft, defaultDraft } from '../personalizeDraft.js';

describe('draft round trip', () => {
  beforeEach(() => localStorage.clear());
  it('keeps the divider position and the approval; the view starts on After', () => {
    writeDraft({ ...defaultDraft(), view: 'before', splitPos: 30, approved: true, approvedSnapshot: 'abc' });
    const back = readDraft();
    expect(back).toMatchObject({ splitPos: 30, approved: true, approvedSnapshot: 'abc', view: 'after' });
  });
  it('ignores junk', () => {
    localStorage.setItem(Object.keys(localStorage)[0] || 'x', '');
    writeDraft({ ...defaultDraft(), splitPos: 999, approved: true, approvedSnapshot: 5 });
    const back = readDraft();
    expect(back.splitPos).toBe(95);
    expect(back.approved).toBe(false);
  });
  it('keeps website photos but drops unsafe or oversized ones', () => {
    writeDraft({ ...defaultDraft(), brand: { logo: '', accent: '', palette: [], photos: [{ url: 'https://a.test/1.jpg', kind: 'photo' }, { url: 'http://a.test/2.jpg', kind: 'photo' }, { url: `https://a.test/${'x'.repeat(700)}`, kind: 'photo' }] } });
    expect(readDraft().brand.photos).toEqual([{ url: 'https://a.test/1.jpg', kind: 'photo' }]);
  });
});
