import { describe, it, expect } from 'vitest'
import { checkUploadSize, assertUploadSize, uploadTimeoutMs, uploadWithProgress, progressText, isVideoFile, outreachLimitBytes, UPLOADS_BUCKET_LIMIT_BYTES } from '../../apps/video-outreach/src/lib/outreach/uploadGuard.js'
import { uploadOutreachVideo } from '../../apps/video-outreach/src/lib/outreach/uploadStorage.js'
import { withRetry } from '../../apps/video-outreach/src/lib/outreach/retry.js'

const MB = 1024 * 1024
const fakeFile = (size: number, type = 'video/mp4', name = 'a.mp4') => ({ size, type, name }) as any

class FakeXHR {
  static last: FakeXHR
  headers: Record<string, string> = {}
  listeners: Record<string, Function[]> = {}
  upload = { addEventListener: (n: string, f: Function) => { (this.upload as any)[n] = f } } as any
  status = 0; responseText = ''; timeout = 0; aborted = false; sent: any = null; method = ''; url = ''
  constructor() { FakeXHR.last = this }
  open(m: string, u: string) { this.method = m; this.url = u }
  setRequestHeader(k: string, v: string) { this.headers[k] = v }
  addEventListener(n: string, f: Function) { (this.listeners[n] ||= []).push(f) }
  send(b: any) { this.sent = b }
  abort() { this.aborted = true; (this.listeners.abort || []).forEach((f) => f()) }
  fire(n: string) { (this.listeners[n] || []).forEach((f) => f()) }
}

describe('outreach upload size guard', () => {
  it('uses 50 MB for video (smaller than the 100 MB bucket limit)', () => {
    expect(UPLOADS_BUCKET_LIMIT_BYTES).toBe(100 * MB)
    expect(outreachLimitBytes(fakeFile(1))).toBe(50 * MB)
    expect(outreachLimitBytes(fakeFile(1, 'image/png', 'a.png'))).toBe(100 * MB)
  })
  it('detects video by type or extension', () => {
    expect(isVideoFile(fakeFile(1, '', 'clip.MOV'))).toBe(true)
    expect(isVideoFile(fakeFile(1, 'image/png', 'a.png'))).toBe(false)
  })
  it('passes a file at the limit and rejects one over it with MB and advice', () => {
    expect(checkUploadSize(fakeFile(50 * MB)).ok).toBe(true)
    const r: any = checkUploadSize(fakeFile(62.34 * MB), { kind: 'recording' })
    expect(r.ok).toBe(false)
    expect(r.message).toContain('62.3 MB')
    expect(r.message).toContain('50.0 MB')
    expect(r.message).toMatch(/shorter clip/)
    expect((checkUploadSize(fakeFile(60 * MB), { kind: 'file' }) as any).message).toMatch(/compress/)
  })
  it('assertUploadSize throws a TOO_LARGE error that is never retried', async () => {
    let calls = 0
    await expect(withRetry(async () => { calls++; assertUploadSize(fakeFile(80 * MB)) }, { sleep: async () => {} })).rejects.toMatchObject({ code: 'TOO_LARGE' })
    expect(calls).toBe(1)
  })
  it('scales the timeout with the file, between 60 s and 15 min', () => {
    expect(uploadTimeoutMs(0)).toBe(60_000)
    expect(uploadTimeoutMs(5 * MB)).toBeLessThan(uploadTimeoutMs(50 * MB))
    expect(uploadTimeoutMs(50 * MB)).toBeGreaterThan(120_000)
    expect(uploadTimeoutMs(10 ** 12)).toBe(15 * 60_000)
  })
  it('formats progress in MB', () => {
    expect(progressText(21 * MB, 50 * MB)).toBe('Uploading your video… 42% (21.0 of 50.0 MB)')
  })
})

