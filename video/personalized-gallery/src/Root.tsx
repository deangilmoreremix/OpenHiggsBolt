import React from 'react';
import { Composition } from 'remotion';
import '@/shared/personalization/templates';
import { BeforeAfterReel, reelDuration } from './BeforeAfterReel';
import { buildInputProps, FPS } from './buildInput';
import { reelSpecs } from './reels';

export const Root: React.FC = () => (
  <>
    {reelSpecs().map((spec) => {
      const input = buildInputProps(spec);
      return (
        <Composition
          key={spec.id}
          id={spec.id}
          component={BeforeAfterReel}
          defaultProps={{ input, video: spec.video, businessName: spec.brand.businessName }}
          durationInFrames={reelDuration(input)}
          fps={FPS}
          width={1920}
          height={1080}
        />
      );
    })}
  </>
);
