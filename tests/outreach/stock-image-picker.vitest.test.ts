// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest"

// The studio's image picker (browsePexelsImages) offers Pexels, Openverse and Wikimedia Commons; the video picker stays Pexels only.
// An openly licensed pick reaches the studio with its credit, and one that needs a credit but has none is not handed on.
const mocks = vi.hoisted(() => {
  const empty = () => Promise.resolve({ items: [], results: [], photos: [], videos: [], hasMore: false })
  return { empty }
})
vi.mock('../../apps/video-outreach/src/lib/pexelsApi.js', () => ({ searchPhotos: mocks.empty, searchVideos: mocks.empty, getCuratedPhotos: mocks.empty, getPopularVideos: mocks.empty, getFeaturedCollections: mocks.empty, getMyCollections: mocks.empty, getCollectionMedia: mocks.empty, clearPexelsCache() {} }))
vi.mock('../../apps/video-outreach/src/lib/pixabayApi.js', () => ({ searchPixabayImages: mocks.empty, searchPixabayVideos: mocks.empty, getCuratedPixabayImages: mocks.empty, getPopularPixabayVideos: mocks.empty, clearPixabayCache() {} }))
vi.mock('../../apps/video-outreach/src/lib/giphyApi.js', () => ({ searchGiphy: mocks.empty, getTrendingGiphy: mocks.empty, clearGiphyCache() {}, normalizeGiphyItem: (x: unknown) => x }))
vi.mock('../../apps/video-outreach/src/lib/loading.js', () => ({ showToast() {} }))

const tabsOf = () => [...document.querySelectorAll('[data-stock-media-browser] [data-provider]')].map((b) => b.getAttribute('data-provider'))
const close = () => document.querySelectorAll('[data-stock-media-browser]').forEach((e) => e.remove())

const openverse = {
  id: 'ov1', type: 'image', source: 'openverse', provider: 'openverse', url: 'https://img.example/a.jpg', thumbnail: 'https://img.example/t.jpg',
  src: { large: 'https://img.example/a.jpg', medium: 'https://img.example/t.jpg' }, photographer: 'Ada', photographer_url: 'https://openverse.example/a',
  license: { code: 'by', label: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/', attributionRequired: true },
  attribution: 'Sunset by Ada, CC BY 4.0, via Openverse', metadata: { user: 'Ada', sourcePage: 'https://openverse.example/a', attribution: 'Sunset by Ada, CC BY 4.0, via Openverse' },
}
const wikimedia = { ...openverse, id: 'wm1', source: 'wikimedia', provider: 'wikimedia', photographer: 'Bo', attribution: 'Bridge by Bo, CC BY-SA 4.0, via Wikimedia Commons', metadata: { user: 'Bo', sourcePage: 'https://commons.example/b', attribution: 'Bridge by Bo, CC BY-SA 4.0, via Wikimedia Commons' }, photographer_url: 'https://commons.example/b', license: { code: 'by-sa', label: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/', attributionRequired: true } }

describe('studio image picker', () => {
  beforeEach(close)

  it('lists Pexels, Openverse and Wikimedia for images and only Pexels for video', async () => {
    const { browsePexelsImages, browsePexelsVideos } = await import('../../apps/video-outreach/src/lib/studioPexels.js')
    await browsePexelsImages({ onSelect() {} })
    expect(tabsOf()).toEqual(['pexels', 'openverse', 'wikimedia'])
    expect(document.querySelector('[data-stock-media-browser] h2')?.textContent).toBe('Stock images')
    close()
    await browsePexelsVideos({ onSelect() {} })
    expect(tabsOf()).toEqual(['pexels'])
    expect(document.querySelector('[data-stock-media-browser] h2')?.textContent).toBe('Pexels Stock Media')
  })

  it('hands an Openverse or Wikimedia pick on with its credit', async () => {
    const { browsePexelsImages } = await import('../../apps/video-outreach/src/lib/studioPexels.js')
    const { buildStockCredit } = await import('../../apps/video-outreach/src/lib/attributionChip.js')
    for (const asset of [openverse, wikimedia]) {
      const onSelect = vi.fn()
      await browsePexelsImages({ onSelect })
      // the browser hands the asset to the studio through the callback it was opened with
      const SM = await import('../../apps/video-outreach/src/components/StockMediaBrowser.js')
      const spy = vi.spyOn(SM.default, 'openStockMediaBrowser')
      await browsePexelsImages({ onSelect })
      spy.mock.calls[0][0].onSelect(asset)
      spy.mockRestore()
      expect(onSelect).toHaveBeenCalledTimes(1)
      const picked = onSelect.mock.calls[0][0]
      expect(picked.attribution).toBe(asset.attribution)
      expect(picked.license.label).toBe(asset.license.label)
      const credit = buildStockCredit(picked)
      expect(credit).toMatchObject({ provider: asset.provider, creditText: asset.attribution, creator: asset.photographer, sourceUrl: asset.metadata.sourcePage, licenseLabel: asset.license.label, attributionRequired: true })
      close()
    }
  })

  it('does not hand on a pick that needs a credit but has none', async () => {
    const SM = await import('../../apps/video-outreach/src/components/StockMediaBrowser.js')
    const { browsePexelsImages } = await import('../../apps/video-outreach/src/lib/studioPexels.js')
    const spy = vi.spyOn(SM.default, 'openStockMediaBrowser')
    const onSelect = vi.fn()
    await browsePexelsImages({ onSelect })
    spy.mock.calls[0][0].onSelect({ ...openverse, attribution: '', metadata: { sourcePage: '' } })
    spy.mockRestore()
    expect(onSelect).not.toHaveBeenCalled()
    close()
  })
})
