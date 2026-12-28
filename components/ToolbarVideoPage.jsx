'use client';

/** The prompt bar's "Video page" button: sits next to Personalize and takes the same media. */

import { VideoPageButton } from '@/components/VideoPageStep';
import { PERSONALIZE_TOOLBAR_CLASS } from '@/components/LatestCreationPersonalize';
import { ensureHostedMedia, isBrowserOnlyUrl } from '@/shared/personalization/hostedMedia';

export default function ToolbarVideoPage({ options }) {
  const { url, poster } = options?.media ?? {};
  const mediaType = options?.media?.mediaType === 'video' ? 'video' : 'image';
  return (
    <VideoPageButton
      mediaUrl={url}
      mediaType={mediaType}
      title={options?.title}
      posterUrl={poster}
      studio={options?.originStudio}
      resolveUrl={isBrowserOnlyUrl(url) ? () => ensureHostedMedia(url, mediaType) : undefined}
      className={`${PERSONALIZE_TOOLBAR_CLASS} disabled:opacity-50 disabled:cursor-not-allowed`}
    />
  );
}
