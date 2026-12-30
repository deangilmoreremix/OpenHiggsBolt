'use client';

import { PersonalizeToolbarAction } from '@/components/PersonalizeVideoAction';
import { VideoPageButton } from '@/components/VideoPageStep';
import type { StudioPersonalizeOptions } from '@/shared/personalization/studioEntry';
import type { PhotoStudioExtras } from './PhotoStudio';

const pill = 'px-2.5 py-1 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-[10px] font-bold text-white/70 hover:text-white hover:border-primary/60 transition-colors';

/** Shared Personalization / Video page hand-offs for the newest generated shot (provider is mounted in the layout). */
export function PhotoStudioActions({ brandId, mediaUrl, label, styleText, categoryId }: PhotoStudioExtras) {
  const options: StudioPersonalizeOptions = {
    originStudio: 'photo-studio',
    studioProjectId: `${brandId || 'no-brand'} : ${categoryId} : ${mediaUrl?.split('/').pop() || 'no-photo'}`,
    title: label,
    category: 'photo-studio',
    media: { mediaType: 'image', url: mediaUrl, poster: null, aspectRatio: '1:1' },
    prompt: { text: styleText || label },
  };
  return (
    <>
      <PersonalizeToolbarAction options={options} className={pill}>Personalize</PersonalizeToolbarAction>
      <VideoPageButton mediaUrl={mediaUrl} title={label} studio="photo-studio" className={pill} />
    </>
  );
}
