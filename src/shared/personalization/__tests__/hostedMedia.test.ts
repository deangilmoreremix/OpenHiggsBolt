import { describe, it, expect, vi, beforeEach } from 'vitest'

const saveUploadedFile = vi.fn()
vi.mock('studio/src/lib/assetStore.js', () => ({ saveUploadedFile: (f: File) => saveUploadedFile(f) }))

import { ensureHostedMedia, isBrowserOnlyUrl, isHostedHttps } from '../hostedMedia'

beforeEach(() => {
  saveUploadedFile.mockReset()
  vi.stubGlobal('fetch', vi.fn(async () => ({ blob: async () => new Blob(['x'], { type: 'image/png' }) })))
})

describe('hostedMedia', () => {
  it('keeps an https link as it is', async () => {
    expect(await ensureHostedMedia('https://cdn.test/a.png', 'image')).toBe('https://cdn.test/a.png')
    expect(saveUploadedFile).not.toHaveBeenCalled()
  })
  it('uploads a blob: result and returns the lasting link', async () => {
    saveUploadedFile.mockResolvedValue({ url: 'https://store.test/a.png' })
    expect(await ensureHostedMedia('blob:http://x/1', 'image')).toBe('https://store.test/a.png')
    expect(saveUploadedFile.mock.calls[0][0].type).toBe('image/png')
  })
  it('gives null when the upload fails or the link is not usable', async () => {
    saveUploadedFile.mockResolvedValue(null)
    expect(await ensureHostedMedia('blob:http://x/2', 'video')).toBeNull()
    expect(await ensureHostedMedia('http://insecure.test/a.mp4', 'video')).toBeNull()
  })
  it('reuses the first upload for the same browser-only source', async () => {
    saveUploadedFile.mockResolvedValue({ url: 'https://store.test/b.png' })
    expect(await ensureHostedMedia('blob:http://x/3', 'image')).toBe('https://store.test/b.png')
    expect(await ensureHostedMedia('blob:http://x/3', 'image')).toBe('https://store.test/b.png')
    expect(saveUploadedFile).toHaveBeenCalledTimes(1)
  })
  it('shares one upload between overlapping calls for the same source', async () => {
    let finish: (v: { url: string }) => void = () => {}
    saveUploadedFile.mockReturnValue(new Promise((resolve) => { finish = resolve }))
    const a = ensureHostedMedia('blob:http://x/4', 'image')
    const b = ensureHostedMedia('blob:http://x/4', 'image')
    await new Promise((r) => setTimeout(r, 0))
    finish({ url: 'https://store.test/c.png' })
    expect(await a).toBe('https://store.test/c.png')
    expect(await b).toBe('https://store.test/c.png')
    expect(saveUploadedFile).toHaveBeenCalledTimes(1)
  })
  it('classifies urls', () => {
    expect(isHostedHttps('https://a.test/x')).toBe(true)
    expect(isBrowserOnlyUrl('data:image/png;base64,AA')).toBe(true)
    expect(isBrowserOnlyUrl('https://a.test/x')).toBe(false)
  })
})
