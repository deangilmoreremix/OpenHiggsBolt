// Brand Studio site scrape: headless Chromium first (screenshot, computed colours/fonts, lazy media), then a plain
// HTTP read when the browser is unavailable, blocked or got a thin page. One shared time budget for both stages.
import { blockedScrape, isThin, looksBlocked, mergeScrapes, scrapeBrandStatic, UnsafeUrlError, type SiteScrape } from './staticScrape'

export const SCRAPE_TOTAL_BUDGET_MS = 25_000

type BrowserScrape = (url: string) => Promise<SiteScrape>
type StaticScrape = (url: string, timeoutMs: number) => Promise<SiteScrape>

/** Chromium is loaded lazily: it is only on the server bundle's path when a scrape actually runs. */
const defaultBrowser: BrowserScrape = async (url) => {
  const mod = await import('../../server/browserDiscovery')
  try {
    return (await mod.scrapeBrandSite(url)) as SiteScrape
  } catch (error) {
    if (error instanceof mod.BrowserSsrfError) throw new UnsafeUrlError(error.message)
    throw error
  }
}
const defaultStatic: StaticScrape = (url, timeoutMs) => scrapeBrandStatic(url, undefined, timeoutMs)

export async function scrapeSite(
  url: string,
  deps: { browser?: BrowserScrape; statik?: StaticScrape; now?: () => number; budgetMs?: number } = {},
): Promise<SiteScrape | null> {
  const { browser = defaultBrowser, statik = defaultStatic, now = Date.now, budgetMs = SCRAPE_TOTAL_BUDGET_MS } = deps
  const started = now()
  let data: SiteScrape | null = null
  try {
    data = await browser(url)
  } catch (error) {
    if (error instanceof UnsafeUrlError) throw error
    console.warn('[brand-scrape] browser scrape failed:', error instanceof Error ? error.message.split('\n')[0] : String(error))
  }

  // Sites that block headless Chromium usually still answer a plain request; a thin client-rendered shell gets the same look.
  const blocked = looksBlocked(data)
  if (blocked || isThin(data)) {
    const left = budgetMs - (now() - started)
    const fallback = left > 1_500 ? await statik(url, Math.min(8_000, left - 500)).catch((e) => { if (e instanceof UnsafeUrlError) throw e; return null }) : null
    if (fallback && !looksBlocked(fallback) && (blocked || fallback.bodyText.length > (data?.bodyText.length ?? 0))) {
      // A block page's screenshot, colours and fonts are never kept.
      data = blocked || !data ? fallback : mergeScrapes(data, fallback)
    } else if (blocked && data) {
      data = blockedScrape(data)
    }
  }
  return data
}
