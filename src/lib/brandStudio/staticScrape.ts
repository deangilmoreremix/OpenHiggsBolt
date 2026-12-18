// Static (no-browser) scrape with cheerio: used when the page is a bot-block, thin, or a browser is unavailable.
import * as cheerio from 'cheerio'

export type SiteScrape = {
  url: string; title: string; description: string; bodyText: string
  ogImage: string | null; favicon: string | null; logoCandidates: string[]
  fonts: string[]; rawColors: string[]; images: string[]; videos: string[]
  screenshot: string | null; blocked: boolean
}

const BLOCK_TITLE = /(robot check|are you a robot|not a robot|captcha|are you a human|verify you are|access denied|just a moment|attention required|unusual traffic|security check|blocked|forbidden|service unavailable|sorry!)/i
const TRACKING = /(doubleclick|googletagmanager|google-analytics|facebook\.com\/tr|pixel|beacon|analytics|\/collect\?|1x1)/i
const BASE64_PLACEHOLDER = /^(?:R0lGOD|iVBOR|\/9j\/|UklGR|PHN2Z)[A-Za-z0-9+/=]{30,}$/

/** True when a scrape shows a block / challenge page or nothing usable, not the site's real content. */
export function looksBlocked(r: { title?: string; bodyText?: string } | null | undefined): boolean {
  if (!r) return true
  const title = (r.title || '').trim()
  const body = (r.bodyText || '').trim()
  if (!title && body.length < 120) return true
  if (title && BLOCK_TITLE.test(title) && body.length < 600) return true
  return false
}
/** A real title but next to no text (client-rendered shell, interstitial, partial load). */
export const isThin = (s: { bodyText?: string } | null | undefined) => !s || (s.bodyText || '').trim().length < 500

const union = <T,>(a: T[] | undefined, b: T[] | undefined, max: number): T[] => Array.from(new Set([...(a || []), ...(b || [])])).slice(0, max)

/** Static page supplies the text when richer; the browser supplies what only it can (screenshot, computed colours/fonts). */
export function mergeScrapes(browser: SiteScrape, fallback: SiteScrape): SiteScrape {
  return {
    ...fallback,
    title: fallback.title || browser.title,
    description: fallback.description || browser.description,
    ogImage: fallback.ogImage || browser.ogImage,
    favicon: fallback.favicon || browser.favicon,
    screenshot: browser.screenshot,
    logoCandidates: union(browser.logoCandidates, fallback.logoCandidates, 5),
    fonts: union(browser.fonts, fallback.fonts, 20),
    rawColors: browser.rawColors.length ? browser.rawColors : fallback.rawColors,
    images: union(browser.images, fallback.images, 30),
    videos: union(browser.videos, fallback.videos, 10),
  }
}

/** What is kept of a block page: nothing of its text, media or styling. */
export const blockedScrape = (s: SiteScrape): SiteScrape => ({ ...s, title: '', description: '', bodyText: '', screenshot: null, images: [], videos: [], fonts: [], rawColors: [], logoCandidates: [], ogImage: null, favicon: null, blocked: true })

const abs = (href: string | undefined, base: string): string | null => {
  if (!href) return null
  try { const u = new URL(href, base); return /^https?:$/.test(u.protocol) ? u.href : null } catch { return null }
}

