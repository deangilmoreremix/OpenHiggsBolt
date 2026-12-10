import { describe, expect, it } from 'vitest';
import { NAV_ITEMS } from '../components/landing/landingData';

describe('landing header menu', () => {
  it('links to the public studio guides, right after How to create', () => {
    const labels = NAV_ITEMS.map((item) => item.label);
    const guides = NAV_ITEMS.find((item) => item.label === 'Studio guides');
    expect(guides?.href).toBe('/studios');
    expect(labels.indexOf('Studio guides')).toBe(labels.indexOf('How to create') + 1);
  });

  it('keeps every item unique so the menu keys stay stable', () => {
    const hrefs = NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
