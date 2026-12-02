import React from 'react';
import { Composition } from 'remotion';
import '@/shared/personalization/templates';
import { BeforeAfterReel, reelDuration } from './BeforeAfterReel';
import { DesignSheet } from './DesignSheet';
import { buildInputProps, compareFrom, FPS } from './buildInput';
import { reelSpecs } from './reels';
import { CaptionLook, CAPTION_LOOK_FRAMES, captionLookIds, captionLookInput } from './CaptionLook';

export const Root: React.FC = () => (
  <>
    <Composition id="DesignSheet" component={DesignSheet} defaultProps={{ designs: [] as string[], slot: 'overlay' as const }} durationInFrames={210} fps={FPS} width={1920} height={1080} />
    {captionLookIds().map((id) => (
      <Composition key={`caption-${id}`} id={`caption-${id}`} component={CaptionLook} defaultProps={{ input: captionLookInput(id) }} durationInFrames={CAPTION_LOOK_FRAMES} fps={FPS} width={1920} height={1080} />
    ))}
    {reelSpecs().map((spec) => {
      const input = buildInputProps(spec);
      return (
        <Composition
          key={spec.id}
          id={spec.id}
          component={BeforeAfterReel}
          defaultProps={{ input, video: spec.video, businessName: spec.brand.businessName, music: spec.music, compareFrom: compareFrom(spec) }}
          durationInFrames={reelDuration(input)}
          fps={FPS}
          width={1920}
          height={1080}
        />
      );
    })}
  </>
);
