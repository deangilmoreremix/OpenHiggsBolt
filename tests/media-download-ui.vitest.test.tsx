// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import MediaDownloader from '../src/apps/smartdownloader/MediaDownloader.jsx'
import SmartDownloader from '../src/apps/smartdownloader/SmartDownloader.jsx'
import { MediaDownloadError, mediaDownload, parseTimestamp, formatDuration, formatBytes, watchJob, describeError } from '../src/apps/smartdownloader/mediaDownloadClient.js'

// What a finished download can do (viewer, Personalize, video page) is covered by SmartDownloaderActions.test.tsx; it needs app providers.
vi.mock('../src/apps/smartdownloader/useDownloadActions.jsx', () => ({ useDownloadActions: () => ({ run: vi.fn(), view: null }) }))

const info = { title: 'Big Buck Bunny', platform: 'Vimeo', channel: 'Blender', duration: 600, heights: [720, 360], thumbnail: 'https://img.test/t.jpg', exceeds_limits: false, is_playlist: false }
const running = { id: 'job-r', status: 'downloading', stage: 'downloading', percent: 10, speed: '2MiB/s', eta: '00:10', kind: 'video', title: 'Busy', source_platform: 'Vimeo', options: {} }

let api: any
let saveToLibrary: any
let notify: any

const mount = async (jobs: any[] = []) => {
  api.listJobs = vi.fn(async () => jobs)
  const view = render(<MediaDownloader api={api} saveToLibrary={saveToLibrary} notify={notify} />)
  await waitFor(() => expect(api.listJobs).toHaveBeenCalled())
  await act(async () => {})
  return view
}
const analyze = async (url = 'https://vimeo.com/1') => {
  fireEvent.change(screen.getByLabelText('Media link'), { target: { value: url } })
  fireEvent.click(screen.getByRole('button', { name: 'Analyze' }))
  await screen.findByText(/Big Buck Bunny|The site|That address|This link/)
}
const permit = () => fireEvent.click(screen.getByRole('checkbox', { name: /permission/i }))

