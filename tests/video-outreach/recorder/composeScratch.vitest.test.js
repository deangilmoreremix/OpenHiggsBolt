// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { removeNewRenderScratch } from '@vo/lib/recorder/composeBoth.jsx';

const fakeStorage = (names) => {
  const present = new Set(names);
  const dir = { entries: async function* () { for (const n of [...present]) yield [n, {}]; }, removeEntry: async (n) => { present.delete(n); } };
  return { present, storage: { getDirectory: async () => dir } };
};

describe('Screen + Camera: the renderer\'s scratch files are cleaned up', () => {
  it('removes only the render scratch files that appeared during this render', async () => {
    const { present, storage } = fakeStorage(['__remotion_render:old:1', 'remotion-probe-web-fs-support', 'webcam1.webm']);
    present.add('__remotion_render:new:1'); present.add('__remotion_render:new:2');
    await removeNewRenderScratch(['__remotion_render:old:1', 'remotion-probe-web-fs-support', 'webcam1.webm'], storage);
    expect([...present].sort()).toEqual(['__remotion_render:old:1', 'remotion-probe-web-fs-support', 'webcam1.webm']);
  });
  it('does nothing where there is no private file storage', async () => {
    await expect(removeNewRenderScratch([], {})).resolves.toBeUndefined();
  });
});
