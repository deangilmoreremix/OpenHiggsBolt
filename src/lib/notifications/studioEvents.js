// Studio -> unified notification event helpers.
//
// Maps each studio tab id to its notification category and builds stable
// dedupe keys so a generation result is persisted at most once per request.
export const STUDIO_CATEGORY = {
  image: 'image_production',
  video: 'video_production',
  audio: 'audio',
  clipping: 'video_production',
  lipsync: 'video_production',
  cinema: 'video_production',
  marketing: 'video_production',
  recast: 'video_production',
  layers: 'video_production',
  workflows: 'workflows',
  agents: 'workflows',
  'design-agent': 'workflows',
  'thumbnail-studio': 'image_production',
  'go-ai-viral': 'social',
  'social-publishing': 'social',
  'video-outreach': 'email_outreach',
  personalization: 'personalization',
};

// Fallback category for tabs without an explicit mapping.
const DEFAULT_CATEGORY = 'video_production';

export function studioCategory(tabId) {
  return STUDIO_CATEGORY[tabId] ?? DEFAULT_CATEGORY;
}

export function studioEventKey(tabId, requestId) {
  return `studio:${tabId}:${requestId}`;
}

// Extract a stable request id from studio completion data. Studios pass
// { url, model, prompt, type } (and sometimes id); nothing is guaranteed,
// so fall back through the available fields.
export function studioRequestId(data) {
  if (!data) return null;
  return data.requestId ?? data.id ?? data.url ?? null;
}

export function emitStudioEvent({ emitNotification, tabId, type, title, summary, priority, data }) {
  if (typeof emitNotification !== 'function') return undefined;
  const requestId = studioRequestId(data);
  return emitNotification({
    type,
    category: studioCategory(tabId),
    title,
    summary,
    priority: priority ?? 'normal',
    actionUrl: `/studio/${tabId}`,
    resourceType: 'generation',
    resourceId: requestId ?? null,
    dedupe: studioEventKey(tabId, requestId),
  });
}
