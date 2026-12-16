import { useEffect } from 'react';
import { createUsePuck } from '@puckeditor/core';

/**
 * Loaded on demand by the cue editor (kept out of the public page and out of tests that never open the editor): reports the
 * video link typed into the selected section's "Video in the video slot" field, so the cue preview plays what the section plays.
 * Renders nothing. Only works inside <Puck>.
 */
const usePuck = createUsePuck();
export default function CuePuckVideo({ onVideo }) {
  const slotVideo = usePuck((s) => String(s.selectedItem?.props?.slotVideo ?? ''));
  useEffect(() => { onVideo(slotVideo); }, [slotVideo, onVideo]);
  return null;
}
