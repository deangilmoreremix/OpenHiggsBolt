// One caption look over one logo-free clip, for the landing page's "Caption styles" gallery. Every look says the same
// sentence so they compare fairly, drawn by the app's own caption layer (PersonalizationComposition), so what the
// gallery shows is what customers get.
import React from 'react';
import { PersonalizationComposition } from '@/shared/personalization/preview/PersonalizationComposition';
import { createDefaultPreviewSettings } from '@/shared/personalization/preview/presets';
import { captionPreset, scriptToCues, ALL_CAPTION_PRESETS } from '@/shared/personalization/preview/captions';
import type { PreviewInputProps } from '@/shared/personalization/preview/types';
import { staticFile } from 'remotion';
import { FPS } from './buildInput';

export const CAPTION_LOOK_SECONDS = 4;
export const CAPTION_LOOK_FRAMES = CAPTION_LOOK_SECONDS * FPS;
export const CAPTION_LOOK_TEXT = 'Fresh street food, made for you. Book a table today.';
// Colours of the sample brand the five "Your brand" styles pick up (Han River Kitchen).
const BRAND = { primary: '#B22234', accent: '#F5E6CA', text: '#ffffff' };
const CLIP = 's03';

export const captionLookIds = (): string[] => ALL_CAPTION_PRESETS.map((p) => p.id);

export const captionLookInput = (id: string): PreviewInputProps => {
  const style = captionPreset(id, BRAND);
  if (!style) throw new Error(`unknown caption look: ${id}`);
  const cues = scriptToCues(CAPTION_LOOK_TEXT, CAPTION_LOOK_SECONDS - 0.6, 5).map((c) => ({ ...c, start: c.start + 0.3, end: c.end + 0.3 }));
  const settings = {
    ...createDefaultPreviewSettings({
      layers: [],
      brandColors: { ...BRAND, backgroundDim: 0.18 },
      durationInFrames: CAPTION_LOOK_FRAMES,
      fps: FPS,
      showEndCard: false,
    }),
    captions: { enabled: true, cues, style },
  };
  return {
    videoUrl: staticFile(`sources/${CLIP}.mp4`),
    posterUrl: null,
    isImageSource: false,
    settings,
    brand: { businessName: '', headline: '', offer: '', cta: '', phone: '', website: '', logoUrl: null, productUrl: null, serviceUrl: null },
    audioUrl: null,
  };
};

export const CaptionLook: React.FC<{ input: PreviewInputProps }> = ({ input }) => <PersonalizationComposition {...input} />;
