import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NAV_ITEMS } from '../components/landing/landingData';

describe('landing header menu', () => {
  it('links to the public studio guides, right after How to create', () => {
    const labels = NAV_ITEMS.map((item) => item.label);
    const guides = NAV_ITEMS.find((item) => item.label === 'Studio guides');
    expect(guides?.href).toBe('/studios');
    expect(labels.indexOf('Studio guides')).toBe(labels.indexOf('How to create') + 1);
  });

  it('has its own White Label link in the header', () => {
    const item = NAV_ITEMS.find((i) => i.label === 'White Label');
    expect(item?.href).toBe('/white-label');
  });

  it('keeps every item unique so the menu keys stay stable', () => {
    const hrefs = NAV_ITEMS.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});

describe('mobile section row', () => {
  const nav = readFileSync(new URL('../components/landing/LandingNav.tsx', import.meta.url), 'utf8');
  const mobile = nav.slice(nav.indexOf('aria-label="Section navigation"'));

  it('scrolls sideways instead of centring a row that is wider than the screen', () => {
    const ul = mobile.match(/<ul className="([^"]+)"/)?.[1] ?? '';
    expect(ul).toContain('overflow-x-auto');
    expect(ul).not.toContain('justify-center');
  });

  it('keeps each link on one line and its full width', () => {
    const items = mobile.match(/<li [^>]*className="([^"]+)"/g) ?? [];
    expect(items.length).toBeGreaterThanOrEqual(2);
    for (const li of items) {
      expect(li).toContain('shrink-0');
      expect(li).toContain('whitespace-nowrap');
    }
  });
});
