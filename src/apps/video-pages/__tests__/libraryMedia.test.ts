import { describe, it, expect, vi } from 'vitest'

vi.mock('studio/src/lib/assetStore.js', () => ({
  listAssets: vi.fn(async ({ kind }: { kind: string }) =>
    kind === 'video' ? [{ id: 'a1', url: 'https://x.test/up.mp4', name: 'upload.mp4', created_at: '2026-12-01T00:00:00Z' }] : []),
}))
vi.mock('@/src/lib/accountGenerations.js', () => ({
  listAccountGenerations: vi.fn(async () => [
    { id: 'g1', url: 'https://x.test/up.mp4', type: 'video', prompt: 'dup', created_at: '2026-12-02T00:00:00Z' },
    { id: 'g2', url: 'https://x.test/vfx.png', type: 'image', prompt: 'a vfx still', studio: 'vfx-studio', created_at: '2026-12-03T00:00:00Z' },
    { id: 'g4', url: 'https://store.test/copy.png', type: 'image', prompt: 'copy', parameters: { source_url: 'https://x.test/vfx.png' }, created_at: '2026-12-02T12:00:00Z' },
    { id: 'g3', url: 'https://x.test/song.mp3', type: 'audio', created_at: '2026-12-04T00:00:00Z' },
  ]),
}))

import { listLibraryMedia } from '../libraryMedia'

describe('listLibraryMedia', () => {
  it('merges the asset library and the account Library, newest first, without duplicates or audio', async () => {
    const rows = await listLibraryMedia()
    expect(rows.map((r) => r.url)).toEqual(['https://x.test/vfx.png', 'https://x.test/up.mp4'])
    expect(rows[0]).toMatchObject({ kind: 'image', studio: 'vfx-studio' })
    expect(rows[1].name).toBe('upload.mp4')
  })
})
