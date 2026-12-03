// One scene or transition design over one logo-free clip, for the landing page's "Made free in your browser" galleries. Every design gets the
// same sample brand and clip so they compare fairly, drawn by the app's own renderer (PersonalizationComposition), so what the gallery shows is
// what customers get. Scenes play as an opening scene and then a moment of the clip; transitions play over the clip.
import React from 'react';
import { staticFile } from 'remotion';
import '@/shared/personalization/templates';
import { listRemotionDesignTemplates } from '@/shared/personalization/templates/registry';
import { PersonalizationComposition } from '@/shared/personalization/preview/PersonalizationComposition';
import { addDesignTemplate, applyDesignTemplate, createDefaultPreviewSettings, totalDurationInFrames } from '@/shared/personalization/preview/presets';
import type { PreviewInputProps } from '@/shared/personalization/preview/types';
import { FPS } from './buildInput';

export type DesignGroup = 'scene' | 'transition';
export const DESIGN_GROUPS: { id: string; group: DesignGroup }[] = [
  { id: 'full-scene', group: 'scene' },
  { id: 'transition', group: 'transition' },
];

const BRAND = { primary: '#B22234', accent: '#F5E6CA', text: '#ffffff' };
const CLIP = 's03'; // Han River Kitchen's clip
const SCENE_CLIP_FRAMES = 60; // a moment of the clip after the scene
const TRANSITION_FRAMES = 120;
const MAX_FRAMES = 240; // 8 s
const img = (n: string) => staticFile(`biz/${n}.jpg`);
const SAMPLE = {
  businessName: 'Han River Kitchen',
  headline: 'Seoul street food, made fresh',
  offer: 'Lunch sets from $12',
  cta: 'Book a table',
  tagline: 'Open till midnight',
  phone: '(213) 555-0147',
  website: 'hanriver.example',
};

/** A few scenes truncate the full sample text ("Han River Kit..."), so they get a shorter sample line rather than a cut-off card. */
const SAMPLE_OVERRIDE: Record<string, Partial<typeof SAMPLE>> = {
  'brito-promo': { businessName: 'Han River' },
  'shatter-reveal': { headline: 'Seoul street food' },
};

export const designLooks = (): { id: string; group: DesignGroup; name: string; description: string }[] =>
  DESIGN_GROUPS.flatMap(({ id: category, group }) =>
    listRemotionDesignTemplates()
      .filter((t) => t.category === category)
      .map((t) => ({ id: t.id, group, name: t.name, description: t.description })),
  );

export const designLookInput = (id: string, group: DesignGroup): PreviewInputProps => {
  const logoUrl = staticFile('biz/logos/han-river-kitchen.png');
  const sample = { ...SAMPLE, ...SAMPLE_OVERRIDE[id] };
  const ctx = { ...sample, logoUrl, productUrl: img('chef-flames'), serviceUrl: img('burger') };
  let settings = createDefaultPreviewSettings({
    layers: [],
    brandColors: { ...BRAND, backgroundDim: 0.18 },
    durationInFrames: group === 'scene' ? SCENE_CLIP_FRAMES : TRANSITION_FRAMES,
    fps: FPS,
    showEndCard: false,
  });
  if (group === 'scene') {
    settings = applyDesignTemplate(settings, id, ctx, 'intro');
  } else {
    const before = settings.layers.length;
    settings = addDesignTemplate(settings, id, ctx);
    if (settings.layers.length === before) throw new Error(`design not added: ${id}`);
    const layer = settings.layers[settings.layers.length - 1];
    settings = { ...settings, layers: [...settings.layers.slice(0, -1), { ...layer, startFrame: 24, endFrame: TRANSITION_FRAMES - 1, animationDelay: 0 }] };
  }
  return {
    videoUrl: staticFile(`sources/${CLIP}.mp4`),
    posterUrl: null,
    isImageSource: false,
    settings,
    brand: { ...sample, logoUrl, productUrl: ctx.productUrl, serviceUrl: ctx.serviceUrl },
    audioUrl: null,
  };
};

export const designLookFrames = (input: PreviewInputProps): number => Math.min(MAX_FRAMES, totalDurationInFrames(input.settings));

export const DesignLook: React.FC<{ input: PreviewInputProps }> = ({ input }) => <PersonalizationComposition {...input} />;
