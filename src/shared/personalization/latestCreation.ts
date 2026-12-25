/**
 * Personalize hand-off for studios that have no prompt bar or media of their own
 * (Audio, Workflows, Agents, SmartWarmupAI, SmartAgentSDR, GO-Viral, SmartDownloader,
 * Video Outreach, AI Apps, Brand Studio's landing page).
 *
 * Those studios show one Personalize button in the shell's header. It hands over the
 * user's most recent saved image or video (the account library, see
 * src/lib/accountGenerations.js). Audio-only items are never valid: the modal takes
 * image or video only.
 */

import type { PersonalizationOriginStudio, StudioPersonalizeOptions } from './studioEntry'
import { fingerprint } from './studioEntry'

/** The account library item shape (`toItem` in src/lib/accountGenerations.js). */
export interface LibraryItem {
  id?: string
  url?: string
  thumbnail_url?: string | null
  prompt?: string
  model?: string
  studio?: string
  type?: string
  timestamp?: string | number | null
  /** The account API (`/api/generations`) dates a row with this; local browser history uses `timestamp`. */
  created_at?: string | number | null
  parameters?: Record<string, unknown>
}

/** Tooltip while there is nothing in the library to hand over. */
export const LATEST_CREATION_EMPTY_HINT =
  'Create something in an image or video studio first, then personalize it'

/** Shell tab id -> the origin studio recorded on the Personalization project. */
export const PERSONALIZE_CHROME_STUDIOS: Record<string, PersonalizationOriginStudio> = {
  audio: 'audio',
  workflows: 'workflows',
  agents: 'agents',
  smartwarmupai: 'smartwarmupai',
  agentsdr: 'agentsdr',
  'go-ai-viral': 'go-ai-viral',
  smartdownloader: 'smartdownloader',
  'video-outreach': 'video-outreach',
  smartchat: 'smartchat',
  smartreports: 'smartreports',
  smartsales: 'smartsales',
  library: 'library',
  apps: 'apps',
  'brand-studio': 'brand-studio',
}

const timeOf = (item: LibraryItem): number => {
  const raw = item.timestamp ?? item.created_at
  const t = typeof raw === 'number' ? raw : Date.parse(String(raw ?? ''))
  return Number.isFinite(t) ? t : 0
}

/** The newest image or video with an https url, or null. Ties keep the input order. */
export function latestPersonalizableItem(items: LibraryItem[] | null | undefined): LibraryItem | null {
  const valid = (items ?? []).filter(
    (item) =>
      item &&
      (item.type === 'image' || item.type === 'video') &&
      typeof item.url === 'string' &&
      /^https:\/\//i.test(item.url),
  )
  let best: LibraryItem | null = null
  for (const item of valid) if (!best || timeOf(item) > timeOf(best)) best = item
  return best
}

/** Maps the newest library item (or none) to the hand-off payload for `originStudio`. */
export function latestCreationToPersonalizeOptions(
  items: LibraryItem[] | null | undefined,
  originStudio: PersonalizationOriginStudio,
): StudioPersonalizeOptions {
  const item = latestPersonalizableItem(items)
  if (!item) {
    return {
      originStudio,
      studioProjectId: 'latest-creation:none',
      media: { mediaType: 'image', url: null },
      prompt: { text: '' },
    }
  }
  const mediaType = item.type === 'video' ? 'video' : 'image'
  const aspect = item.parameters?.aspect_ratio ?? item.parameters?.aspectRatio
  const duration = Number(item.parameters?.duration)
  return {
    originStudio,
    studioProjectId: `latest-creation:${item.id || fingerprint(item.url as string)}`,
    title: item.prompt?.trim().slice(0, 60) || 'Latest creation',
    media: {
      mediaType,
      url: item.url as string,
      poster: mediaType === 'video' ? item.thumbnail_url ?? null : item.thumbnail_url || (item.url as string),
      aspectRatio: typeof aspect === 'string' ? aspect : undefined,
      duration: Number.isFinite(duration) && duration > 0 ? duration : undefined,
    },
    prompt: { text: item.prompt ?? '', model: item.model || undefined },
  }
}
