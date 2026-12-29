// The compact hero buttons of the story designs must still be a tap target of at least 44px on a phone (found at 390px in the featured-item browser check: they were 40px).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const dir = path.join(__dirname, '../../../styles/landing-pages/puck');
describe('story design hero buttons', () => {
  it('every design rule that sets the hero button height sets at least 44px', () => {
    const rules = [];
    fs.readdirSync(dir).filter((f) => f.endsWith('.css')).forEach((f) => {
      const css = fs.readFileSync(path.join(dir, f), 'utf8');
      for (const m of css.matchAll(/\.pk-hero--story \.pk-actions \.pk-btn \{([^}]*)\}/g)) { const h = m[1].match(/min-height:\s*(\d+)px/); if (h) rules.push({ f, h: Number(h[1]) }); }
    });
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.filter((r) => r.h < 44)).toEqual([]);
  });
});

describe('tap-target floor for every design', () => {
  it('puck-pages.css lifts buttons and text boxes of every design to at least 36px', () => {
    const css = fs.readFileSync(path.join(__dirname, '../../../styles/landing-pages/puck-pages.css'), 'utf8');
    expect(css).toMatch(/\.pk-page :is\(input:not[^{]*select, textarea, \.pk-btn\) \{ min-height: 36px !important; \}/);
  });
});
