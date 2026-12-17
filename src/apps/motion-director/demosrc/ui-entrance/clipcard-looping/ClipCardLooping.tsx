// clipcard-looping — the ClipCard crossfade-loop regression card (upstream video-shotcraft
// demos/ui-entrance/clipcard-looping). Three edge cases on one bundled sample clip
// (public/motion-studio/clips/clipcard-demo.mp4, a 2 s, 30 fps, square test pattern made for this demo):
//   1) muted=false loop: the outgoing and incoming layers' volumes fade in complement, never two full tracks;
//   2) startFrom > 0 with a loop: the effective step is loopDurationInFrames − startFrom (− crossfade);
//   3) a short shot inside a long composition: the layer count follows the shot (durationInFrames),
//      not the composition, so no invisible layers are made.
import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { ClipCard } from '../../../cards/clip-card';

export const CLIPCARD_LOOPING_DURATION = 120; // 4 s @ 30 fps
const CLIP = 'motion-studio/clips/clipcard-demo.mp4';

export const ClipCardLooping: React.FC = () => {
  return (
    <AbsoluteFill style={{ background: '#0b0b0f', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', gap: 36 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
        {/* 1: muted=false + loop: complementary volumes, no doubled track */}
        <ClipCard src={CLIP} muted={false} loopDurationInFrames={60} loopCrossfadeInFrames={10} durationInFrames={120} size={300} caption="sound · loop" />
        {/* 2: startFrom=12 + loop: step 60 − 12 − 10 = 38 */}
        <ClipCard src={CLIP} startFrom={12} loopDurationInFrames={60} loopCrossfadeInFrames={10} durationInFrames={120} size={300} caption="trim 12 · loop" />
        {/* 3: a 120 f shot inside a longer composition: layers from the shot length */}
        <Sequence name="short-shot" from={0} durationInFrames={120} layout="none">
          <ClipCard src={CLIP} loopDurationInFrames={45} loopCrossfadeInFrames={8} durationInFrames={120} size={300} caption="45 f clip · 120 f" />
        </Sequence>
      </div>
    </AbsoluteFill>
  );
};
