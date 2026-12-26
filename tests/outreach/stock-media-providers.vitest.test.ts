// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"

// Stock media: the browser lists Openverse and Wikimedia Commons beside Pexels whenever it is opened for images without a fixed provider list.
// (The studio's own picker, browsePexelsImages, fixes the list to Pexels, so these two are reachable only from callers that do not pass providers.)
// The Pexels / Pixabay / Giphy clients and the loading helper are stood in: only the provider tabs are under test, and some of them pull in Vite-only imports.
const empty = () => Promise.resolve({ items: [], results: [], photos: [], videos: [], hasMore: false })
vi.mock('../../apps/video-outreach/src/lib/pexelsApi.js', () => ({ searchPhotos: empty, searchVideos: empty, getCuratedPhotos: empty, getPopularVideos: empty, getFeaturedCollections: empty, getMyCollections: empty, getCollectionMedia: empty, clearPexelsCache() {} }))
vi.mock('../../apps/video-outreach/src/lib/pixabayApi.js', () => ({ searchPixabayImages: empty, searchPixabayVideos: empty, getCuratedPixabayImages: empty, getPopularPixabayVideos: empty, clearPixabayCache() {} }))
vi.mock('../../apps/video-outreach/src/lib/giphyApi.js', () => ({ searchGiphy: empty, getTrendingGiphy: empty, clearGiphyCache() {}, normalizeGiphyItem: (x: unknown) => x }))
vi.mock('../../apps/video-outreach/src/lib/loading.js', () => ({ showToast() {} }))

const tabsOf = () => [...document.querySelectorAll('[data-stock-media-browser] [data-provider]')].map((b) => b.getAttribute('data-provider'))

describe('stock media providers', () => {
  it('lists Openverse and Wikimedia Commons for an image search, and not for video only', async () => {
    const { openStockMediaBrowser, PROVIDERS } = await import('../../apps/video-outreach/src/components/StockMediaBrowser.js')
    openStockMediaBrowser({ accept: ['image'], onSelect() {}, onCancel() {} })
    expect(tabsOf()).toEqual(expect.arrayContaining([PROVIDERS.PEXELS, PROVIDERS.OPENVERSE, PROVIDERS.WIKIMEDIA]))
    document.querySelectorAll('[data-stock-media-browser]').forEach((e) => e.remove())
    openStockMediaBrowser({ accept: ['video'], onSelect() {}, onCancel() {} })
    expect(tabsOf()).not.toContain(PROVIDERS.OPENVERSE)
    expect(tabsOf()).not.toContain(PROVIDERS.WIKIMEDIA)
    document.querySelectorAll('[data-stock-media-browser]').forEach((e) => e.remove())
  })
})
