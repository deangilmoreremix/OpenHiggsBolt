// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { createOverlayManager, eligibleFrames } from '../personalizeOverlayManager.js';

describe('eligibleFrames', () => {
  beforeEach(() => document.body.setAttribute('data-pz-scope', 'landing'));
  afterEach(() => { document.body.innerHTML = ''; });
  it('keeps the outermost frame when a card wraps a LazyVideo, and skips opted-out frames', () => {
    document.body.innerHTML = `
      <div data-pz-frame id="outer"><div data-pz-frame id="inner"></div></div>
      <div data-pz-frame id="solo"></div>
      <div data-no-personalize><div data-pz-frame id="inOptOut"></div></div>
      <div data-no-personalize id="flagged"></div>`;
    expect(eligibleFrames(document).map((f) => f.id)).toEqual(['outer', 'solo']);
    expect(typeof createOverlayManager).toBe('function');
  });
});
