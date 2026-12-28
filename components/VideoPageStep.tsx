'use client';

import { useRef, useState, type CSSProperties } from 'react';
import { LayoutTemplate } from 'lucide-react';
import { useLandingPagePicker } from '../src/apps/video-pages/LandingPagePicker';

/** Video Pages only takes a hosted (https) link. blob:, data: and relative URLs have to be uploaded first. */
export const isHostedUrl = (url?: string | null): url is string =>
  typeof url === 'string' && /^https:\/\//i.test(url) && url.length <= 2048;

const DEFAULT_CLASS =
  'flex items-center justify-center gap-2 w-full px-4 py-2 rounded-lg text-sm font-medium transition-all border border-white/10 bg-white/[0.04] text-white/80 hover:bg-white/[0.08] hover:border-[#22d3ee]/40 disabled:opacity-50 disabled:cursor-not-allowed';

/**
 * "Add to a Video Page" button for a studio's finished picture or video. Sits next to <PublishStep>
 * ("Post to social") on result cards, history and full-screen views.
 *
 * - A hosted (https) result opens the Video Pages picker with that media attached.
 * - A result that only exists in the browser (blob:/data:) passes `resolveUrl`, which uploads it on click first.
 * - Anything else shows a disabled button with the reason, instead of silently showing nothing.
 * - Nothing renders when there is no media yet.
 */
export function VideoPageStep({
  mediaUrl,
  mediaType = 'video',
  title,
  studio,
  posterUrl,
  resolveUrl,
  label = 'Add to Video Page',
  className,
  style,
}: {
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video';
  title?: string;
  /** Which studio made it (shown as the page's source). */
  studio?: string;
  posterUrl?: string | null;
  /** Uploads a browser-only result and returns its https URL. */
  resolveUrl?: () => Promise<string | null | undefined>;
  label?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const { open } = useLandingPagePicker();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(mediaUrl);
  latest.current = mediaUrl;

  if (!mediaUrl && !resolveUrl) return null;

  const hosted = isHostedUrl(mediaUrl);
  const canResolve = !hosted && Boolean(resolveUrl);
  const disabled = busy || (!hosted && !canResolve);
  const reason = !hosted && !canResolve
    ? 'This result is only stored in your browser. Save or upload it first, then add it to a Video Page.'
    : error || 'Put this on a landing page: pick a design, edit it, personalize it';

  const attach = (url: string) =>
    open({ video: { url, kind: mediaType, name: title, thumbnail_url: posterUrl || undefined, studio } });

  async function onClick() {
    setError(null);
    if (hosted) return attach(mediaUrl);
    if (!resolveUrl || busy) return;
    const started = mediaUrl;
    setBusy(true);
    try {
      const url = await resolveUrl();
      // The result on screen changed while uploading: do not open a page with a stale video.
      if (latest.current !== started) return;
      if (!isHostedUrl(url)) throw new Error('The upload did not return a link.');
      attach(url);
    } catch (e) {
      setError((e as Error)?.message || 'Could not upload this for a Video Page.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      data-video-page-step
      onClick={onClick}
      disabled={disabled}
      title={reason}
      aria-label={label ? undefined : 'Add to Video Page'}
      className={className || DEFAULT_CLASS}
      style={style}
    >
      <LayoutTemplate size={14} className="text-[#22d3ee]" aria-hidden="true" />
      {(busy || error || label) && <span>{busy ? 'Uploading…' : error ? 'Try again' : label}</span>}
    </button>
  );
}

export default VideoPageStep;

/**
 * Always-visible "Video page" control for a toolbar: the real button when there is media, otherwise one that opens
 * the page picker with nothing attached, where the image or video can be chosen.
 */
export function VideoPageButton({
  mediaUrl,
  mediaType = 'image',
  title,
  studio,
  posterUrl,
  resolveUrl,
  label = 'Video page',
  className,
}: {
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video';
  title?: string;
  studio?: string;
  posterUrl?: string | null;
  resolveUrl?: () => Promise<string | null | undefined>;
  label?: string;
  className?: string;
}) {
  const { open } = useLandingPagePicker();
  if (mediaUrl || resolveUrl) {
    return (
      <VideoPageStep
        mediaUrl={mediaUrl}
        mediaType={mediaType}
        title={title}
        studio={studio}
        posterUrl={posterUrl}
        resolveUrl={resolveUrl}
        label={label}
        className={className}
      />
    );
  }
  return (
    <button
      type="button"
      data-video-page-step
      onClick={() => open({})}
      title="Make a Video Page: pick a design and choose your image or video"
      className={className || DEFAULT_CLASS}
    >
      {label}
    </button>
  );
}
