import { describe, it, expect, vi } from 'vitest'

vi.mock('studio/src/lib/assetStore.js', () => ({
  listAssets: vi.fn(async ({ kind }: { kind: string }) =>
    kind === 'video'
      ? [{ id: 'a1', url: 'https://x.test/up.mp4', name: 'upload.mp4', created_at: '2026-12-01T00:00:00Z' },
         { id: 'a2', url: 'https://provider.test/clip.mp4', name: 'clip', created_at: '2026-12-01T06:00:00Z' }]
      : []),
}))
vi.mock('@/src/lib/accountGenerations.js', () => ({
  listAccountGenerations: vi.fn(async () => [
    { id: 'g1', url: 'https://x.test/up.mp4', type: 'video', prompt: 'dup', created_at: '2026-12-02T00:00:00Z' },
    { id: 'g2', url: 'https://x.test/vfx.png', type: 'image', prompt: 'a vfx still', studio: 'vfx-studio', created_at: '2026-12-03T00:00:00Z' },
    { id: 'g4', url: 'https://store.test/copy.png', type: 'image', prompt: 'copy', parameters: { source_url: 'https://x.test/vfx.png', stored: true }, created_at: '2026-12-02T12:00:00Z' },
    { id: 'g5', url: 'https://store.test/clip.mp4', type: 'video', parameters: { source_url: 'https://provider.test/clip.mp4', stored: true }, created_at: '2026-12-01T07:00:00Z' },
    { id: 'g3', url: 'https://x.test/song.mp3', type: 'audio', created_at: '2026-12-04T00:00:00Z' },
  ]),
}))

import { listLibraryMedia } from '../libraryMedia'

describe('listLibraryMedia', () => {
  it('merges the asset library and the account Library, newest first, without duplicates or audio', async () => {
    const rows = await listLibraryMedia()
    expect(rows.map((r) => r.url)).toEqual(['https://x.test/vfx.png', 'https://store.test/clip.mp4', 'https://x.test/up.mp4'])
    expect(rows[0]).toMatchObject({ kind: 'image', studio: 'vfx-studio' })
    // a provider link in the asset library and its durable account copy are one item: the durable address, the asset's name
    expect(rows[1]).toMatchObject({ url: 'https://store.test/clip.mp4', name: 'clip' })
    expect(rows[2].name).toBe('upload.mp4')
  })
})