export function parseBrandHtml(html: string, pageUrl: string): SiteScrape {
  const $ = cheerio.load(html)
  const title = ($('meta[property="og:title"]').attr('content') || $('title').first().text() || '').trim()
  const description = ($('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content') || '').trim()
  const ogImage = abs($('meta[property="og:image"]').attr('content'), pageUrl)
  const favicon = abs($('link[rel~="icon"]').first().attr('href'), pageUrl) || abs('/favicon.ico', pageUrl)

  const logoCandidates: string[] = []
  $('img').each((_, el) => {
    const src = $(el).attr('src') || ''
    const sig = `${$(el).attr('class') || ''} ${$(el).attr('alt') || ''} ${$(el).attr('id') || ''} ${src}`
    if (/logo/i.test(sig) && !BASE64_PLACEHOLDER.test(src) && !TRACKING.test(src)) {
      const u = abs(src, pageUrl); if (u && !logoCandidates.includes(u)) logoCandidates.push(u)
    }
  })

  const images: string[] = []
  $('img[src]').each((_, el) => {
    const src = $(el).attr('src') || ''
    if (BASE64_PLACEHOLDER.test(src) || src.startsWith('data:') || TRACKING.test(src)) return
    const u = abs(src, pageUrl); if (u && !images.includes(u)) images.push(u)
  })
  if (ogImage && !images.includes(ogImage)) images.unshift(ogImage)

  const videos: string[] = []
  $('video[src], video source[src]').each((_, el) => { const u = abs($(el).attr('src'), pageUrl); if (u && !videos.includes(u)) videos.push(u) })

  const css = $('style').map((_, e) => $(e).text()).get().join('\n') + ' ' + ($('[style]').map((_, e) => $(e).attr('style')).get().join(';'))
  const rawColors = [...new Set((css.match(/#[0-9a-fA-F]{6}\b/g) || []).map((c) => c.toLowerCase()))]
  const theme = $('meta[name="theme-color"]').attr('content')
  if (theme && /^#[0-9a-fA-F]{6}$/.test(theme)) rawColors.unshift(theme.toLowerCase())
  const fonts = [...new Set([...css.matchAll(/font-family\s*:\s*([^;}]+)/gi)].flatMap((m) => m[1].split(',').map((f) => f.trim().replace(/^["']|["']$/g, ''))).filter((f) => f && !/^(inherit|initial|sans-serif|serif|monospace)$/i.test(f)))]

  $('script, style, noscript, svg').remove()
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim().slice(0, 12000)

  return { url: pageUrl, title, description, bodyText, ogImage, favicon, logoCandidates, fonts, rawColors: [...new Set(rawColors)], images: images.slice(0, 40), videos, screenshot: null, blocked: looksBlocked({ title, bodyText }) }
}

export class UnsafeUrlError extends Error {}

/** Fetches a page with the repo's SSRF guard: every hop is validated and the connection pinned to the validated address. */
export async function safeFetchPage(rawUrl: string, timeoutMs = 12_000): Promise<{ html: string; finalUrl: string }> {
  const { checkDestination, createPinnedFetch } = await import('../networkSafety')
  let current = rawUrl
  for (let hop = 0; hop < 5; hop++) {
    const dest: any = await (checkDestination as any)(current, undefined)
    if (!dest.ok) throw new UnsafeUrlError(`URL not allowed (${dest.reason})`)
    const res: Response = await (createPinnedFetch as any)(dest)(current, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BrandStudioBot/1.0)', Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const loc = res.headers.get('location')
      if (!loc) throw new Error('Redirect without location')
      current = new URL(loc, current).href
      continue
    }
    if (!res.ok) throw new Error(`Failed to fetch ${current}: ${res.status}`)
    return { html: (await res.text()).slice(0, 5 * 1024 * 1024), finalUrl: current }
  }
  throw new Error('Too many redirects')
}

export async function scrapeBrandStatic(url: string, fetchPage: typeof safeFetchPage = safeFetchPage, timeoutMs?: number): Promise<SiteScrape> {
  const { html, finalUrl } = await fetchPage(url, timeoutMs)
  const scrape = parseBrandHtml(html, finalUrl)
  return scrape.blocked ? blockedScrape(scrape) : scrape
}

const strs = (v: unknown, max: number): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max) : [])
const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
const urlOrNull = (v: unknown): string | null => (typeof v === 'string' && /^https?:\/\//i.test(v) ? v.slice(0, 2048) : null)

/** A scrape handed back by the client is untrusted input: keep only the known fields, in bounded sizes. */
export function sanitizeSite(raw: any, pageUrl: string): SiteScrape | null {
  if (!raw || typeof raw !== 'object') return null
  const shot = typeof raw.screenshot === 'string' && raw.screenshot.length < 6_000_000 && /^(data:image\/png;base64,)?[A-Za-z0-9+/=]+$/.test(raw.screenshot) ? raw.screenshot : null
  return {
    url: pageUrl, title: str(raw.title, 300), description: str(raw.description, 1000), bodyText: str(raw.bodyText, 12000),
    ogImage: urlOrNull(raw.ogImage), favicon: urlOrNull(raw.favicon),
    logoCandidates: strs(raw.logoCandidates, 5).map(urlOrNull).filter((x): x is string => !!x),
    fonts: strs(raw.fonts, 20).map((f) => f.slice(0, 80)), rawColors: strs(raw.rawColors, 80).map((c) => c.slice(0, 40)),
    images: strs(raw.images, 30).map(urlOrNull).filter((x): x is string => !!x), videos: strs(raw.videos, 10).map(urlOrNull).filter((x): x is string => !!x),
    screenshot: shot, blocked: raw.blocked === true,
  }
}
