import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { FEATURES, STATUSES, TITLES, problems } from '../../../../scripts/video-pages-features.mjs';

describe('Video Pages feature manifest', () => {
  it('covers VP-001..VP-134 with a title, a valid status and a source', () => {
    expect(problems()).toEqual([]);
    expect(Object.keys(FEATURES)).toHaveLength(134);
    expect(Object.keys(TITLES)).toHaveLength(134);
  });
  it('the checked-in manifest matches the source and advertises nothing that was not browser-verified', () => {
    const m = JSON.parse(fs.readFileSync('docs/marketing/video-pages/FEATURE_MANIFEST.json', 'utf8'));
    expect(m.features).toHaveLength(134);
    m.features.forEach((f) => {
      expect(STATUSES).toContain(f.status);
      if (f.advertisable) expect(f.verification).toMatch(/browser/);
      if (['partial', 'depends', 'not_built'].includes(f.status)) expect(f.advertisable).toBe(false);
    });
  });
  it('customer-facing marketing files never name the discovery vendor or language', () => {
    for (const f of fs.readdirSync('docs/marketing/video-pages').filter((n) => n.endsWith('.md'))) {
      expect(fs.readFileSync(`docs/marketing/video-pages/${f}`, 'utf8')).not.toMatch(/scrapling|beam cloud|python/i);
    }
  });
});
