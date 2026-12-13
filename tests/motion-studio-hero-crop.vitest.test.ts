import { describe, expect, it } from 'vitest';
import { isHeroRect, shootAtScale, type ScalablePage } from '../src/server/browserDiscovery';

function stubPage(opts: { failShot?: boolean; noCdp?: boolean } = {}) {
  const calls: Array<{ method: string; params?: Record<string, unknown> } | 'detach'> = [];
  const page: ScalablePage = {
    context: () => ({
      newCDPSession: async () => {
        if (opts.noCdp) throw new Error('no cdp');
        return {
          send: async (method: string, params?: Record<string, unknown>) => {
            calls.push({ method, params });
            if (opts.failShot) throw new Error('boom');
            return { data: Buffer.from('jpeg').toString('base64') };
          },
          detach: async () => { calls.push('detach'); },
        };
      },
    }),
  };
  return { page, calls };
}

describe('the hero card at 4x (upstream Q2)', () => {
  const rect = { x: 100, y: 200, width: 800, height: 500 };

  it('asks Chromium for the card at 4x its CSS size, beyond the viewport, and detaches', async () => {
    const { page, calls } = stubPage();
    expect(await shootAtScale(page, rect)).toEqual(Buffer.from('jpeg'));
    expect(calls).toEqual([
      { method: 'Page.captureScreenshot', params: { format: 'jpeg', quality: 88, captureBeyondViewport: true, clip: { ...rect, scale: 4 } } },
      'detach',
    ]);
  });

  it('returns null (the 2x crop stays) when the shot fails, there is no CDP session or no context, and still detaches', async () => {
    expect(await shootAtScale({} as ScalablePage, rect)).toBeNull();
    const failed = stubPage({ failShot: true });
    expect(await shootAtScale(failed.page, rect)).toBeNull();
    expect(failed.calls.at(-1)).toBe('detach');
    expect(await shootAtScale(stubPage({ noCdp: true }).page, rect)).toBeNull();
  });

  it('only a moderate card near the top of the page is the hero', () => {
    expect(isHeroRect(rect)).toBe(true);
    expect(isHeroRect({ ...rect, y: 1400 })).toBe(false);
    expect(isHeroRect({ x: 0, y: 0, width: 1920, height: 1000 })).toBe(false);
    expect(isHeroRect({ x: 0, y: 0, width: 120, height: 80 })).toBe(false);
  });
});
