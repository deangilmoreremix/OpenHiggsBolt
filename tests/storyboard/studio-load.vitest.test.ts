// @vitest-environment jsdom
/**
 * Loading a saved storyboard while the studio waits on the network (the studio itself is the real module, mounted in jsdom).
 *  - a load that finishes after the board changed is dropped, not applied over newer work
 *  - a stalled account connection no longer keeps a project saved on this device from opening
 *  - the server fallback says "did not answer in time" for a timeout and "No saved storyboard" for a real 404
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const toast = vi.hoisted(() => vi.fn())
vi.mock('../../apps/video-outreach/src/lib/loading.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  showToast: toast,
}))
const ent = vi.hoisted(() => ({ gate: null as null | Promise<boolean> }))
vi.mock('../../apps/video-outreach/src/lib/clerkEntitlements.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  requireEntitlement: async () => (ent.gate ? ent.gate : true),
}))

const media = vi.hoisted(() => ({
  onUpload: null as null | ((key: string, file: unknown) => Promise<void>),
  resolved: [] as unknown[][],
  gate: null as null | Promise<void>,
}))
vi.mock('../../apps/video-outreach/src/lib/attachmentToolbar.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  createAttachmentToolbar: (opts: { onUpload: (key: string, file: unknown) => Promise<void> }) => { media.onUpload = opts.onUpload },
}))
vi.mock('../../apps/video-outreach/src/lib/muapiStudioMedia.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ingestStudioUpload: async (file: { name: string }) => ({ url: `https://x/${file.name}`, assetId: file.name }),
  resolveMuapiMediaRefs: async (refs: unknown[]) => {
    media.resolved.push(...refs)
    if (media.gate) await media.gate
    return refs.map((r) => (r as { url: string }).url)
  },
}))

const gtm = vi.hoisted(() => ({ calls: [] as Array<{ onApply: (p: string) => void; base: string }> }))
vi.mock('../../apps/video-outreach/src/lib/uiIntegration.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  openGTMPromptModal: (_app: string, onApply: (p: string) => void, ctx?: { basePrompt?: string }) => { gtm.calls.push({ onApply, base: ctx?.basePrompt ?? '' }) },
}))

const history = vi.hoisted(() => ({ calls: [] as unknown[][] }))
vi.mock('../../apps/video-outreach/src/lib/generationHistory.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  registerGeneration: (...a: unknown[]) => { history.calls.push(a) },
}))

const engine = vi.hoisted(() => ({ generate: null as null | ((...a: unknown[]) => Promise<string>) }))
vi.mock('../../apps/video-outreach/src/lib/storyboardEngine.js', async (importOriginal) => {
  const real = await importOriginal<Record<string, (...a: unknown[]) => unknown>>()
  return { ...real, generateFrameImage: (...a: unknown[]) => (engine.generate ? engine.generate(...a) : real.generateFrameImage(...a)) }
})

const cloudApi = vi.hoisted(() => ({ save: null as null | ((...a: unknown[]) => Promise<unknown>), deleted: [] as unknown[], deleteFails: false, deleteHangs: false, deleteResult: undefined as number | undefined, listRows: [] as Array<{ name: string; updated_at: string }>, listFails: false, deleteArgs: [] as unknown[] }))
vi.mock('../../apps/video-outreach/src/lib/storyboardCloud.js', async (importOriginal) => {
  const real = await importOriginal<Record<string, (...a: unknown[]) => unknown>>()
  return {
    ...real,
    listCloudProjects: async () => { if (cloudApi.listFails) throw new Error('offline'); return cloudApi.listRows },
    saveCloudProject: (...a: unknown[]) => (cloudApi.save ? cloudApi.save(...a) : real.saveCloudProject(...a)),
    deleteCloudProject: async (_client: unknown, name: unknown, opts: unknown) => {
      cloudApi.deleteArgs.push(opts)
      if (cloudApi.deleteFails) throw new Error('network down')
      if (cloudApi.deleteHangs) return new Promise(() => {})
      cloudApi.deleted.push(name)
      return cloudApi.deleteResult
    },
  }
})

type Studio = HTMLElement & { cleanup?: () => void }
const noCloud = async () => ({ client: null, reason: 'not_configured' })

async function mount(cloudProvider: () => Promise<unknown> = noCloud): Promise<Studio> {
  const { StoryboardStudio } = await import('../../apps/video-outreach/src/components/StoryboardStudio.js')
  const el = StoryboardStudio({ cloudProvider }) as Studio
  document.body.appendChild(el)
  return el
}
const projectBox = (el: Studio) => el.querySelector('input[aria-label="Project name"]') as HTMLInputElement
const loadButton = (el: Studio) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Load') as HTMLButtonElement
const frameBoxes = (el: Studio) => [...el.querySelectorAll('textarea')].filter((t) => !t.id.startsWith('vi-')) as HTMLTextAreaElement[]
const toasts = () => toast.mock.calls.map((c) => String(c[0]))
const flush = () => vi.advanceTimersByTimeAsync(50)

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  toast.mockClear()
  vi.stubGlobal('indexedDB', { open: () => ({}) })
})
afterEach(() => {
  ent.gate = null
  engine.generate = null
  cloudApi.save = null
  cloudApi.deleteResult = undefined
  cloudApi.listRows = []
  cloudApi.listFails = false
  cloudApi.deleteFails = false
  cloudApi.deleteHangs = false
  cloudApi.deleted.length = 0
  cloudApi.deleteArgs.length = 0
  history.calls.length = 0
  media.gate = null
  media.resolved.length = 0
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Storyboard studio: Load while waiting on the network', () => {
  it('drops a server load that finishes after an unnamed board was edited', async () => {
    let finish: (v: unknown) => void = () => {}
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { finish = resolve })))
    const el = await mount()
    ;(el.querySelector('#start-blank') as HTMLButtonElement).click()
    await flush()
    projectBox(el).value = 'Ghost'
    loadButton(el).click()
    await flush()
    const box = frameBoxes(el)[0]
    box.value = 'MY NEW WORK'
    box.dispatchEvent(new Event('input', { bubbles: true }))
    finish({ ok: true, json: async () => ({ frames: [{ prompt: 'SERVER BOARD', shot: 'Wide' }], brief: { premise: 'x' } }) })
    await flush()
    expect(toasts().some((m) => m.includes('The board changed while "Ghost" was loading'))).toBe(true)
    expect(frameBoxes(el)[0].value).toBe('MY NEW WORK')
    el.cleanup?.()
  })

  it('opens a project saved on this device after the account connection stalls', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Harbor: { name: 'Harbor', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'DEVICE COPY', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    const el = await mount(() => new Promise(() => {}))   // the account connection never answers
    projectBox(el).value = 'Harbor'
    loadButton(el).click()
    await vi.advanceTimersByTimeAsync(9000)
    expect(toasts().some((m) => m.startsWith('Loaded "Harbor"'))).toBe(false)
    await vi.advanceTimersByTimeAsync(2000)
    expect(toasts().some((m) => m.startsWith('Loaded "Harbor"'))).toBe(true)
    expect(frameBoxes(el)[0].value).toBe('DEVICE COPY')
    el.cleanup?.()
  })

  it('says the account did not answer for a project that exists only in the account', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })))
    const el = await mount(() => new Promise(() => {}))
    projectBox(el).value = 'Remote only'
    loadButton(el).click()
    await vi.advanceTimersByTimeAsync(11000)
    expect(toasts().some((m) => m.includes('Your account did not answer in time'))).toBe(true)
    expect(toasts().some((m) => m.includes('No saved storyboard'))).toBe(false)
    el.cleanup?.()
  })

  it('reports a server timeout as a timeout, and a real 404 as not found', async () => {
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: { signal?: AbortSignal }) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
    })))
    const el = await mount()
    projectBox(el).value = 'Ghost'
    loadButton(el).click()
    await vi.advanceTimersByTimeAsync(11000)
    expect(toasts().some((m) => m.includes('The server did not answer in time'))).toBe(true)
    expect(toasts().some((m) => m.includes('No saved storyboard'))).toBe(false)

    toast.mockClear()
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })))
    loadButton(el).click()
    await flush()
    expect(toasts().some((m) => m.includes('No saved storyboard named "Ghost"'))).toBe(true)
    el.cleanup?.()
  })

  it('does not rewrite an unchanged project when Load follows a finished autosave', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Harbor: { name: 'Harbor', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'DEVICE COPY', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    const el = await mount()
    projectBox(el).value = 'Harbor'
    loadButton(el).click()
    await flush()
    const box = frameBoxes(el)[0]
    box.value = 'EDITED ONCE'
    box.dispatchEvent(new Event('input', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(2000)   // the autosave has run
    const stamp = () => JSON.parse(localStorage.getItem('storyboard_projects_v1') || '{}').Harbor.updatedAt
    const saved = stamp()
    expect(saved).not.toBe('2026-01-01T00:00:00.000Z')
    await vi.advanceTimersByTimeAsync(3000)
    loadButton(el).click()                    // reload with nothing new to save
    await flush()
    expect(stamp()).toBe(saved)
    // an edit made after that is still written by the next Load
    const again = frameBoxes(el)[0]
    again.value = 'EDITED TWICE'
    again.dispatchEvent(new Event('input', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(0)
    loadButton(el).click()
    await flush()
    expect(JSON.stringify(JSON.parse(localStorage.getItem('storyboard_projects_v1') || '{}').Harbor)).toContain('EDITED TWICE')
    el.cleanup?.()
  })

  it('starts a loaded project with fresh undo history and its own defaults', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      A: { name: 'A', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'BOARD A', shot: 'Wide' }], brief: { premise: 'a', cta: 'Buy A now', targetAudience: 'Gen Z' }, settings: { negativePrompt: 'blurry', seed: 7 } },
      B: { name: 'B', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'BOARD B', shot: 'Wide' }], brief: { premise: 'b' } },
    }))
    const el = await mount()
    const field = (id: string) => (el.querySelector(id) as HTMLInputElement).value
    projectBox(el).value = 'A'
    loadButton(el).click()
    await flush()
    expect(field('#vi-cta')).toBe('Buy A now')
    projectBox(el).value = 'B'
    loadButton(el).click()
    await flush()
    expect(frameBoxes(el)[0].value).toBe('BOARD B')
    // B leaves the call to action and audience out, so A's must not carry over
    expect(field('#vi-cta')).toBe('')
    expect(field('#vi-targetAudience')).toBe('')
    // Undo has nothing to go back to, and B is not overwritten with A's frames
    const undo = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Undo')) as HTMLButtonElement
    expect(undo).toBeTruthy()
    undo.click()
    await vi.advanceTimersByTimeAsync(3000)
    expect(frameBoxes(el)[0].value).toBe('BOARD B')
    expect(JSON.stringify(JSON.parse(localStorage.getItem('storyboard_projects_v1') || '{}').B)).not.toContain('BOARD A')
    el.cleanup?.()
  })

  it('keeps a remote reference image when storage is full and only its thumbnail is inline', async () => {
    const big = 'data:image/png;base64,' + 'A'.repeat(50)
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Ref: { name: 'Ref', updatedAt: '2026-01-01T00:00:00.000Z', brief: { premise: 'x' }, frames: [{
        prompt: 'WITH REFS', shot: 'Wide',
        referenceImages: [{ url: 'https://cdn.example/a.png', thumbnail: big }, { url: big, thumbnail: big }],
      }] },
    }))
    const el = await mount()
    projectBox(el).value = 'Ref'
    loadButton(el).click()
    await flush()
    // the browser refuses any save that still carries inline image data
    const real = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === 'storyboard_projects_v1' && v.includes('data:image')) throw new Error('QuotaExceededError')
      return real.call(this, k, v)
    })
    const box = frameBoxes(el)[0]
    box.value = 'EDITED WITH REFS'
    box.dispatchEvent(new Event('input', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(2000)
    const saved = JSON.parse(localStorage.getItem('storyboard_projects_v1') || '{}').Ref
    expect(saved.frames[0].prompt).toBe('EDITED WITH REFS')
    expect(saved.frames[0].referenceImages).toEqual([{ url: 'https://cdn.example/a.png', thumbnail: 'https://cdn.example/a.png' }])
    expect(toasts().some((m) => m.includes('without 1 large image'))).toBe(true)
    vi.restoreAllMocks()
    el.cleanup?.()
  })

  it('a successful manual Save clears the failed-autosave marker, so the next Load does not rewrite the copy', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Harbor: { name: 'Harbor', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'DEVICE COPY', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    const el = await mount()
    projectBox(el).value = 'Harbor'
    loadButton(el).click()
    await flush()
    const real = Storage.prototype.setItem
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === 'storyboard_projects_v1') throw new Error('QuotaExceededError')
      return real.call(this, k, v)
    })
    const box = frameBoxes(el)[0]
    box.value = 'EDITED'
    box.dispatchEvent(new Event('input', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(2000)      // the autosave fails
    spy.mockRestore()                            // storage works again
    const save = [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Save') as HTMLButtonElement
    save.click()
    await vi.advanceTimersByTimeAsync(100)
    const stamp = () => JSON.parse(localStorage.getItem('storyboard_projects_v1') || '{}').Harbor.updatedAt
    const saved = stamp()
    expect(JSON.stringify(JSON.parse(localStorage.getItem('storyboard_projects_v1') || '{}').Harbor)).toContain('EDITED')
    await vi.advanceTimersByTimeAsync(3000)
    loadButton(el).click()
    await flush()
    expect(stamp()).toBe(saved)
    el.cleanup?.()
  })

  it('does not recreate the unsaved-board draft after the board is saved under a name', async () => {
    const el = await mount()
    ;(el.querySelector('#start-blank') as HTMLButtonElement).click()
    await flush()
    const box = frameBoxes(el)[0]
    box.value = 'SAVED SOON'
    box.dispatchEvent(new Event('input', { bubbles: true }))   // arms the unnamed-board draft timer
    projectBox(el).value = 'Named'
    const save = [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Save') as HTMLButtonElement
    save.click()                                               // saved inside the 1.5 s autosave delay
    await vi.advanceTimersByTimeAsync(4000)
    expect(JSON.parse(localStorage.getItem('storyboard_projects_v1') || '{}').Named).toBeTruthy()
    expect(localStorage.getItem('storyboard_unsaved_draft_v1')).toBeNull()
    el.cleanup?.()
    expect(localStorage.getItem('storyboard_unsaved_draft_v1')).toBeNull()
  })

  it('does not bring a project back when its cloud save finishes after the project was deleted', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Doomed: { name: 'Doomed', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'GONE SOON', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    let finishSave: (v: unknown) => void = () => {}
    cloudApi.save = () => new Promise((resolve) => { finishSave = resolve })
    vi.stubGlobal('confirm', () => true)
    const el = await mount(async () => ({ client: {}, reason: 'ready' }))
    await flush()
    projectBox(el).value = 'Doomed'
    loadButton(el).click()
    await flush()
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement
    button('Save').click()                       // the cloud save starts and stays in flight
    await flush()
    button('Delete').click()
    await flush()
    expect(JSON.parse(localStorage.getItem('storyboard_projects_v1') || '{}').Doomed).toBeUndefined()
    finishSave({ updatedAt: '2026-02-02T00:00:00.000Z', frameCount: 1 })   // the save response arrives late
    await vi.advanceTimersByTimeAsync(100)
    expect(JSON.parse(localStorage.getItem('storyboard_projects_v1') || '{}').Doomed).toBeUndefined()
    // the row the late save wrote on the server is taken out again
    expect(cloudApi.deleted).toContain('Doomed')
    cloudApi.save = null
    cloudApi.deleted.length = 0
    el.cleanup?.()
  })

  it('starts a loaded project from the opening video type, tone, length, frame count and aspect ratio when its record leaves them out', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Full: { name: 'Full', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'FULL', shot: 'Wide' }], selectedAr: '4:5', layout: 'vertical',
        brief: { premise: 'p', videoType: 'tutorial', tone: 'playful', duration: 120, frameCount: 9 } },
      Bare: { name: 'Bare', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'BARE', shot: 'Wide' }], brief: { premise: 'q' } },
    }))
    const el = await mount()
    const field = (id: string) => (el.querySelector(id) as HTMLInputElement).value
    const opening = { videoType: field('#vi-videoType'), tone: field('#vi-tone'), duration: field('#vi-duration'), frameCount: field('#vi-frameCount'), ar: el.querySelector('#ar-btn-label')?.textContent, layout: (el.querySelector('select[aria-label="Layout"]') as HTMLSelectElement | null)?.value }
    projectBox(el).value = 'Full'
    loadButton(el).click()
    await flush()
    expect(field('#vi-duration')).toBe('120')
    expect(el.querySelector('#ar-btn-label')?.textContent).toBe('4:5')
    projectBox(el).value = 'Bare'
    loadButton(el).click()
    await flush()
    expect(field('#vi-videoType')).toBe(opening.videoType)
    expect(field('#vi-tone')).toBe(opening.tone)
    expect(field('#vi-duration')).toBe(opening.duration)
    expect(field('#vi-frameCount')).toBe(opening.frameCount)
    expect(el.querySelector('#ar-btn-label')?.textContent).toBe(opening.ar)
    el.cleanup?.()
  })

  it('does not carry a GTM concept from one project to the next', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      A: { name: 'A', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'ALPHA scene', shot: 'Wide' }], brief: { premise: 'a' } },
      B: { name: 'B', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'BETA scene', shot: 'Wide' }], brief: { premise: 'b' } },
    }))
    gtm.calls.length = 0
    const el = await mount()
    const openGtm = async () => {
      ;(el.querySelector('[data-enhance="gtm"]') as HTMLElement).click()
      await vi.dynamicImportSettled()
      await vi.advanceTimersByTimeAsync(50)
      return gtm.calls[gtm.calls.length - 1]
    }
    projectBox(el).value = 'A'
    loadButton(el).click()
    await flush()
    const first = await openGtm()
    expect(first.base).toContain('ALPHA')
    first.onApply('OLD CONCEPT FOR A')            // GTM Boost applied to project A
    expect((await openGtm()).base).toBe('OLD CONCEPT FOR A')
    projectBox(el).value = 'B'
    loadButton(el).click()
    await flush()
    const second = await openGtm()
    expect(second.base).toContain('BETA')
    expect(second.base).not.toContain('OLD CONCEPT')
    el.cleanup?.()
  })

  it('keeps a project listed and says so when taking out its late cloud copy fails', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Stuck: { name: 'Stuck', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'STUCK', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    let finishSave: (v: unknown) => void = () => {}
    cloudApi.save = () => new Promise((resolve) => { finishSave = resolve })
    cloudApi.deleteFails = true
    cloudApi.deleteArgs.length = 0
    vi.stubGlobal('confirm', () => true)
    const el = await mount(async () => ({ client: {}, reason: 'ready' }))
    await flush()
    projectBox(el).value = 'Stuck'
    loadButton(el).click()
    await flush()
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement
    button('Save').click()
    await flush()
    button('Delete').click()
    await flush()
    finishSave({ updatedAt: '2026-03-03T00:00:00.000Z', frameCount: 1 })
    await vi.advanceTimersByTimeAsync(100)
    // only the revision that save wrote is targeted, and the failure is reported, not hidden
    expect(cloudApi.deleteArgs).toContainEqual({ updatedAt: '2026-03-03T00:00:00.000Z' })
    expect(el.querySelector('#sync-status')?.textContent).toContain('Could not remove "Stuck"')
    expect(el.querySelector('#sync-status')?.textContent).not.toContain('Deleted')
    expect(el.querySelector('#storyboard-project-list')?.innerHTML ?? document.querySelector('#storyboard-project-list')?.innerHTML).toContain('Stuck')
    cloudApi.save = null
    cloudApi.deleteFails = false
    cloudApi.deleted.length = 0
    el.cleanup?.()
  })

  it('gives up on a late cloud copy that cannot be removed in time and says so instead of syncing forever', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Hangs: { name: 'Hangs', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'HANGS', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    let finishSave: (v: unknown) => void = () => {}
    cloudApi.save = () => new Promise((resolve) => { finishSave = resolve })
    cloudApi.deleteHangs = true
    vi.stubGlobal('confirm', () => true)
    const el = await mount(async () => ({ client: {}, reason: 'ready' }))
    await flush()
    projectBox(el).value = 'Hangs'
    loadButton(el).click()
    await flush()
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement
    button('Save').click()
    await flush()
    button('Delete').click()
    await flush()
    finishSave({ updatedAt: '2026-03-03T00:00:00.000Z', frameCount: 1 })
    await vi.advanceTimersByTimeAsync(100)
    // the delete has not answered: still waiting, nothing claimed yet
    expect(el.querySelector('#sync-status')?.textContent).toContain('Syncing')
    await vi.advanceTimersByTimeAsync(10000)
    expect(el.querySelector('#sync-status')?.textContent).toContain('Could not remove "Hangs"')
    expect(el.querySelector('#sync-status')?.textContent).not.toContain('Deleted')
    expect(el.querySelector('#sync-status')?.textContent).not.toContain('Syncing')
    cloudApi.save = null
    cloudApi.deleteHangs = false
    el.cleanup?.()
  })

  it('leaves the cloud row alone when a newer save for the same name started after the delete', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Again: { name: 'Again', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'AGAIN', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    const finishers: Array<(v: unknown) => void> = []
    cloudApi.save = () => new Promise((resolve) => { finishers.push(resolve) })
    cloudApi.deleted.length = 0
    vi.stubGlobal('confirm', () => true)
    const el = await mount(async () => ({ client: {}, reason: 'ready' }))
    await flush()
    projectBox(el).value = 'Again'
    loadButton(el).click()
    await flush()
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement
    button('Save').click()                       // first save, in flight
    await flush()
    button('Delete').click()
    await flush()
    projectBox(el).value = 'Again'
    button('Save').click()                       // the user saves the board still on screen again
    await flush()
    expect(finishers.length).toBe(2)
    finishers[0]({ updatedAt: '2026-04-04T00:00:00.000Z', frameCount: 1 })   // the first, older save lands
    await vi.advanceTimersByTimeAsync(100)
    expect(cloudApi.deleted).not.toContain('Again')   // it waits for the newer save instead of deleting its row
    finishers[1]({ updatedAt: '2026-04-05T00:00:00.000Z', frameCount: 1 })   // the newer save lands: its row is kept
    await vi.advanceTimersByTimeAsync(100)
    expect(cloudApi.deleted).not.toContain('Again')
    cloudApi.save = null
    el.cleanup?.()
  })

  it('still takes the deleted revision out when the newer save for the same name fails', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Retry: { name: 'Retry', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'RETRY', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    const calls: Array<{ resolve: (v: unknown) => void; reject: (e: unknown) => void }> = []
    cloudApi.save = () => new Promise((resolve, reject) => { calls.push({ resolve, reject }) })
    cloudApi.deleted.length = 0
    vi.stubGlobal('confirm', () => true)
    const el = await mount(async () => ({ client: {}, reason: 'ready' }))
    await flush()
    projectBox(el).value = 'Retry'
    loadButton(el).click()
    await flush()
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement
    button('Save').click()
    await flush()
    button('Delete').click()
    await flush()
    projectBox(el).value = 'Retry'
    button('Save').click()
    await flush()
    calls[0].resolve({ updatedAt: '2026-05-05T00:00:00.000Z', frameCount: 1 })
    await vi.advanceTimersByTimeAsync(100)
    expect(cloudApi.deleted).not.toContain('Retry')                 // waiting on the newer save
    calls[1].reject(Object.assign(new Error('offline'), { code: 'error' }))   // it never lands
    await vi.advanceTimersByTimeAsync(100)
    expect(cloudApi.deleted).toContain('Retry')                     // so the deleted revision does not stay on the account
    cloudApi.save = null
    cloudApi.deleted.length = 0
    el.cleanup?.()
  })

  it('does not report Deleted when the scoped delete matched no row', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Moved: { name: 'Moved', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'MOVED', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    let finishSave: (v: unknown) => void = () => {}
    cloudApi.save = () => new Promise((resolve) => { finishSave = resolve })
    cloudApi.deleteResult = 0
    cloudApi.listRows = [{ name: 'Moved', updated_at: '2026-07-07T00:00:00.000Z' }]   // a newer revision is on the account
    vi.stubGlobal('confirm', () => true)
    const el = await mount(async () => ({ client: {}, reason: 'ready' }))
    await flush()
    projectBox(el).value = 'Moved'
    loadButton(el).click()
    await flush()
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement
    button('Save').click()
    await flush()
    button('Delete').click()
    await flush()
    finishSave({ updatedAt: '2026-06-06T00:00:00.000Z', frameCount: 1 })
    await vi.advanceTimersByTimeAsync(100)
    const status = el.querySelector('#sync-status')?.textContent ?? ''
    expect(status).toContain('changed on your account')
    expect(status).not.toMatch(/^Deleted/)
    cloudApi.save = null
    cloudApi.deleteResult = undefined
    cloudApi.listRows = []
    cloudApi.deleted.length = 0
    el.cleanup?.()
  })


  it('does not leave a copy of a queued frame stuck on Queued after the queue ends', async () => {
    const { apiKeyManager } = await import('../../apps/video-outreach/src/lib/apiKeyManager.js')
    vi.spyOn(apiKeyManager, 'hasMuapiKey').mockReturnValue(true)
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Copy: { name: 'Copy', updatedAt: '2026-01-01T00:00:00.000Z', frames: [1, 2, 3, 4].map((n) => ({ id: `c${n}`, prompt: `COPY${n}`, shot: 'Wide' })), brief: { premise: 'x' } },
    }))
    const finish: Array<(u: string) => void> = []
    engine.generate = () => new Promise((resolve) => { finish.push(resolve as (u: string) => void) })
    const el = await mount()
    projectBox(el).value = 'Copy'
    loadButton(el).click()
    await flush()
    ;[...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Generate all frames')!.click()
    await flush()
    // frame 4 is still waiting in the queue: copy it
    ;(el.querySelectorAll('button[aria-label="Duplicate frame"]')[3] as HTMLButtonElement).click()
    await flush()
    for (let i = 0; i < 12; i += 1) { finish.splice(0).forEach((f) => f('https://img.test/x.png')); await vi.advanceTimersByTimeAsync(200) }
    const copy = el.querySelector('button[aria-label="Generate frame 5"]') as HTMLButtonElement
    expect(copy.disabled).toBe(false)
    expect(copy.textContent).not.toContain('Queued')
    engine.generate = null
    vi.restoreAllMocks()
    el.cleanup?.()
  })

  it('does not retry a failed frame request for a board that was replaced during the retry delay', async () => {
    const { apiKeyManager } = await import('../../apps/video-outreach/src/lib/apiKeyManager.js')
    vi.spyOn(apiKeyManager, 'hasMuapiKey').mockReturnValue(true)
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Retry: { name: 'Retry', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ id: 'r1', prompt: 'RETRYME', shot: 'Wide' }], brief: { premise: 'a' } },
      Other: { name: 'Other', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ id: 'r1', prompt: 'OTHERPROJ', shot: 'Wide' }], brief: { premise: 'b' } },
    }))
    const started: string[] = []
    engine.generate = (prompt: unknown) => { started.push(String(prompt)); return Promise.reject(Object.assign(new Error('busy'), { status: 503 })) }
    const el = await mount()
    projectBox(el).value = 'Retry'
    loadButton(el).click()
    await flush()
    ;[...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Generate all frames')!.click()
    await vi.advanceTimersByTimeAsync(100)         // the first request has failed and the retry delay is running
    expect(started).toHaveLength(1)
    projectBox(el).value = 'Other'
    loadButton(el).click()                         // another project (with the same frame id) is opened meanwhile
    await flush()
    await vi.advanceTimersByTimeAsync(20000)       // well past every retry delay
    expect(started).toHaveLength(1)                // no second paid request was made
    expect(frameBoxes(el).map((t) => t.value)).toEqual(['OTHERPROJ'])
    engine.generate = null
    vi.restoreAllMocks()
    el.cleanup?.()
  })

  it('says how many frames were not added when some of the queue finished and some were removed', async () => {
    const { apiKeyManager } = await import('../../apps/video-outreach/src/lib/apiKeyManager.js')
    vi.spyOn(apiKeyManager, 'hasMuapiKey').mockReturnValue(true)
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Part: { name: 'Part', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ id: 'p1', prompt: 'ONE', shot: 'Wide' }, { id: 'p2', prompt: 'TWO', shot: 'Wide' }], brief: { premise: 'a' } },
    }))
    const finish: Array<(u: string) => void> = []
    engine.generate = () => new Promise((resolve) => { finish.push(resolve as (u: string) => void) })
    vi.stubGlobal('confirm', () => true)
    const el = await mount()
    projectBox(el).value = 'Part'
    loadButton(el).click()
    await flush()
    ;[...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Generate all frames')!.click()
    await flush()
    ;(el.querySelectorAll('button[aria-label="Delete frame"]')[1] as HTMLButtonElement).click()   // frame 2 is removed while it is being made
    await flush()
    toast.mockClear()
    finish.splice(0).forEach((f) => f('https://img.test/x.png'))
    await vi.advanceTimersByTimeAsync(400)
    expect(toasts().some((t) => t.includes('All frames generated'))).toBe(false)
    expect(toasts().some((t) => t.includes('1 frame(s) generated; 1 not added'))).toBe(true)
    el.cleanup?.()
  })

  it('does not claim the project changed, and keeps the known stamp, when the account list cannot be read after a scoped delete', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Blind: { name: 'Blind', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'BLIND', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    let finishSave: (v: unknown) => void = () => {}
    cloudApi.save = () => new Promise((resolve) => { finishSave = resolve })
    cloudApi.deleteResult = 0
    vi.stubGlobal('confirm', () => true)
    const el = await mount(async () => ({ client: {}, reason: 'ready' }))
    await flush()
    projectBox(el).value = 'Blind'
    loadButton(el).click()
    await flush()
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement
    button('Save').click()
    await flush()
    button('Delete').click()
    await flush()
    cloudApi.listFails = true                      // the account list cannot be read once the delete has run
    finishSave({ updatedAt: '2026-06-06T00:00:00.000Z', frameCount: 1 })
    await vi.advanceTimersByTimeAsync(100)
    const status = el.querySelector('#sync-status')?.textContent ?? ''
    expect(status).toContain('Could not confirm')
    expect(status).not.toContain('changed on your account')
    expect(status).not.toMatch(/^Deleted/)
    el.cleanup?.()
  })

  it('puts an image that finishes after Undo on the frame that is on the board now', async () => {
    const { apiKeyManager } = await import('../../apps/video-outreach/src/lib/apiKeyManager.js')
    vi.spyOn(apiKeyManager, 'hasMuapiKey').mockReturnValue(true)
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Gen: { name: 'Gen', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'ORIGINAL', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    let finishImage: (u: string) => void = () => {}
    engine.generate = () => new Promise((resolve) => { finishImage = resolve })
    const el = await mount()
    projectBox(el).value = 'Gen'
    loadButton(el).click()
    await flush()
    const box = frameBoxes(el)[0]
    box.value = 'EDITED'
    box.dispatchEvent(new Event('input', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(1500)       // the edit becomes its own undo step
    ;(el.querySelector('button[aria-label="Generate frame 1"]') as HTMLButtonElement).click()
    await flush()
    const undo = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Undo')) as HTMLButtonElement
    undo.click()                                   // replaces the frame objects while the image is still being made
    await flush()
    finishImage('https://img.test/late.png')
    await vi.advanceTimersByTimeAsync(100)
    const saved = JSON.parse(localStorage.getItem('storyboard_projects_v1') || '{}')
    el.querySelector<HTMLElement>('button[aria-label="Generate frame 1"]')
    await vi.advanceTimersByTimeAsync(3000)        // autosave
    const after = JSON.parse(localStorage.getItem('storyboard_projects_v1') || '{}')
    expect(JSON.stringify(after.Gen ?? saved.Gen)).toContain('https://img.test/late.png')
    engine.generate = null
    vi.restoreAllMocks()
    el.cleanup?.()
  })

  it('does not carry the previous model or brief values into a record with an unknown model id or null fields', async () => {
    const { t2iModels } = await import('../../apps/video-outreach/src/lib/models.js')
    const other = (t2iModels as Array<{ id: string; name: string }>)[t2iModels.length - 1]
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Known: { name: 'Known', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'K', shot: 'Wide' }], selectedModel: other.id, selectedModelName: other.name,
        brief: { premise: 'p', videoType: 'tutorial', tone: 'playful', duration: 120, frameCount: 9 } },
      Odd: { name: 'Odd', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'O', shot: 'Wide' }], selectedModel: 'model-that-no-longer-exists',
        brief: { premise: 'q', videoType: null, tone: null, duration: null, frameCount: null } },
    }))
    const el = await mount()
    const field = (id: string) => (el.querySelector(id) as HTMLInputElement).value
    const label = () => el.querySelector('#model-btn-label')?.textContent
    const opening = { model: label(), videoType: field('#vi-videoType'), tone: field('#vi-tone'), duration: field('#vi-duration'), frameCount: field('#vi-frameCount') }
    projectBox(el).value = 'Known'
    loadButton(el).click()
    await flush()
    expect(label()).toBe(other.name)
    expect(field('#vi-duration')).toBe('120')
    projectBox(el).value = 'Odd'
    loadButton(el).click()
    await flush()
    expect(label()).toBe(opening.model)
    expect(field('#vi-videoType')).toBe(opening.videoType)
    expect(field('#vi-tone')).toBe(opening.tone)
    expect(field('#vi-duration')).toBe(opening.duration)
    expect(field('#vi-frameCount')).toBe(opening.frameCount)
    el.cleanup?.()
  })

  it('does not leave a duplicate of a frame that is being generated stuck on Generating', async () => {
    const { apiKeyManager } = await import('../../apps/video-outreach/src/lib/apiKeyManager.js')
    vi.spyOn(apiKeyManager, 'hasMuapiKey').mockReturnValue(true)
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Dup: { name: 'Dup', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'ONE', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    let finishImage: (u: string) => void = () => {}
    engine.generate = () => new Promise((resolve) => { finishImage = resolve })
    const el = await mount()
    projectBox(el).value = 'Dup'
    loadButton(el).click()
    await flush()
    ;(el.querySelector('button[aria-label="Generate frame 1"]') as HTMLButtonElement).click()
    await flush()
    expect((el.querySelector('button[aria-label="Generate frame 1"]') as HTMLButtonElement).disabled).toBe(true)
    ;(el.querySelector('button[aria-label="Duplicate frame"]') as HTMLButtonElement).click()
    await flush()
    const copy = el.querySelector('button[aria-label="Generate frame 2"]') as HTMLButtonElement
    expect(copy.disabled).toBe(false)
    expect(copy.textContent).not.toContain('Generating')
    // the original still shows that it is being made, then finishes normally
    expect((el.querySelector('button[aria-label="Generate frame 1"]') as HTMLButtonElement).disabled).toBe(true)
    finishImage('https://img.test/one.png')
    await vi.advanceTimersByTimeAsync(100)
    expect((el.querySelector('button[aria-label="Generate frame 1"]') as HTMLButtonElement).textContent).toContain('Regenerate')
    engine.generate = null
    vi.restoreAllMocks()
    el.cleanup?.()
  })

  it('never starts a second request for a frame that is queued or already being made', async () => {
    const { apiKeyManager } = await import('../../apps/video-outreach/src/lib/apiKeyManager.js')
    vi.spyOn(apiKeyManager, 'hasMuapiKey').mockReturnValue(true)
    const frames = [1, 2, 3, 4, 5, 6].map((n) => ({ prompt: `ZQX${n}`, shot: 'Wide' }))
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Twice: { name: 'Twice', updatedAt: '2026-01-01T00:00:00.000Z', frames, brief: { premise: 'x' } },
    }))
    const started: string[] = []
    const finish: Array<(u: string) => void> = []
    engine.generate = (prompt: unknown) => new Promise((resolve) => { started.push(String(prompt)); finish.push(resolve as (u: string) => void) })
    const el = await mount()
    projectBox(el).value = 'Twice'
    loadButton(el).click()
    await flush()
    const genBtn = (n: number) => el.querySelector(`button[aria-label="Generate frame ${n}"]`) as HTMLButtonElement
    genBtn(1).click()                              // frame 1 is being made on its own
    await flush()
    const all = [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Generate all frames') as HTMLButtonElement
    all.click()                                    // then the whole board is queued
    await flush()
    const queuedFrame = [6, 5, 4].map(genBtn).find((b) => b.textContent?.includes('Generate frame') && b.disabled)
    expect(queuedFrame?.disabled).toBe(true)       // a frame waiting in the queue cannot be started by hand
    queuedFrame?.click()
    await flush()
    for (let i = 0; i < 12; i += 1) { finish.splice(0).forEach((f) => f('https://img.test/x.png')); await vi.advanceTimersByTimeAsync(200) }
    for (const n of [1, 2, 3, 4, 5, 6]) {
      expect(started.filter((p) => p.includes(`ZQX${n}`)).length).toBe(1)
    }
    engine.generate = null
    vi.restoreAllMocks()
    el.cleanup?.()
  })

  it('starts a loaded project from the opening style, lighting and colour grade when its record leaves them out', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Styled: { name: 'Styled', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'S', shot: 'Wide' }], selectedStyle: 'Noir', brief: { premise: 'p', lightingPreset: 'Golden Hour', colorGrade: 'Teal & Orange' } },
      Plain: { name: 'Plain', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'P', shot: 'Wide' }], brief: { premise: 'q' } },
    }))
    const el = await mount()
    const val = (id: string) => (el.querySelector(id) as HTMLSelectElement).value
    const opening = { style: val('#vi-stylePreset'), lighting: val('#vi-lightingPreset'), color: val('#vi-colorGrade') }
    projectBox(el).value = 'Styled'
    loadButton(el).click()
    await flush()
    expect(val('#vi-stylePreset')).toBe('Noir')
    expect(val('#vi-lightingPreset')).toBe('Golden Hour')
    expect(val('#vi-colorGrade')).toBe('Teal & Orange')
    projectBox(el).value = 'Plain'
    loadButton(el).click()
    await flush()
    expect(val('#vi-stylePreset')).toBe(opening.style)
    expect(val('#vi-lightingPreset')).toBe(opening.lighting)
    expect(val('#vi-colorGrade')).toBe(opening.color)
    el.cleanup?.()
  })

  it('does not put an image on a board that replaced the one it was made for, even when frame ids survive', async () => {
    const { apiKeyManager } = await import('../../apps/video-outreach/src/lib/apiKeyManager.js')
    vi.spyOn(apiKeyManager, 'hasMuapiKey').mockReturnValue(true)
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      One: { name: 'One', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ id: 'shared-id', prompt: 'ONE', shot: 'Wide' }], brief: { premise: 'a' } },
      Two: { name: 'Two', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ id: 'shared-id', prompt: 'TWO', shot: 'Wide' }], brief: { premise: 'b' } },
    }))
    let finishImage: (u: string) => void = () => {}
    engine.generate = () => new Promise((resolve) => { finishImage = resolve })
    const el = await mount()
    projectBox(el).value = 'One'
    loadButton(el).click()
    await flush()
    ;(el.querySelector('button[aria-label="Generate frame 1"]') as HTMLButtonElement).click()
    await flush()
    projectBox(el).value = 'Two'
    loadButton(el).click()
    await flush()
    finishImage('https://img.test/for-one.png')
    await vi.advanceTimersByTimeAsync(100)
    expect(el.querySelector('img[src="https://img.test/for-one.png"]')).toBeNull()
    expect((el.querySelector('button[aria-label="Generate frame 1"]') as HTMLButtonElement).textContent).not.toContain('Regenerate')
    await vi.advanceTimersByTimeAsync(3000)
    expect(localStorage.getItem('storyboard_projects_v1') || '').not.toContain('for-one.png')
    engine.generate = null
    vi.restoreAllMocks()
    el.cleanup?.()
  })

  it('stops a Generate all queue when another project is loaded, even when frame ids survive', async () => {
    const { apiKeyManager } = await import('../../apps/video-outreach/src/lib/apiKeyManager.js')
    vi.spyOn(apiKeyManager, 'hasMuapiKey').mockReturnValue(true)
    const ids = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6']
    const mk = (n: string) => ({ name: n, updatedAt: '2026-01-01T00:00:00.000Z', frames: ids.map((id) => ({ id, prompt: `${n} ${id}`, shot: 'Wide' })), brief: { premise: n } })
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({ QA: mk('QA'), QB: mk('QB') }))
    const pending: Array<(u: string) => void> = []
    engine.generate = () => new Promise((resolve) => { pending.push(resolve) })
    const el = await mount()
    projectBox(el).value = 'QA'
    loadButton(el).click()
    await flush()
    const genAll = [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Generate all frames') as HTMLButtonElement
    genAll.click()
    await flush()
    const started = pending.length
    expect(started).toBeGreaterThan(0)
    expect(started).toBeLessThan(ids.length)
    projectBox(el).value = 'QB'
    loadButton(el).click()
    await flush()
    pending.splice(0).forEach((done, i) => done(`https://img.test/q${i}.png`))
    await vi.advanceTimersByTimeAsync(200)
    expect(pending.length).toBe(0)                  // no further request was started for the new board
    engine.generate = null
    vi.restoreAllMocks()
    el.cleanup?.()
  })

  it('sends inline frame images to the host hand-off, and strips them only when the plan travels in the URL', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Send: { name: 'Send', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'WITH IMAGE', shot: 'Wide', imageUrl: 'data:image/png;base64,AAAA', status: 'done' }], brief: { premise: 'x' } },
    }))
    const nav = vi.fn()
    vi.stubGlobal('__ovNavigate', nav)
    ;(window as unknown as { __ovNavigate: unknown }).__ovNavigate = nav
    const el = await mount()
    projectBox(el).value = 'Send'
    loadButton(el).click()
    await flush()
    const send = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Send to video studio')) as HTMLButtonElement
    const planOf = () => JSON.parse(nav.mock.calls[nav.mock.calls.length - 1][1].storyboard)
    ;(window as unknown as { __ovHandOffUploadsImages?: boolean }).__ovHandOffUploadsImages = true
    send.click()
    expect(planOf().frames[0].imageUrl).toBe('data:image/png;base64,AAAA')   // the host uploads it before sending on
    ;(window as unknown as { __ovHandOffUploadsImages?: boolean }).__ovHandOffUploadsImages = false
    send.click()
    expect(planOf().frames[0].imageUrl).toBeNull()                           // a URL cannot carry it
    delete (window as unknown as { __ovNavigate?: unknown }).__ovNavigate
    el.cleanup?.()
  })

  it('does not plan onto a project that was opened while the plan was waiting for the access check', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Other: { name: 'Other', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'OTHER BOARD', shot: 'Wide' }], brief: { premise: 'other' } },
    }))
    vi.stubGlobal('confirm', () => true)
    let release: (v: boolean) => void = () => {}
    ent.gate = new Promise<boolean>((resolve) => { release = resolve })
    const el = await mount()
    const premise = el.querySelector('#vi-premise') as HTMLTextAreaElement
    premise.value = 'A 30 second ad for a bakery'
    premise.dispatchEvent(new Event('input', { bubbles: true }))
    const gen = [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Generate storyboard') as HTMLButtonElement
    gen.click()                                   // planning starts and waits on the access check
    await flush()
    projectBox(el).value = 'Other'
    loadButton(el).click()                        // another project is opened meanwhile
    await flush()
    release(true)
    await vi.advanceTimersByTimeAsync(300)
    await vi.dynamicImportSettled()
    await vi.advanceTimersByTimeAsync(300)
    expect(frameBoxes(el).map((t) => t.value)).toEqual(['OTHER BOARD'])
    expect(toasts().some((t) => t.includes('nothing was planned'))).toBe(true)
    el.cleanup?.()
  })

  it('does not upload the rest of the reference files once the board was replaced during an upload', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Other: { name: 'Other', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'OTHER BOARD', shot: 'Wide' }], brief: { premise: 'other' } },
    }))
    vi.stubGlobal('confirm', () => true)
    let release: () => void = () => {}
    media.gate = new Promise<void>((resolve) => { release = resolve })
    const el = await mount()
    await media.onUpload?.('images', { name: 'a.png' })
    await media.onUpload?.('images', { name: 'c.png' })
    await media.onUpload?.('videos', { name: 'b.mp4' })
    const premise = el.querySelector('#vi-premise') as HTMLTextAreaElement
    premise.value = 'A 30 second ad for a bakery'
    premise.dispatchEvent(new Event('input', { bubbles: true }))
    const gen = [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Generate storyboard') as HTMLButtonElement
    gen.click()
    await vi.advanceTimersByTimeAsync(300)
    await vi.dynamicImportSettled()
    await vi.advanceTimersByTimeAsync(300)        // the image upload is now running
    projectBox(el).value = 'Other'
    loadButton(el).click()                        // another project is opened meanwhile
    await flush()
    release()
    await vi.advanceTimersByTimeAsync(300)
    expect(media.resolved).toHaveLength(1)        // only the first file was sent: not the second image, not the video
    expect(frameBoxes(el).map((t) => t.value)).toEqual(['OTHER BOARD'])
    expect(toasts().some((t) => t.includes('nothing was planned'))).toBe(true)
    el.cleanup?.()
  })

  it('takes the deleted revision out after waiting a short while when the newer save hangs', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Hang: { name: 'Hang', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'HANG', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    const calls: Array<(v: unknown) => void> = []
    cloudApi.save = () => new Promise((resolve) => { calls.push(resolve) })
    cloudApi.deleted.length = 0
    cloudApi.deleteArgs.length = 0
    vi.stubGlobal('confirm', () => true)
    const el = await mount(async () => ({ client: {}, reason: 'ready' }))
    await flush()
    projectBox(el).value = 'Hang'
    loadButton(el).click()
    await flush()
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement
    button('Save').click()
    await flush()
    button('Delete').click()
    await flush()
    projectBox(el).value = 'Hang'
    button('Save').click()                         // a newer save that never answers
    await flush()
    calls[0]({ updatedAt: '2026-08-08T00:00:00.000Z', frameCount: 1 })
    await vi.advanceTimersByTimeAsync(1000)
    expect(cloudApi.deleted).not.toContain('Hang') // still giving the newer save a moment
    await vi.advanceTimersByTimeAsync(4500)
    expect(cloudApi.deleted).toContain('Hang')     // then only this revision is removed
    expect(cloudApi.deleteArgs).toContainEqual({ updatedAt: '2026-08-08T00:00:00.000Z' })
    cloudApi.save = null
    cloudApi.deleted.length = 0
    el.cleanup?.()
  })

  it('treats a scoped delete that matched nothing as deleted when the row is already gone from the account', async () => {
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Gone: { name: 'Gone', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ prompt: 'GONE', shot: 'Wide' }], brief: { premise: 'x' } },
    }))
    let finishSave: (v: unknown) => void = () => {}
    cloudApi.save = () => new Promise((resolve) => { finishSave = resolve })
    cloudApi.deleteResult = 0
    cloudApi.listRows = []                         // the account no longer has it
    vi.stubGlobal('confirm', () => true)
    const el = await mount(async () => ({ client: {}, reason: 'ready' }))
    await flush()
    projectBox(el).value = 'Gone'
    loadButton(el).click()
    await flush()
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label) as HTMLButtonElement
    button('Save').click()
    await flush()
    button('Delete').click()
    await flush()
    finishSave({ updatedAt: '2026-09-09T00:00:00.000Z', frameCount: 1 })
    await vi.advanceTimersByTimeAsync(100)
    const status = el.querySelector('#sync-status')?.textContent ?? ''
    expect(status).toContain('Deleted')
    expect(status).not.toContain('changed on your account')
    cloudApi.save = null
    cloudApi.deleteResult = undefined
    cloudApi.deleted.length = 0
    el.cleanup?.()
  })

  it('does not count an image that reached no board as a finished frame, and keeps its request-time model and aspect ratio in the history', async () => {
    const { apiKeyManager } = await import('../../apps/video-outreach/src/lib/apiKeyManager.js')
    vi.spyOn(apiKeyManager, 'hasMuapiKey').mockReturnValue(true)
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Disc: { name: 'Disc', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ id: 'd1', prompt: 'ONE', shot: 'Wide' }], brief: { premise: 'a' } },
      Next: { name: 'Next', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ id: 'n1', prompt: 'NEXT', shot: 'Wide' }], brief: { premise: 'b' } },
    }))
    history.calls.length = 0
    let finishImage: (u: string) => void = () => {}
    engine.generate = () => new Promise((resolve) => { finishImage = resolve })
    const el = await mount()
    projectBox(el).value = 'Disc'
    loadButton(el).click()
    await flush()
    const startAr = el.querySelector('#ar-btn-label')?.textContent
    const genAll = [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Generate all frames') as HTMLButtonElement
    genAll.click()
    await flush()
    projectBox(el).value = 'Next'
    loadButton(el).click()                         // replace the board while the image is being made
    await flush()
    // and change the aspect ratio before it finishes
    ;(el.querySelector('#ar-btn') as HTMLElement).click()
    const other = [...document.querySelectorAll('span')].find((n) => /^\d+:\d+$/.test(n.textContent?.trim() || '') && n.textContent?.trim() !== startAr) as HTMLElement
    other.parentElement!.click()
    expect(el.querySelector('#ar-btn-label')?.textContent).not.toBe(startAr)
    toast.mockClear()
    finishImage('https://img.test/discarded.png')
    await vi.advanceTimersByTimeAsync(300)
    expect(toasts().some((t) => t.includes('All frames generated'))).toBe(false)
    expect(toasts().some((t) => t.includes('Nothing was added to this board'))).toBe(true)
    const entry = history.calls.find((c) => c[2] === 'https://img.test/discarded.png')
    expect(entry).toBeTruthy()
    expect((entry![3] as { parameters: { aspect_ratio: string } }).parameters.aspect_ratio).toBe(startAr)
    engine.generate = null
    vi.restoreAllMocks()
    el.cleanup?.()
  })

  it('does not leave a frame that Undo brought back after Start over stuck on Generating', async () => {
    const { apiKeyManager } = await import('../../apps/video-outreach/src/lib/apiKeyManager.js')
    vi.spyOn(apiKeyManager, 'hasMuapiKey').mockReturnValue(true)
    localStorage.setItem('storyboard_projects_v1', JSON.stringify({
      Redo: { name: 'Redo', updatedAt: '2026-01-01T00:00:00.000Z', frames: [{ id: 'r1', prompt: 'REDO', shot: 'Wide' }], brief: { premise: 'a' } },
    }))
    vi.stubGlobal('confirm', () => true)
    let finishImage: (u: string) => void = () => {}
    engine.generate = () => new Promise((resolve) => { finishImage = resolve })
    const el = await mount()
    projectBox(el).value = 'Redo'
    loadButton(el).click()
    await flush()
    ;(el.querySelector('button[aria-label="Generate frame 1"]') as HTMLButtonElement).click()
    await flush()
    ;(el.querySelector('#new-storyboard') as HTMLButtonElement).click()      // Start over while the image is being made
    await flush()
    const undo = [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Undo')) as HTMLButtonElement
    undo.click()                                                              // the frame comes back
    await flush()
    finishImage('https://img.test/late-redo.png')                             // the request of the replaced board ends
    await vi.advanceTimersByTimeAsync(200)
    const btn = el.querySelector('button[aria-label="Generate frame 1"]') as HTMLButtonElement
    expect(btn.disabled).toBe(false)
    expect(btn.textContent).not.toContain('Generating')
    engine.generate = null
    vi.restoreAllMocks()
    el.cleanup?.()
  })
})
