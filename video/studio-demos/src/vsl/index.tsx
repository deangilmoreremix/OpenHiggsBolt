import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { Segment, segmentFrames, type SegmentProps } from './Segment';
import { T } from '../tokens';

const Root: React.FC = () => (
  <Composition
    id="vsl-segment" component={Segment} width={1920} height={1080} fps={T.fps} durationInFrames={300}
    defaultProps={{ src: '', srcStart: 0, srcDur: 10, speed: 1, durationSec: 10, events: [], title: '' } as SegmentProps}
    calculateMetadata={({ props }) => ({ durationInFrames: segmentFrames(props as SegmentProps, T.fps) })}
  />
);
registerRoot(Root);
