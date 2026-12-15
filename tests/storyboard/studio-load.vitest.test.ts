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
vi.mock('../../apps/video-outreach/src/lib/clerkEntitlements.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  requireEntitlement: async () => true,
}))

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
})
