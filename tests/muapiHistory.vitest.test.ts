import { describe, it, expect } from 'vitest'
// @ts-expect-error plain JS module
import { historyItemToEntry, mergeLibrary } from '../src/lib/muapiHistory.js'

const done = (id: string, url: string, extra = {}) => ({
  request_id: id, model: 'nano-banana', status: 'completed', created_at: '2026-12-01T10:00:00Z',
  output: { inputs: { prompt: 'a red apple' }, outputs: [url] }, ...extra,
})

describe('historyItemToEntry', () => {
  it('turns a finished job into a Library entry with the right type', () => {
    expect(historyItemToEntry(done('r1', 'https://cdn.example.com/a.png'))).toMatchObject({ id: 'muapi:r1', type: 'image', prompt: 'a red apple', source: 'muapi' })
    expect(historyItemToEntry(done('r2', 'https://cdn.example.com/a.mp4?sig=1')).type).toBe('video')
    expect(historyItemToEntry(done('r3', 'https://cdn.example.com/a.mp3')).type).toBe('audio')
  })

  it('skips failed or running jobs and outputs that are not https links', () => {
    expect(historyItemToEntry(done('r4', 'https://cdn.example.com/a.png', { status: 'failed' }))).toBeNull()
    expect(historyItemToEntry(done('r5', 'https://cdn.example.com/a.png', { status: 'processing' }))).toBeNull()
    expect(historyItemToEntry(done('r6', 'http://cdn.example.com/a.png'))).toBeNull()
    expect(historyItemToEntry({ request_id: 'r7', status: 'completed', output: { outputs: [] } })).toBeNull()
  })
})

describe('mergeLibrary', () => {
  const saved = [{ id: 's1', url: 'https://files.example.com/go/u/1.png', parameters: { source_url: 'https://cdn.example.com/1.png' }, created_at: '2026-12-13T10:00:00Z' }]

  it('drops MuAPI entries already saved, by the saved link or the link it was copied from', () => {
    const muapi = [
      { id: 'muapi:a', url: 'https://cdn.example.com/1.png', created_at: '2026-12-13T09:59:00Z' },
      { id: 'muapi:b', url: 'https://cdn.example.com/2.png', created_at: '2026-12-02T00:00:00Z' },
    ]
    expect(mergeLibrary(saved, muapi).map((i: { id: string }) => i.id)).toEqual(['s1', 'muapi:b'])
  })

  it('lists newest first and shows each link once', () => {
    const muapi = [
      { id: 'muapi:old', url: 'https://cdn.example.com/old.png', created_at: '2026-11-01T00:00:00Z' },
      { id: 'muapi:dup', url: 'https://cdn.example.com/old.png', created_at: '2026-11-01T00:00:00Z' },
      { id: 'muapi:new', url: 'https://cdn.example.com/new.png', created_at: '2026-12-20T00:00:00Z' },
    ]
    expect(mergeLibrary(saved, muapi).map((i: { id: string }) => i.id)).toEqual(['muapi:new', 's1', 'muapi:old'])
  })
})
