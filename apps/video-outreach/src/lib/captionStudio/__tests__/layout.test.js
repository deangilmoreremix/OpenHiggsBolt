import { describe, it, expect } from 'vitest';
import { layoutCaptionFrame, layoutWords, activePageAt, fitToMaxLines, MIN_FONT_PCT } from '../layout.js';

const tok = (...t) => t.map((text, i) => ({ text, fromMs: i * 400, toMs: i * 400 + 400 }));
const meas = (t) => t.length * 10;
const pageOf = (tokens) => ({ startMs: 0, durationMs: tokens.length * 400, tokens });

describe('caption layout: maxLines', () => {
  const frameAt = (ms, st = {}, W = 1000, H = 1000, tokens = tok('hello', 'brave', 'new', 'world')) =>
    layoutCaptionFrame({ page: pageOf(tokens), style: { fontSize: 6, ...st }, ms, width: W, height: H, measure: meas });
  const lineCount = (fr) => new Set(fr.words.map((w) => Math.round(w.cy))).size;

  it('is unchanged when no line limit is set', () => {
    const f = frameAt(500, { fontSize: 20 }, 150, 1000);
    expect(f.fontPx).toBe(200);
    expect(f.requestedPx).toBe(200);
    expect(f.regrouped).toBeUndefined();
  });
  it('shrinks until the page fits the line limit and never goes under the floor', () => {
    const capped = frameAt(500, { fontSize: 20, maxLines: 1 }, 150, 1000);
    expect(capped.fontPx).toBeLessThan(capped.requestedPx);
    expect(capped.fontPx).toBeGreaterThanOrEqual((MIN_FONT_PCT / 100) * 1000 - 1e-6);
    expect(lineCount(capped)).toBe(1);
    expect(frameAt(500, { fontSize: 20, maxLines: 6 }, 150, 1000).fontPx).toBeGreaterThanOrEqual(capped.fontPx);
  });
  it('shows the page piece by piece when even the floor cannot meet the limit, dropping no words', () => {
    const long = tok('alpha1', 'bravo2', 'charl3', 'delta4', 'echo55', 'fox666', 'golf77', 'hotel8');
    const at = (ms) => frameAt(ms, { maxLines: 1 }, 200, 1000, long);
    const first = at(100), last = at(3000);
    expect(first.regrouped.pieces).toBeGreaterThan(1);
    expect(first.regrouped.piece).toBe(0);
    expect(last.regrouped.piece).toBe(first.regrouped.pieces - 1);
    const seen = new Set();
    for (let ms = 0; ms < 3200; ms += 100) at(ms).words.forEach((w) => seen.add(w.text));
    expect([...seen].sort()).toEqual(long.map((t) => t.text).sort());
    expect(frameAt(100, { maxLines: 1 }, 400, 1000, tok('hi')).regrouped).toBeUndefined();
  });
  it('fitToMaxLines and layoutWords agree when the text already fits', () => {
    const t = tok('a', 'b');
    const r = fitToMaxLines(t, meas, 1000, false, 60, 1000, 2);
    expect(r.fontPx).toBe(60);
    expect(r.layout.lines.length).toBe(layoutWords(t, meas, 1000, false).lines.length);
    expect(activePageAt([pageOf(t)], 100)).not.toBeNull();
  });
});
