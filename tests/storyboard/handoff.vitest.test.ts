// @vitest-environment jsdom
/**
 * Hand-offs from the Storyboard studio: OpenAI-drawn (data:) frames are uploaded to a web URL first.
 *  - a MuAPI user's frames go through MuAPI; an OpenAI-only user's go to the app's own storage (not lost)
 *  - a hung upload ends the hand-off with the "could not be uploaded" toast instead of stalling it
 *  - a second click while frames are uploading is ignored, not run in parallel
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UPLOAD_TIMEOUT_MS, createHandOff, dataUrlToFile, durableImage } from '../../apps/video-outreach/src/lib/storyboardHandoff.js'

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const deps = (over: Record<string, unknown> = {}) => ({
  hasMuapiKey: () => true,
  uploadViaMuapi: vi.fn(async () => 'https://cdn.example/muapi.png'),
  uploadToStorage: vi.fn(async () => 'https://cdn.example/storage.png'),
  toast: vi.fn(),
  ...over,
})

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('dataUrlToFile', () => {
  it('decodes a base64 data URL into a File of the same type', () => {
    const f = dataUrlToFile(PNG)
    expect(f.type).toBe('image/png')
    expect(f.size).toBeGreaterThan(0)
  })
  it('rejects anything that is not a data URL', () => {
    expect(() => dataUrlToFile('https://x/y.png')).toThrow()
  })
})

describe('durableImage', () => {
  it('leaves a web URL alone and does not upload', async () => {
    const d = deps()
    expect(await durableImage('https://cdn.example/f.png', d)).toBe('https://cdn.example/f.png')
    expect(d.uploadViaMuapi).not.toHaveBeenCalled()
    expect(d.uploadToStorage).not.toHaveBeenCalled()
  })
  it('uploads through MuAPI when the user has a MuAPI key', async () => {
    const d = deps()
    expect(await durableImage(PNG, d)).toBe('https://cdn.example/muapi.png')
    expect(d.uploadViaMuapi).toHaveBeenCalledTimes(1)
    expect(d.uploadToStorage).not.toHaveBeenCalled()
  })
  it('uses the app storage for an OpenAI-only user (no MuAPI key)', async () => {
    const d = deps({ hasMuapiKey: () => false })
    expect(await durableImage(PNG, d)).toBe('https://cdn.example/storage.png')
    expect(d.uploadViaMuapi).not.toHaveBeenCalled()
  })
  it('gives up on a hung upload, aborting its request', async () => {
    let signal: AbortSignal | undefined
    const d = deps({ uploadViaMuapi: vi.fn((_f: File, o: { signal: AbortSignal }) => { signal = o.signal; return new Promise(() => {}) }) })
    const pending = durableImage(PNG, d)
    await vi.advanceTimersByTimeAsync(UPLOAD_TIMEOUT_MS + 10)
    expect(await pending).toBeNull()
    expect(signal?.aborted).toBe(true)
  })
  it('is null when the upload fails', async () => {
    expect(await durableImage(PNG, deps({ uploadViaMuapi: vi.fn(async () => { throw new Error('402') }) }))).toBeNull()
  })
})

describe('createHandOff', () => {
  it('sends the frame with its uploaded URL', async () => {
    const d = deps(); const send = vi.fn()
    await createHandOff(d)(send, 'video', { kind: 'frame', imageUrl: PNG, prompt: 'Pan' })
    expect(send).toHaveBeenCalledWith('video', expect.objectContaining({ imageUrl: 'https://cdn.example/muapi.png' }))
  })
  it('a hung upload ends with the error toast and still sends the text', async () => {
    const d = deps({ uploadViaMuapi: vi.fn(() => new Promise(() => {})) }); const send = vi.fn()
    const run = createHandOff(d)(send, 'video', { kind: 'frame', imageUrl: PNG, prompt: 'Pan' })
    await vi.advanceTimersByTimeAsync(UPLOAD_TIMEOUT_MS + 10)
    await run
    expect(d.toast).toHaveBeenCalledWith(expect.stringContaining('could not be uploaded'), 'warning')
    expect(send).toHaveBeenCalledWith('video', expect.objectContaining({ imageUrl: null, prompt: 'Pan' }))
  })
  it('a plan has an overall deadline: frames still waiting when it passes are sent as text only', async () => {
    const d = deps({ totalMs: 60000, uploadViaMuapi: vi.fn(() => new Promise(() => {})) }); const send = vi.fn()
    const run = createHandOff(d)(send, 'cinema', { kind: 'plan', plan: { frames: [{ imageUrl: PNG, prompt: 'a' }, { imageUrl: PNG, prompt: 'b' }, { imageUrl: PNG, prompt: 'c' }] } })
    await vi.advanceTimersByTimeAsync(60000 + 100)
    await run
    expect(d.uploadViaMuapi).toHaveBeenCalledTimes(2)   // 45 s + the 15 s left; the third is never tried
    const frames = send.mock.calls[0][1].plan.frames
    expect(frames.map((f: { imageUrl: unknown }) => f.imageUrl)).toEqual([null, null, null])
    expect(d.toast).toHaveBeenCalledWith('3 frame images could not be uploaded, so only the text was sent.', 'warning')
  })
  it('ignores a second hand-off while the first is uploading, then allows the next', async () => {
    let release: (u: string) => void = () => {}
    const d = deps({ uploadViaMuapi: vi.fn(() => new Promise<string>((r) => { release = r })) }); const send = vi.fn()
    const handOff = createHandOff(d)
    const first = handOff(send, 'video', { kind: 'frame', imageUrl: PNG })
    await handOff(send, 'video', { kind: 'frame', imageUrl: PNG })
    expect(d.uploadViaMuapi).toHaveBeenCalledTimes(1)
    release('https://cdn.example/one.png'); await first
    expect(send).toHaveBeenCalledTimes(1)
    await handOff(send, 'video', { kind: 'frame', imageUrl: 'https://cdn.example/two.png' })
    expect(send).toHaveBeenCalledTimes(2)
  })
  it('uploads each inline frame of a plan and leaves web URLs alone', async () => {
    const d = deps(); const send = vi.fn()
    await createHandOff(d)(send, 'cinema', { kind: 'plan', plan: { frames: [{ imageUrl: PNG }, { imageUrl: 'https://cdn.example/f.png' }, { imageUrl: null }] } })
    const frames = send.mock.calls[0][1].plan.frames
    expect(frames.map((f: { imageUrl: string | null }) => f.imageUrl)).toEqual(['https://cdn.example/muapi.png', 'https://cdn.example/f.png', null])
    expect(d.uploadViaMuapi).toHaveBeenCalledTimes(1)
  })
})
