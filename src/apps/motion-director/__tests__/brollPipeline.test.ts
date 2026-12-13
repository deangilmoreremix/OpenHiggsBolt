// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/directorClient', () => {
  class DirectorError extends Error {
    constructor(message: string, readonly code: string, readonly status: number) {
      super(message);
    }
  }
  return { DirectorError, captureSite: vi.fn(), fetchBroll: vi.fn(async () => null), requestMapping: vi.fn(), fetchRecipeCard: vi.fn(async () => null), requestDirections: vi.fn(), requestPlan: vi.fn(), requestRetext: vi.fn(), requestFrameReview: vi.fn() };
});

import { storyboardFilm } from '../lib/filmPipeline';
import { parseFilmRequest } from '../lib/filmChat';
import { isBroll, type BrollClip } from '../lib/broll';
import { remotionProjectFiles } from '../lib/remotionExport';
import { planToProject } from '../lib/buildFilm';

const clip = (query: string, pick: number): BrollClip => ({ query, pick, url: `https://storage.test/${encodeURIComponent(query)}.mp4`, poster: '', durationSec: 8, pexelsId: query.length, credit: { author: 'Ana', pexelsUrl: 'https://www.pexels.com/video/1/' } });

describe('stock B-roll in the storyboard (created without AI)', () => {
  it('a 30 s film gets its cutaways filled from the search words, by the placement rules', async () => {
    const fetcher = vi.fn(async (q: string, pick: number) => clip(q, pick));
    const req = parseFilmRequest('a 30 second promo video for an IT support and managed services company');
    const result = await storyboardFilm(req, { template: 'local', durationSec: 30, aspectRatio: '16:9', brollFetcher: fetcher }, () => {});
    const s = result.plan.scenes;
    const broll = s.filter(isBroll);
    expect(broll.length).toBeGreaterThanOrEqual(1);
    expect(broll.length).toBeLessThanOrEqual(2);
    expect(broll.every((b) => b.broll?.url.startsWith('https://storage.test/'))).toBe(true);
    expect(isBroll(s[0]) || isBroll(s[s.length - 1])).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(broll.length);
  });

  it('"no stock footage" in the prompt, or B-roll off, means none and no search', async () => {
    const fetcher = vi.fn(async (q: string, pick: number) => clip(q, pick));
    const noStock = await storyboardFilm(parseFilmRequest('a 30 second promo for an IT support company, no stock footage'), { template: 'local', durationSec: 30, aspectRatio: '16:9', brollFetcher: fetcher }, () => {});
    const off = await storyboardFilm(parseFilmRequest('a 30 second promo for an IT support company'), { template: 'local', durationSec: 30, aspectRatio: '16:9', brollFetcher: fetcher, broll: false }, () => {});
    expect(noStock.plan.scenes.some(isBroll)).toBe(false);
    expect(off.plan.scenes.some(isBroll)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('the Remotion project README credits the stock clips', async () => {
    const result = await storyboardFilm(parseFilmRequest('a 30 second promo for an IT support company'), { template: 'local', durationSec: 30, aspectRatio: '16:9', brollFetcher: async (q, p) => clip(q, p) }, () => {});
    const project = planToProject(result.plan, { aspectRatio: '16:9' });
    const { entries } = remotionProjectFiles(project, { entry: 'src/apps/motion-director/preview/MainComposition.tsx', files: {}, deps: {} }, { origin: 'https://go.smartvid.app' });
    const readme = String(entries.find((e) => e.path.endsWith('README.md'))?.data ?? '');
    expect(readme).toContain('## Stock footage');
    expect(readme).toContain('Stock video by Ana on Pexels: https://www.pexels.com/video/1/');
  });
});
