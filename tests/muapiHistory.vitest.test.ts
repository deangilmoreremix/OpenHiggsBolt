import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
// @ts-expect-error plain JS module
import { historyItemToEntry, listMuapiHistory, mergeLibrary } from '../src/lib/muapiHistory.js'

const done = (id: string, url: string, extra = {}) => ({
  request_id: id, model: 'nano-banana', status: 'completed', created_at: '2026-12-01T10:00:00Z',
  output: { inputs: { prompt: 'a red apple' }, outputs: [url] }, ...extra,
})

describe('historyItemToEntry', () => {
  it('turns a finished job into a Library entry with the right type', () => {
    expect(historyItemToEntry(done('r1', 'https://cdn.example.com/a.png'))).toMatchObject({ id: 'older:r1', type: 'image', prompt: 'a red apple', source: 'older' })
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
      { id: 'older:a', url: 'https://cdn.example.com/1.png', created_at: '2026-12-13T09:59:00Z' },
      { id: 'older:b', url: 'https://cdn.example.com/2.png', created_at: '2026-12-02T00:00:00Z' },
    ]
    expect(mergeLibrary(saved, muapi).map((i: { id: string }) => i.id)).toEqual(['s1', 'older:b'])
  })

  it('lists newest first and shows each link once', () => {
    const muapi = [
      { id: 'older:old', url: 'https://cdn.example.com/old.png', created_at: '2026-11-01T00:00:00Z' },
      { id: 'older:dup', url: 'https://cdn.example.com/old.png', created_at: '2026-11-01T00:00:00Z' },
      { id: 'older:new', url: 'https://cdn.example.com/new.png', created_at: '2026-12-20T00:00:00Z' },
    ]
    expect(mergeLibrary(saved, muapi).map((i: { id: string }) => i.id)).toEqual(['older:new', 's1', 'older:old'])
  })
})

describe('for every user', () => {
  it('labels older results neutrally, never with the provider name', () => {
    const entry = historyItemToEntry(done('r9', 'https://cdn.example.com/z.png'))
    expect(entry.studio).toBe('library')
    expect(entry.source).toBe('older')
  })

  it('a missing key lists nothing and reports 401, so the Library can stay quiet', async () => {
    await expect(listMuapiHistory('', undefined)).rejects.toMatchObject({ status: 401 })
  })

  it('shows no provider name in the Library page text', () => {
    const src = readFileSync('src/apps/library/Library.jsx', 'utf8')
    const visible = src.split('\n').filter((l) => !/^\s*(\/\/|import )/.test(l)).join('\n')
    // identifiers such as listMuapiHistory are code, not text: look only at quoted strings and JSX text
    const strings = [...visible.matchAll(/'([^'\n]*)'|"([^"\n]*)"|>([^<>{}\n]+)</g)].map((m) => m[1] || m[2] || m[3] || '')
    expect(strings.filter((t) => /muapi/i.test(t))).toEqual([])
  })
})
