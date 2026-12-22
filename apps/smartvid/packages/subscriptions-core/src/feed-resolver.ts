/**
 * Resolve a user-entered URL into a normalized {sourceUrl, feedUrl, platform}.
 *
 * Ported and consolidated from `apps/desktop/src/main/lib/subscription-feed-resolver.ts`.
 * Tests guard regression on the YouTube channel/user/handle and Bilibili shapes
 * that previously fired Sentry issues SMARTVID-39A / SMARTVID-39B.
 */
import type { ResolvedFeed } from './types'

const ensureUrlHasProtocol = (value: string): string => {
  if (!value) {
    return value
  }
  if (!/^https?:\/\//i.test(value)) {
    return `https://${value}`
  }
  return value
}

const createYouTubeFeedUrl = (key: 'channel_id' | 'user', value: string): string => {
  const feedUrl = new URL('https://www.youtube.com/feeds/videos.xml')
  feedUrl.searchParams.set(key, value)
  return feedUrl.toString()
}

export const resolveFeedFromInput = (rawUrl: string): ResolvedFeed => {
  const normalized = ensureUrlHasProtocol(rawUrl.trim())

  const youTubeChannelMatch = normalized.match(/youtube\.com\/channel\/([A-Za-z0-9_-]+)/i)
  if (youTubeChannelMatch?.[1]) {
    return {
      sourceUrl: normalized,
      feedUrl: createYouTubeFeedUrl('channel_id', youTubeChannelMatch[1]),
      platform: 'youtube'
    }
  }

  if (/youtube\.com\/feeds\/videos\.xml/i.test(normalized)) {
    return {
      sourceUrl: normalized,
      feedUrl: normalized,
      platform: 'youtube'
    }
  }

  const youTubeUserMatch = normalized.match(/youtube\.com\/(?:user|c)\/([^/?]+)/i)
  if (youTubeUserMatch?.[1]) {
    return {
      sourceUrl: normalized,
      feedUrl: createYouTubeFeedUrl('user', youTubeUserMatch[1]),
      platform: 'youtube'
    }
  }

  const youTubeHandleMatch = normalized.match(/youtube\.com\/(@[^/?]+)/i)
  if (youTubeHandleMatch?.[1]) {
    const handle = youTubeHandleMatch[1].replace('@', '')
    return {
      sourceUrl: normalized,
      feedUrl: createYouTubeFeedUrl('user', handle),
      platform: 'youtube'
    }
  }

  const biliSpaceMatch = normalized.match(/bilibili\.com\/(?:space|user)\/(\d+)/i)
  if (biliSpaceMatch?.[1]) {
    return {
      sourceUrl: normalized,
      feedUrl: `https://rsshub.app/bilibili/user/video/${biliSpaceMatch[1]}`,
      platform: 'bilibili'
    }
  }

  if (/rsshub\.app\/bilibili/i.test(normalized)) {
    return {
      sourceUrl: normalized,
      feedUrl: normalized,
      platform: 'bilibili'
    }
  }

  return {
    sourceUrl: normalized,
    feedUrl: normalized,
    platform: 'custom'
  }
}

/**
 * Build a stable hash key for duplicate-feed detection. Two feeds compare
 * equal iff their host+path+query collapse to the same string after a few
 * normalization passes (case, trailing slash, missing protocol).
 */
/** Swap a handle-based YouTube feed (`?user=name`, from an `@name` link) for the channel_id feed, looked up from the channel page. Falls back to the input on any error. */
export const upgradeYouTubeHandleFeed = async <T extends { feedUrl: string; sourceUrl?: string }>(input: T): Promise<T> => {
  const handle = /youtube\.com\/feeds\/videos\.xml\?user=([^&]+)/i.exec(input.feedUrl)?.[1]
  if (!handle || !/youtube\.com\/@/i.test(input.sourceUrl ?? '')) {
    return input
  }
  try {
    const res = await fetch(`https://www.youtube.com/@${handle}`, {
      redirect: 'follow',
      signal: AbortSignal.timeout(10_000),
      headers: { 'accept-language': 'en', cookie: 'CONSENT=YES+1', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36' }
    })
    const html = await res.text()
    const id = /"channelId":"(UC[A-Za-z0-9_-]{22})"/.exec(html)?.[1] ?? /channel_id=(UC[A-Za-z0-9_-]{22})/.exec(html)?.[1]
    if (id) {
      return { ...input, feedUrl: createYouTubeFeedUrl('channel_id', id) }
    }
  } catch {
    // keep the handle feed
  }
  return input
}

export const buildFeedKey = (feedUrl: string): string => {
  const trimmed = feedUrl.trim()
  if (!trimmed) {
    return ''
  }
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const url = new URL(normalized)
    let pathname = url.pathname || '/'
    pathname = pathname.replace(/\/+$/, '')
    if (!pathname) {
      pathname = '/'
    }
    return `${url.host.toLowerCase()}${pathname}${url.search}`
  } catch {
    return trimmed.toLowerCase()
  }
}
