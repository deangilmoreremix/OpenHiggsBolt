import { Composition } from 'remotion';
import { FeatureVideo, DURATION } from './FeatureVideo';

export const Root: React.FC = () => (
  <Composition id="Feature" component={FeatureVideo} width={1920} height={1080} fps={30} durationInFrames={DURATION}
    defaultProps={{ id: 'leads', brand: 'remix' as 'remix' | 'ohb' }} />
);
