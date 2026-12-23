import React from 'react';
import { Composition } from 'remotion';
import '@/shared/personalization/templates';
import { BeforeAfterReel, reelDuration } from './BeforeAfterReel';
import { DesignSheet, sheetSize } from './DesignSheet';
import { buildInputProps, compareFrom, compositionId, FPS, SHAPE_IDS, SHAPES } from './buildInput';
import { reelSpecs } from './reels';
import { DesignLook, designLookFrames, designLookInput, designLooks } from './DesignLook';
import { CaptionLook, CAPTION_LOOK_FRAMES, captionLookIds, captionLookInput } from './CaptionLook';

export const Root: React.FC = () => (
  <>
    <Composition id="DesignSheet" component={DesignSheet} defaultProps={{ designs: [] as string[], slot: 'overlay' as const }} durationInFrames={210} fps={FPS} width={1920} height={1080} />
    {SHAPE_IDS.filter((shape) => shape !== '16x9').map((shape) => {
      const { width, height } = sheetSize(shape, 40);
      return <Composition key={`DesignSheet-${shape}`} id={`DesignSheet-${shape}`} component={DesignSheet} defaultProps={{ designs: [] as string[], slot: 'overlay' as const, shape }} durationInFrames={210} fps={FPS} width={width} height={height} />;
    })}
    {designLooks().map((d) => {
      const input = designLookInput(d.id, d.group);
      return <Composition key={`design-${d.id}`} id={`design-${d.id}`} component={DesignLook} defaultProps={{ input }} durationInFrames={designLookFrames(input)} fps={FPS} width={1920} height={1080} />;
    })}
    {captionLookIds().map((id) => (
      <Composition key={`caption-${id}`} id={`caption-${id}`} component={CaptionLook} defaultProps={{ input: captionLookInput(id) }} durationInFrames={CAPTION_LOOK_FRAMES} fps={FPS} width={1920} height={1080} />
    ))}
    {reelSpecs().flatMap((spec) =>
      SHAPE_IDS.map((shape) => {
        const input = buildInputProps(spec, shape);
        const { width, height } = SHAPES[shape];
        return (
          <Composition
            key={compositionId(spec.id, shape)}
            id={compositionId(spec.id, shape)}
            component={BeforeAfterReel}
            defaultProps={{ input, video: spec.video, businessName: spec.brand.businessName, music: spec.music, masks: spec.cutout && shape === '16x9' ? spec.video : null, compareFrom: compareFrom(spec) }}
            durationInFrames={reelDuration(input)}
            fps={FPS}
            width={width}
            height={height}
          />
        );
      }),
    )}
  </>
);
