import { describe, expect, it } from 'vitest';
import { galleryCaptions } from '../lib/buildFilm';
import { CROP_TEXTURES, textureOverrides } from '../demosrc/_fixtures/liveTexture';

describe('people gallery captions (D2: no named people)', () => {
  // The alts connections.com's asset finder returned on the production run.
  const assets = [
    { url: 'u/1', category: 'person', alt: 'Ivan-headshot' },
    { url: 'u/2', category: 'person', alt: 'Olivia headshot' },
    { url: 'u/3', category: 'person', alt: 'david' },
    { url: 'u/4', category: 'brand', alt: 'Help Desk Support' },
    { url: 'u/5', category: 'service', alt: 'wwd-video-thumb' },
    { url: 'u/6', category: 'completed_work', alt: 'darren' },
    { url: 'u/7', category: 'brand', alt: 'Jane Smith' },
  ];
  const sections = ['Identify & Secure', 'Initiate & Relieve', 'Assess & Lead'];

  it('never shows a name or a file name; a picture keeps its alt only when the alt says what it shows', () => {
    const caps = galleryCaptions(['u/3', 'u/4', 'u/1', 'u/5', 'u/6', 'u/7', 'u/2'], assets, sections);
    expect(caps[1]).toBe('Help Desk Support');
    for (const c of caps) expect(c).not.toMatch(/david|ivan|olivia|darren|jane|headshot|thumb/i);
    expect(caps.filter((c) => sections.includes(c))).toEqual(['Identify & Secure', 'Initiate & Relieve', 'Assess & Lead', 'Identify & Secure', 'Initiate & Relieve', 'Assess & Lead']);
  });

  it('captions follow the pictures actually shown, not the order the finder returned them in', () => {
    expect(galleryCaptions(['u/4'], assets, sections)).toEqual(['Help Desk Support']);
    expect(galleryCaptions(['crop/1'], assets, [])).toEqual(['']);
  });
});

describe('card slots of a clip with fewer pictures than slots', () => {
  const slotOrder = CROP_TEXTURES.map((f) => Number(/card(\d+)/.exec(f)![1])).sort((a, b) => a - b).map((k) => `card${k}.png`);

  it('neighbouring cards never show the same picture (card3 and card4 did with three crops)', () => {
    for (const n of [2, 3, 4, 5, 7]) {
      const crops = Array.from({ length: n }, (_, i) => `https://x/c${i}.jpg`);
      const o = textureOverrides([], crops);
      const seq = slotOrder.map((f) => o[f]);
      for (let i = 1; i < seq.length; i++) expect(seq[i], `${n} crops, ${slotOrder[i]}`).not.toBe(seq[i - 1]);
      expect(o['card4.png']).toBe(crops[0]);
      expect(new Set(seq).size).toBe(Math.min(n, seq.length));
    }
  });
});
