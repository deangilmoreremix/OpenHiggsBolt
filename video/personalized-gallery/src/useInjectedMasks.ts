// Loads presenter masks measured earlier (scripts/measure-masks.cjs -> public/masks/<video>.json) into the mask store before the first
// frame is drawn, so every browser tab of a render has them and none runs the segmentation model. The hold on the render is released
// when they are in (or when loading fails, in which case the cutout simply shows the original footage).
import { useLayoutEffect } from 'react';
import { continueRender, delayRender, staticFile } from 'remotion';
import { decodeMaskFile } from '@/shared/personalization/preview/cutout/maskFile';
import { hasMasks, injectMasks } from '@/shared/personalization/preview/cutout/maskStore';

const loading = new Map<string, Promise<void>>();

const load = (videoUrl: string, name: string): Promise<void> => {
  let p = loading.get(videoUrl);
  if (!p) {
    p = fetch(staticFile(`masks/${name}.json`))
      .then((r) => {
        if (!r.ok) throw new Error(`masks/${name}.json: ${r.status}`);
        return r.json();
      })
      .then((json) => injectMasks(videoUrl, decodeMaskFile(json)));
    loading.set(videoUrl, p);
  }
  return p;
};

/** `name` is the source clip's name (for example `s28`); pass null for reels without a cutout. */
export function useInjectedMasks(videoUrl: string | null, name: string | null): void {
  useLayoutEffect(() => {
    if (!videoUrl || !name || hasMasks(videoUrl)) return;
    const handle = delayRender(`masks ${name}`);
    load(videoUrl, name)
      .catch((error) => console.error('Could not load the cutout masks', error))
      .finally(() => continueRender(handle));
  }, [videoUrl, name]);
}