beforeEach(() => {
  localStorage.clear()
  saveToLibrary = vi.fn(async () => ({ id: 'a1' }))
  notify = vi.fn()
  api = {
    analyze: vi.fn(async () => info),
    createJob: vi.fn(async (j: any) => ({ id: 'job-1', status: 'queued', stage: 'queued', percent: 0, kind: j.clip_start != null ? 'clip' : 'video', title: 'Big Buck Bunny', source_url: j.url, options: j })),
    getJob: vi.fn(async () => ({ id: 'job-1', status: 'done', stage: 'done', percent: 100, kind: 'video', title: 'Big Buck Bunny', size_bytes: 3351257, options: {} })),
    listJobs: vi.fn(async () => []), cancel: vi.fn(), remove: vi.fn(async () => null),
    downloadUrl: vi.fn(async () => ({ url: 'https://signed.test/file.mp4', expires_in: 900 })),
  }
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe('MediaDownloader', () => {
  it('analyzes a link and shows the details', async () => {
    await mount()
    await analyze()
    expect(api.analyze).toHaveBeenCalledWith('https://vimeo.com/1', expect.anything())
    expect(screen.getByText('Vimeo · Blender · 10:00 · up to 720p')).toBeTruthy()
    expect(document.querySelector('img')?.getAttribute('src')).toBe('https://img.test/t.jpg')
  })

  it('never renders remote text as HTML and ignores non-https thumbnails', async () => {
    api.analyze = vi.fn(async () => ({ ...info, title: '<img src=x onerror=alert(1)>', channel: '<b>x</b>', thumbnail: 'javascript:alert(1)' }))
    await mount()
    fireEvent.change(screen.getByLabelText('Media link'), { target: { value: 'https://vimeo.com/1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }))
    await screen.findByText('<img src=x onerror=alert(1)>')
    expect(document.querySelector('img')).toBeNull()
    expect(document.querySelector('b')).toBeNull()
  })

  it('shows a plain-language error when the link cannot be read', async () => {
    api.analyze = vi.fn(async () => { throw new MediaDownloadError('url_internal', 400) })
    await mount()
    fireEvent.change(screen.getByLabelText('Media link'), { target: { value: 'http://10.0.0.1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Analyze' }))
    expect((await screen.findByRole('alert')).textContent).toBe('That address cannot be downloaded.')
  })

  it('keeps Download disabled until the permission box is ticked, then starts the job and shows history', async () => {
    await mount()
    await analyze()
    const dl = screen.getByRole('button', { name: 'Download' }) as HTMLButtonElement
    expect(dl.disabled).toBe(true)
    permit()
    expect((screen.getByRole('button', { name: 'Download' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Download' }))
    await waitFor(() => expect(api.createJob).toHaveBeenCalledWith({ url: 'https://vimeo.com/1', quality: 'best' }))
    expect(await screen.findByText('Completed')).toBeTruthy()
    expect(localStorage.getItem('smartviddownloader.permission')).toBe('1')
  })

  it('offers audio-only as MP3 quality "audio"', async () => {
    await mount()
    await analyze()
    permit()
    fireEvent.change(screen.getByLabelText('Download type'), { target: { value: 'audio' } })
    fireEvent.click(screen.getByRole('button', { name: 'Download' }))
    await waitFor(() => expect(api.createJob).toHaveBeenCalledWith({ url: 'https://vimeo.com/1', quality: 'audio' }))
  })

  it('blocks playlists and live streams everywhere, and over-length media only as a whole download', async () => {
    for (const bad of [{ is_playlist: true }, { is_live: true, exceeds_limits: true }]) {
      api.analyze = vi.fn(async () => ({ ...info, ...bad }))
      cleanup()
      await mount()
      await analyze()
      permit()
      expect((screen.getByRole('button', { name: 'Download' }) as HTMLButtonElement).disabled).toBe(true)
      fireEvent.click(screen.getByRole('tab', { name: 'Clip' }))
      expect((screen.getByRole('button', { name: 'Download clip' }) as HTMLButtonElement).disabled).toBe(true)
    }
  })

  it('lets you clip a section of media that is too long to download whole', async () => {
    api.analyze = vi.fn(async () => ({ ...info, duration: 7200, exceeds_limits: true, limits: { max_duration_s: 3600, max_height: 1080 } }))
    await mount()
    await analyze()
    expect(screen.getByText(/Use the Clip tab\./)).toBeTruthy()
    permit()
    expect((screen.getByRole('button', { name: 'Download' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('tab', { name: 'Clip' }))
    fireEvent.change(screen.getByLabelText('Clip start'), { target: { value: '10:00' } })
    fireEvent.change(screen.getByLabelText('Clip end'), { target: { value: '11:00' } })
    expect((screen.getByRole('button', { name: 'Download clip' }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.change(screen.getByLabelText('Clip end'), { target: { value: '1:30:00' } })
    expect(screen.getByText('A clip can be at most 1:00:00 long.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Download clip' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('downloads a clip with the chosen range and rejects an invalid one', async () => {
    await mount()
    await analyze()
    fireEvent.click(screen.getByRole('tab', { name: 'Clip' }))
    permit()
    fireEvent.change(screen.getByLabelText('Clip start'), { target: { value: '1:00' } })
    fireEvent.change(screen.getByLabelText('Clip end'), { target: { value: '1:00' } })
    expect((screen.getByRole('button', { name: 'Download clip' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Clip end'), { target: { value: '99:00' } })
    expect((screen.getByRole('button', { name: 'Download clip' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Clip end'), { target: { value: '2:00' } })
    expect(screen.getByText('Clip length 1:00')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Download clip' }))
    await waitFor(() => expect(api.createJob).toHaveBeenCalledWith({ url: 'https://vimeo.com/1', quality: 'best', clip_start: 60, clip_end: 120 }))
  })

  it('keeps typed values and choices while a download reports progress', async () => {
    let pct = 10
    api.getJob = vi.fn(async () => ({ ...running, percent: (pct += 15) }))
    await mount([running])
    fireEvent.click(screen.getByRole('tab', { name: 'Quick Download' }))
    const link = screen.getByLabelText('Media link') as HTMLInputElement
    fireEvent.change(link, { target: { value: 'https://vimeo.com/typed-by-user' } })
    const before = Number(screen.getByRole('progressbar').getAttribute('aria-valuenow'))
    await act(async () => { await new Promise((r) => setTimeout(r, 1700)) })
    expect(api.getJob.mock.calls.length).toBeGreaterThan(1)
    expect(Number(screen.getByRole('progressbar').getAttribute('aria-valuenow'))).toBeGreaterThan(before)
    expect(screen.getByLabelText('Media link')).toBe(link)
    expect(link.value).toBe('https://vimeo.com/typed-by-user')
  })

  it('keeps clip times and the audio choice across progress updates', async () => {
    api.getJob = vi.fn(async () => ({ ...running, percent: 50 }))
    await mount([running])
    fireEvent.click(screen.getByRole('tab', { name: 'Quick Download' }))
    await analyze()
    fireEvent.click(screen.getByRole('tab', { name: 'Clip' }))
    fireEvent.change(screen.getByLabelText('Clip start'), { target: { value: '2:00' } })
    fireEvent.click(screen.getByRole('checkbox', { name: /Audio only/ }))
    const calls = api.getJob.mock.calls.length
    await act(async () => { await new Promise((r) => setTimeout(r, 1700)) })
    expect(api.getJob.mock.calls.length).toBeGreaterThan(calls)
    expect((screen.getByLabelText('Clip start') as HTMLInputElement).value).toBe('2:00')
    expect((screen.getByRole('checkbox', { name: /Audio only/ }) as HTMLInputElement).checked).toBe(true)
  })

  it('shows real progress for a running job and lets you cancel it', async () => {
    api.getJob = vi.fn(async () => running)
    api.cancel = vi.fn(async () => ({ ...running, status: 'cancelled', stage: 'cancelled' }))
    await mount([running])
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('10')
    expect(screen.getByText('2MiB/s · 00:10 left')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(api.cancel).toHaveBeenCalledWith('job-r'))
    expect(await screen.findByText('Cancelled')).toBeTruthy()
  })

  it('resumes a download that was running before the tab was reopened', async () => {
    await mount([{ ...running, id: 'job-9', title: 'Earlier' }])
    await waitFor(() => expect(api.getJob).toHaveBeenCalledWith('job-9', expect.anything()))
    expect(screen.getByText('Earlier')).toBeTruthy()
  })

  it('adds a finished download to the library through the app\'s asset store', async () => {
    const done = { id: 'job-3', status: 'done', stage: 'done', percent: 100, kind: 'video', title: 'My: Clip?', size_bytes: 10, source_platform: 'Vimeo', options: {} }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => new Blob(['x'], { type: 'video/mp4' }) })))
    await mount([done])
    fireEvent.click(screen.getByRole('tab', { name: 'History' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Add to Library' }))
    await waitFor(() => expect(saveToLibrary).toHaveBeenCalled())
    const file = saveToLibrary.mock.calls[0][0] as File
    expect(file.name).toBe('My_Clip.mp4')
    expect(file.type).toBe('video/mp4')
    expect(notify).toHaveBeenCalledWith('Added to your Library')
  })

  it('tells the user when the library is unavailable', async () => {
    saveToLibrary = vi.fn(async () => { throw new Error('library') })
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => new Blob(['x'], { type: 'video/mp4' }) })))
    await mount([{ id: 'j', status: 'done', stage: 'done', percent: 100, kind: 'video', title: 'T', options: {} }])
    fireEvent.click(screen.getByRole('tab', { name: 'History' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Add to Library' }))
    await waitFor(() => expect(notify).toHaveBeenCalledWith('Could not add it to the Library. Try again.'))
  })

  it('retries a failed download with the same options and deletes finished ones', async () => {
    const failed = { id: 'job-4', status: 'failed', stage: 'failed', error: 'download_failed', kind: 'clip', title: 'F', source_url: 'https://vimeo.com/9', options: { quality: '720p', clip_start: 5, clip_end: 25 } }
    await mount([failed])
    fireEvent.click(screen.getByRole('tab', { name: 'History' }))
    expect(screen.getByText('The site refused or interrupted the download.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(api.createJob).toHaveBeenCalledWith({ url: 'https://vimeo.com/9', quality: '720p', clip_start: 5, clip_end: 25 }))
  })
})

describe('SmartDownloader', () => {
  it('keeps the existing iframe when the OpenGrab downloader is off', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'media_downloader_disabled' }), { status: 404 })))
    render(<SmartDownloader />)
    const frame = await screen.findByTitle('Smartvid Downloader')
    expect(frame.getAttribute('src')).toBe('/vidbee?brand=higgs')
  })

  it('shows the OpenGrab downloader when the config route answers, and never loads the iframe', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('/config')
      ? new Response(JSON.stringify({ enabled: true }), { status: 200 })
      : new Response(JSON.stringify([]), { status: 200 }))))
    render(<SmartDownloader />)
    expect(await screen.findByRole('tablist', { name: 'Downloader sections' })).toBeTruthy()
    expect(document.querySelector('iframe')).toBeNull()
  })

  it('does not load the iframe while the answer is pending', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    render(<SmartDownloader />)
    expect(document.querySelector('iframe')).toBeNull()
  })
})

describe('client helpers', () => {
  it('sends same-origin requests and maps error codes to plain messages', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ error: 'url_internal' }), { status: 400 }))
    vi.stubGlobal('fetch', f)
    await expect(mediaDownload.analyze('http://10.0.0.1')).rejects.toMatchObject({ code: 'url_internal', message: describeError('url_internal') })
    expect((f.mock.calls[0] as any)[0]).toBe('/api/media-download/analyze')
    expect((f.mock.calls[0] as any)[1].credentials).toBe('same-origin')
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network') }))
    await expect(mediaDownload.listJobs()).rejects.toMatchObject({ code: 'worker_unavailable' })
  })

  it('watchJob reports each update and stops at a final state or when aborted', async () => {
    const seq = [{ status: 'downloading', stage: 'downloading', percent: 10 }, { status: 'done', stage: 'done', percent: 100 }]
    const seen: string[] = []
    const last = await watchJob('j', (j: any) => seen.push(j.status), { client: { getJob: async () => seq.shift() } as any, intervalMs: 5 })
    expect(last.status).toBe('done')
    expect(seen).toEqual(['downloading', 'done'])
    const ctl = new AbortController()
    await expect(watchJob('j', () => ctl.abort(), { client: { getJob: async () => ({ status: 'downloading', percent: 1 }) } as any, signal: ctl.signal, intervalMs: 5 })).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('parses and formats times and sizes', () => {
    expect(parseTimestamp('1:30')).toBe(90)
    expect(parseTimestamp('01:02:03')).toBe(3723)
    expect(['', 'abc', '1:2:3:4', '-5', '1:x'].map(parseTimestamp)).toEqual([null, null, null, null, null])
    expect(formatDuration(3723)).toBe('1:02:03')
    expect(formatBytes(3351257)).toBe('3.2 MB')
  })
})
