/**
 * The business videos the owner approved, for the video pickers. Only a video the owner approved AND said they own or have a licence
 * for is listed (approvedView). A video file the page's player can play is selectable; an embed (YouTube, Vimeo, Wistia) is listed as a
 * link only, because the player does not play embeds. Nothing is downloaded or re-hosted.
 *
 *   approvedProfileVideos(profile) -> [{ id, url, title, thumbnail, sourcePage, kind, provider, playable, name }]
 */
import { approvedView } from './approvedView.js';
import { videoPlayerSource, videoKindLabel, classifyVideoUrl } from './factUtils.js';
import { PROFILE_LIMITS } from './businessProfile.js';

export function approvedProfileVideos(profile) {
  if (!profile || typeof profile !== 'object') return [];
  return (approvedView(profile)?.videos || []).filter((v) => classifyVideoUrl(v.url)).slice(0, PROFILE_LIMITS.videos).map((v) => ({
    id: v.id, url: v.url, title: v.title || '', thumbnail: v.thumbnail || '', sourcePage: v.sourcePage || '', kind: v.kind, provider: v.provider || '',
    playable: !!videoPlayerSource(v), name: v.title || videoKindLabel(v),
  }));
}
