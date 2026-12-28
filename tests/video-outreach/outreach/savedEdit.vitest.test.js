// @vitest-environment node
// VO-06 review: a project opened or saved BEFORE the editor tools load must keep its uploaded intro and outro clips.
import { describe, it, expect } from 'vitest';
import { savedClip, serializeEdit } from '@vo/lib/outreach/savedEdit.js';

describe('saving the edit recipe without the editor tools', () => {
  const intro = { src: 'https://cdn.example/intro.mp4', duration: 3.12345, name: 'intro.mp4' };
  const outro = { src: 'https://cdn.example/outro.mp4', duration: 2, name: 'outro.mp4' };
  it('keeps uploaded (https) intro and outro clips', () => {
    const saved = serializeEdit({ trimStart: 1, before: intro, after: outro });
    expect(saved.before).toEqual({ src: intro.src, duration: 3.123, name: 'intro.mp4' });
    expect(saved.after.src).toBe(outro.src);
    expect(saved.trimStart).toBe(1);
  });
  it('drops local-file (blob:) clips, which cannot survive a reload, and missing ones', () => {
    expect(serializeEdit({ before: { src: 'blob:http://x/1', duration: 1 }, after: null })).toMatchObject({ before: null, after: null });
    expect(savedClip(undefined)).toBeNull();
  });
  it('saving twice (open, then save) does not lose the clips', () => {
    const once = serializeEdit({ before: intro, after: outro });
    const twice = serializeEdit(once);
    expect(twice.before).toEqual(once.before); expect(twice.after).toEqual(once.after);
  });
  it('is still exported by editTools for existing callers', async () => {
    const mod = await import('@vo/lib/outreach/editTools.js');
    expect(mod.savedClip).toBe(savedClip);
  });
});
