import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import index from '@/data/helpIndex.json';
import journeys from '@/data/studioJourneys.json';
import { buildIndex, search, type HelpChunk } from '@/lib/helpSearch';

type Step = { n: number; studio: string; action: string; details?: string; result?: string; handoff?: string };
type Journey = { id: string; title: string; goal: string; studios: string[]; steps: Step[]; sourceFiles?: string[]; notConfirmed?: string[] };
const list = journeys as unknown as Journey[];
const kbIds = new Set(
  (JSON.parse(fs.readFileSync(path.join(process.cwd(), 'src/data/studioKnowledgeBase.json'), 'utf8')) as { studios: { id: string }[] }).studios.map((s) => s.id),
);

describe('"Make a video" journeys', () => {
  it('has the eight walkthroughs, each generated from src/data/askJourneys', () => {
    const files = fs.readdirSync(path.join(process.cwd(), 'src/data/askJourneys')).filter((f) => f.endsWith('.json'));
    expect(list.map((j) => j.id).sort()).toEqual(files.map((f) => f.replace(/\.json$/, '')).sort());
    expect(list).toHaveLength(8);
  });

  it('every journey names real studios, numbers its steps and hands each step to the next', () => {
    for (const j of list) {
      expect(j.steps.length, j.id).toBeGreaterThanOrEqual(3);
      for (const id of j.studios) expect(kbIds.has(id), `${j.id}: ${id}`).toBe(true);
      j.steps.forEach((s, i) => {
        expect(s.n, j.id).toBe(i + 1);
        expect(j.studios, `${j.id} step ${s.n}`).toContain(s.studio);
        expect(s.action && s.details && s.result, `${j.id} step ${s.n}`).toBeTruthy();
        if (i < j.steps.length - 1) expect(s.handoff, `${j.id} step ${s.n}`).toBeTruthy();
      });
    }
  });

  it('every source file the walkthroughs were checked against exists', () => {
    for (const j of list) {
      expect(j.sourceFiles?.length, j.id).toBeGreaterThan(0);
      for (const f of j.sourceFiles ?? []) expect(fs.existsSync(path.join(process.cwd(), f)), `${j.id}: ${f}`).toBe(true);
    }
  });

  it('the assistant can find a walkthrough from a plain question, with no mention of the unconfirmed notes', () => {
    const idx = buildIndex((index as unknown as { chunks: HelpChunk[] }).chunks);
    const top = (q: string) => search(idx, q, { limit: 4 }).map((r) => r.chunk.id);
    expect(top('walk me through turning a photo into an animated video clip').some((id) => id.startsWith('journey:photo-to-clip'))).toBe(true);
    expect(top('how do I make short videos for TikTok and Reels').some((id) => id.startsWith('journey:social-shorts'))).toBe(true);
    const chunks = (index as unknown as { chunks: HelpChunk[] }).chunks.filter((c) => c.id.startsWith('journey:'));
    expect(chunks.length).toBeGreaterThanOrEqual(list.length * 2);
    for (const j of list) for (const n of j.notConfirmed ?? []) for (const c of chunks.filter((x) => x.id.startsWith(`journey:${j.id}:`))) expect(c.text, `${j.id}`).not.toContain(n);
  });
});
