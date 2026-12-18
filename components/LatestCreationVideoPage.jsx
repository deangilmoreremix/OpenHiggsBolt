'use client';

/**
 * "Video page" button for the studios that have no result area of their own (the header of Audio, Workflows,
 * Agents, SmartChat, ... and Edit Studio's tool gallery). Sits next to <LatestCreationPersonalize> and hands the
 * newest saved image or video to the Video Pages picker. Always visible; disabled, with the reason, until
 * something has been saved.
 */

import { VideoPageStep } from '@/components/VideoPageStep';
import { useLatestCreationOptions, PERSONALIZE_TOOLBAR_CLASS, PERSONALIZE_TOOLBAR_DISABLED_CLASS } from '@/components/LatestCreationPersonalize';
import { LATEST_CREATION_EMPTY_HINT } from '@/shared/personalization/latestCreation';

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
  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      data-video-page-step
      data-testid="studio-video-page-toolbar-button"
      title={LATEST_CREATION_EMPTY_HINT.replace('personalize it', 'put it on a Video Page')}
      className={[className, PERSONALIZE_TOOLBAR_DISABLED_CLASS].join(' ')}
    >
      Video page
    </button>
  );
}