describe('uploadWithProgress', () => {
  const file = fakeFile(10 * MB)
  it('reports progress, sets the timeout, resolves on 2xx', async () => {
    const seen: number[][] = []
    const p = uploadWithProgress('https://x/y', file, { XHR: FakeXHR as any, onProgress: (l, t) => seen.push([l, t]), headers: { apikey: 'k' } })
    const x = FakeXHR.last
    expect(x.timeout).toBe(uploadTimeoutMs(10 * MB))
    expect(x.headers.apikey).toBe('k')
    ;(x.upload as any).progress({ lengthComputable: true, loaded: 5 * MB, total: 10 * MB })
    x.status = 200; x.fire('load')
    await expect(p).resolves.toEqual({ status: 200 })
    expect(seen[0]).toEqual([5 * MB, 10 * MB])
  })
  it('cancel aborts the request and rejects with AbortError', async () => {
    const ac = new AbortController()
    const p = uploadWithProgress('https://x/y', file, { XHR: FakeXHR as any, signal: ac.signal })
    ac.abort()
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
    expect(FakeXHR.last.aborted).toBe(true)
  })
  it('a timeout says so and can be retried; a 413 gives a size message and is not retried', async () => {
    const p = uploadWithProgress('https://x/y', file, { XHR: FakeXHR as any })
    FakeXHR.last.fire('timeout')
    const err: any = await p.catch((e) => e)
    expect(err.message).toMatch(/took too long/)
    const p2 = uploadWithProgress('https://x/y', file, { XHR: FakeXHR as any })
    FakeXHR.last.status = 413; FakeXHR.last.responseText = '{}'; FakeXHR.last.fire('load')
    await expect(p2).rejects.toMatchObject({ status: 413, message: expect.stringMatching(/larger than the storage limit/) })
  })
  it('a dropped connection is reported and retried by withRetry', async () => {
    let n = 0
    const out = await withRetry(async () => {
      n++
      const p = uploadWithProgress('https://x/y', file, { XHR: FakeXHR as any })
      if (n === 1) FakeXHR.last.fire('error'); else { FakeXHR.last.status = 200; FakeXHR.last.fire('load') }
      return p
    }, { sleep: async () => {} })
    expect(out.status).toBe(200)
    expect(n).toBe(2)
  })
})

describe('uploadOutreachVideo', () => {
  const deps = (over = {}) => ({
    getSupabaseUrl: () => 'https://p.supabase.co/', getSupabaseAnonKey: () => 'anon',
    primeSupabaseIdentity: async () => 'jwt', getClerkUserId: () => 'user_1',
    buildObjectPath: (_f: any, owner: string) => `smartvideo/${owner}/x.mp4`, resolveSupabaseBucket: () => 'uploads',
    XHR: FakeXHR, ...over,
  })
  it('refuses an oversize video before sending anything', async () => {
    FakeXHR.last = undefined as any
    await expect(uploadOutreachVideo(fakeFile(51 * MB), { deps: deps() })).rejects.toMatchObject({ code: 'TOO_LARGE' })
    expect(FakeXHR.last).toBeUndefined()
  })
  it('posts to the uploads bucket with the session token and returns the public URL', async () => {
    const p = uploadOutreachVideo(fakeFile(2 * MB), { deps: deps() })
    await new Promise((r) => setTimeout(r, 0))
    const x = FakeXHR.last
    expect(x.method).toBe('POST')
    expect(x.url).toBe('https://p.supabase.co/storage/v1/object/uploads/smartvideo/user_1/x.mp4')
    expect(x.headers.Authorization).toBe('Bearer jwt')
    expect(x.headers['x-upsert']).toBe('false')
    x.status = 200; x.fire('load')
    await expect(p).resolves.toBe('https://p.supabase.co/storage/v1/object/public/uploads/smartvideo/user_1/x.mp4')
  })
  it('uploads as anonymous when there is no verified token', async () => {
    const p = uploadOutreachVideo(fakeFile(1 * MB), { deps: deps({ primeSupabaseIdentity: async () => null }) })
    await new Promise((r) => setTimeout(r, 0))
    expect(FakeXHR.last.url).toContain('/smartvideo/anonymous/')
    expect(FakeXHR.last.headers.Authorization).toBe('Bearer anon')
    FakeXHR.last.status = 200; FakeXHR.last.fire('load')
    await p
  })
})
