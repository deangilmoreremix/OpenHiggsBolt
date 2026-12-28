// @vitest-environment node
// VO-06 review: a failed HTTP response must never be handed to MediaInfo as if it were a video.
import { describe, it, expect, vi } from 'vitest';
import { readMediaDetails } from '@vo/lib/outreach/mediaDetails.js';

describe('readMediaDetails', () => {
  it('rejects a 404 / 500 response without calling the extractor', async () => {
    const extract = vi.fn(async () => ({}));
    for (const status of [404, 500]) {
      const blob = vi.fn(async () => new Blob(['<html>error</html>']));
      await expect(readMediaDetails('https://x/v.mp4', { fetchFn: async () => ({ ok: false, status, blob }), extract })).rejects.toThrow(String(status));
      expect(blob).not.toHaveBeenCalled();
    }
    expect(extract).not.toHaveBeenCalled();
  });
  it('reads a good response', async () => {
    const extract = vi.fn(async (f) => ({ size: f.size }));
    const r = await readMediaDetails('https://x/v.mp4', { fetchFn: async () => ({ ok: true, status: 200, blob: async () => new Blob(['abc'], { type: 'video/mp4' }) }), extract });
    expect(r).toEqual({ size: 3 });
  });
});
