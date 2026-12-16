import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import steps from '@/data/studioSteps.json';

type Academy = { tagline: string; guideUrl: string; workflows: { title: string; steps: string[] }[]; lessons: { title: string; why: string; url: string }[]; courses: { title: string; url: string }[]; videos: { title: string; src: string; poster?: string }[] };
const guides = steps as unknown as Record<string, { name: string; academy?: Academy }>;
const pub = (p: string) => path.join(process.cwd(), 'public', p);

describe('Academy content in every studio guide', () => {
  it('every studio carries its Academy guide, lessons and workflows', () => {
    for (const [id, g] of Object.entries(guides)) {
      const a = g.academy;
      expect(a, `${id} has academy content`).toBeTruthy();
      expect(a!.tagline.length, `${id} tagline`).toBeGreaterThan(5);
      expect(a!.guideUrl, `${id} guide url`).toContain(`studio=${id}`);
      expect(a!.lessons.length, `${id} lessons`).toBeGreaterThanOrEqual(2);
      for (const l of a!.lessons) { expect(l.why.length, `${id} lesson why`).toBeGreaterThan(3); expect(l.url).toMatch(/^\/academy/); expect(l.title).not.toMatch(/^[a-z0-9-]+$/); }
      expect(a!.workflows.length, `${id} workflows`).toBeGreaterThanOrEqual(1);
      for (const w of a!.workflows) expect(w.steps.length, `${id} workflow steps`).toBeGreaterThanOrEqual(2);
    }
  });

  it('every Academy video and poster is a real file', () => {
    let videos = 0;
    for (const [id, g] of Object.entries(guides)) for (const v of g.academy!.videos) {
      videos++;
      expect(existsSync(pub(v.src)), `${id}: ${v.src}`).toBe(true);
      if (v.poster) expect(existsSync(pub(v.poster)), `${id}: ${v.poster}`).toBe(true);
    }
    expect(videos).toBeGreaterThan(60);
  });

  it('only the Apps studio has no Academy videos (its Academy content is the reseller walkthrough)', () => {
    const none = Object.entries(guides).filter(([, g]) => g.academy!.videos.length === 0).map(([id]) => id);
    expect(none).toEqual(['apps']);
  });
});
