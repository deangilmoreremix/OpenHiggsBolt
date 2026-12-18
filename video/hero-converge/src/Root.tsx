import React from 'react';
import { Composition } from 'remotion';
import { BEFORE_AFTER_DURATION, BEFORE_AFTER_FPS, BeforeAfterPersonalize } from './BeforeAfterPersonalize';
import { HERO_DURATION, HERO_FPS, HeroConverge } from './HeroConverge';

export const Root: React.FC = () => (
  <>
    <Composition id="HeroConverge" component={HeroConverge} durationInFrames={HERO_DURATION} fps={HERO_FPS} width={1920} height={1080} />
    <Composition id="BeforeAfterPersonalize" component={BeforeAfterPersonalize} durationInFrames={BEFORE_AFTER_DURATION} fps={BEFORE_AFTER_FPS} width={1920} height={1080} />
  </>
);
