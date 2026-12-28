// Mounts the app's one Thumbnail Designer (components/social-publishing/thumbnail/designer) inside the full-screen dialog
// that Video Pages (Puck) opens from a video's picture field. It is the same component the Thumbnail Studio and Social
// Publishing use, so the layouts, personalization, video frames and quality check are the same. Nothing here calls an AI model.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import ThumbnailDesigner from '../../../components/social-publishing/thumbnail/designer/ThumbnailDesigner';

/**
 * @param {HTMLElement} host
 * @param {{aspectRatio?: string, videoUrl?: string, headline?: string, backgroundImageUrl?: string,
 *   initialProject?: object|null, personalization?: object, onDone: (result: object) => void, onGifDone?: (result: object) => void, onCancel?: () => void}} o
 * @returns {{ unmount: () => void }}
 */
export function mountDesigner(host, o) {
  let root = createRoot(host);
  flushSync(() => {
    root.render(
      <ThumbnailDesigner
        aspectRatio={o.aspectRatio}
        videoUrl={o.videoUrl}
        headline={o.headline}
        backgroundImageUrl={o.backgroundImageUrl || null}
        initialProject={o.initialProject || null}
        personalization={o.personalization}
        onDone={o.onDone}
        onGifDone={o.onGifDone}
        onCancel={o.onCancel}
      />,
    );
  });
  return {
    unmount() {
      if (!root) return;
      const r = root;
      root = null;
      // Unmount after the current event finishes, so a click inside the designer is never torn down mid-handler.
      setTimeout(() => { try { r.unmount(); } catch { /* already gone */ } }, 0);
    },
  };
}
