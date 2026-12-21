'use client';

/**
 * "Video page" button for the studios that have no result area of their own (the header of Audio, Workflows,
 * Agents, SmartChat, ... and Edit Studio's tool gallery). Sits next to <LatestCreationPersonalize> and hands the
 * newest saved image or video to the Video Pages picker. Always visible and always clickable: with nothing saved yet it
 * opens the Video Pages picker on the library, upload and link chooser.
 */

import { VideoPageStep, VideoPageLibraryButton } from '@/components/VideoPageStep';
import { useLatestCreationOptions, PERSONALIZE_TOOLBAR_CLASS } from '@/components/LatestCreationPersonalize';

/**
 * @param {object} props
 * @param {string} props.studioTab shell tab id (a key of PERSONALIZE_CHROME_STUDIOS), or any id when `originStudio` is given
 * @param {string} [props.originStudio]
 * @param {string} [props.className]
 */
export default function LatestCreationVideoPage({ studioTab, originStudio, className = PERSONALIZE_TOOLBAR_CLASS }) {
  const options = useLatestCreationOptions(studioTab, originStudio);
  const media = options?.media;

  if (media?.url) {
    return (
      <VideoPageStep
        mediaUrl={media.url}
        mediaType={media.mediaType}
        title={options.title}
        posterUrl={media.poster}
        studio={options.originStudio}
        label="Video page"
        className={className}
      />
    );
  }
  return <VideoPageLibraryButton className={className} />;
}
