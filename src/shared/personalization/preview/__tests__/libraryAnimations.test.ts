import { describe, expect, it, vi } from 'vitest'
import { addLibraryAnimationsToVideo, brandPropsFor, clipOverlaysToVideo, hasLibraryAnimations, libraryAnimationLayers, libraryPreviewModel, normalizeLibraryAnimations, planLibraryTimeline, resolveLibraryItem } from '../libraryAnimations'

const exportModel = vi.fn()
vi.mock('@vo/lib/editor/remotion/exportClient.js', () => ({ exportModel: (...a: unknown[]) => exportModel(...a) }))

describe('library animations data', () => {
  it('drops malformed saved entries and keeps good ones', () => {
    expect(normalizeLibraryAnimations('x')).toBeUndefined()
    const out = normalizeLibraryAnimations([{ id: 'a', blockId: 'lt-clean-bar', startFrame: 12.4, durationInFrames: 0, props: { t1: 'Hi', bad: {} } }, { id: 'b' }, null])
    expect(out).toEqual([{ id: 'a', blockId: 'lt-clean-bar', placement: 'overlay', title: 'lt-clean-bar', startFrame: 12, durationInFrames: 1, props: { t1: 'Hi' } }])
  })
  it('fills the first two text fields from the brand', () => {
    const props = brandPropsFor(
      [{ key: 't1', type: 'text', defaultValue: 'A' }, { key: 't2', type: 'text', defaultValue: 'B' }, { key: 'c', type: 'color', defaultValue: '#fff' }],
      { businessName: 'Acme', offer: '20% off' },
    )
    expect(props).toEqual({ t1: 'Acme', t2: '20% off', c: '#fff' })
  })
  it('knows when there is nothing to add', () => {
    expect(hasLibraryAnimations({})).toBe(false)
    expect(hasLibraryAnimations({ libraryAnimations: [{ id: 'a', blockId: 'x', title: 'x', startFrame: 0, durationInFrames: 30, props: {} }] })).toBe(true)
  })
})

describe('library animation layers and export pass', () => {
  const anim = { id: 'a1', blockId: 'lt-clean-bar', title: 'Clean bar', startFrame: 30, durationInFrames: 90, props: { t1: 'Acme Roofing' } }

  it('builds a timeline layer at the right frame with the customer text', async () => {
    const [layer] = await libraryAnimationLayers([anim], 30)
    expect(layer.from).toBe(30)
    expect(layer.durationInFrames).toBe(90)
    expect(JSON.stringify(layer)).toContain('Acme Roofing')
  })

  it('exports the finished video as the base layer with the animation on top', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:video')
    URL.revokeObjectURL = vi.fn()
    exportModel.mockResolvedValueOnce(new Blob(['x'], { type: 'video/mp4' }))
    const result = await addLibraryAnimationsToVideo(new Blob(['v']), { libraryAnimations: [anim], fps: 30 }, { width: 1280, height: 720, durationInFrames: 150 })
    expect(result.ok).toBe(true)
    const model = exportModel.mock.calls[0][0] as { layers: Array<{ id: string; kind: string; src?: string }> }
    expect(model.layers[0]).toMatchObject({ id: 'personalized-video', kind: 'video', src: 'blob:video' })
    expect(model.layers).toHaveLength(2)
  })

  it('exports with the container and codec it is given, so a browser without H.264 still works', async () => {
    exportModel.mockResolvedValueOnce(new Blob(['x'], { type: 'video/webm' }))
    const result = await addLibraryAnimationsToVideo(new Blob(['v']), { libraryAnimations: [anim], fps: 30 }, { width: 1280, height: 720, durationInFrames: 150 }, { container: 'webm', videoCodec: 'vp9' })
    const options = exportModel.mock.calls.at(-1)![1] as { container: string; videoCodec?: string }
    expect(options.container).toBe('webm')
    expect(options.videoCodec).toBe('vp9')
    expect(result).toMatchObject({ ok: true, mimeType: 'video/webm', extension: 'webm' })
  })

  it('keeps the first pass\'s silent-video fallback: passes the audio codec and muted flag to the export', async () => {
    exportModel.mockResolvedValueOnce(new Blob(['x'], { type: 'video/mp4' }))
    await addLibraryAnimationsToVideo(new Blob(['v']), { libraryAnimations: [anim], fps: 30 }, { width: 1280, height: 720, durationInFrames: 150 }, { audioCodec: null, muted: true })
    const options = exportModel.mock.calls.at(-1)![1] as { audioCodec?: string | null; muted?: boolean }
    expect(options.audioCodec).toBeNull()
    expect(options.muted).toBe(true)
  })

  it('asks the runner to treat ANY animation failure as fatal (a motion graphic that fails must not leave a silent gap)', async () => {
    exportModel.mockResolvedValueOnce(new Blob(['x'], { type: 'video/mp4' }))
    await addLibraryAnimationsToVideo(new Blob(['v']), { libraryAnimations: [anim], fps: 30 }, { width: 1280, height: 720, durationInFrames: 150 })
    expect((exportModel.mock.calls.at(-1)![1] as { strictCode?: boolean }).strictCode).toBe(true)
  })

  it('does not hand back a finished video when the export was cancelled while it ran', async () => {
    const controller = new AbortController()
    exportModel.mockImplementationOnce(async () => { controller.abort(); return new Blob(['x'], { type: 'video/mp4' }) })
    const result = await addLibraryAnimationsToVideo(new Blob(['v']), { libraryAnimations: [anim], fps: 30 }, { width: 1280, height: 720, durationInFrames: 150 }, { signal: controller.signal })
    expect(result).toMatchObject({ ok: false, reason: 'cancelled' })
  })

  it('reports a cancelled export as cancelled', async () => {
    const c = new AbortController()
    c.abort()
    const result = await addLibraryAnimationsToVideo(new Blob(['v']), { libraryAnimations: [anim], fps: 30 }, { width: 1280, height: 720, durationInFrames: 150 }, { signal: c.signal })
    expect(result).toMatchObject({ ok: false, reason: 'cancelled' })
  })
})

describe('intros, outros and the other library catalogs', () => {
  const overlay = { id: 'o', blockId: 'lt-clean-bar', title: 'Bar', startFrame: 30, durationInFrames: 60, props: {} }
  const intro = { id: 'i', blockId: 'lt-clean-bar', placement: 'intro' as const, title: 'Intro', startFrame: 0, durationInFrames: 90, props: {} }
  const outro = { id: 'u', blockId: 'lt-clean-bar', placement: 'outro' as const, title: 'Outro', startFrame: 0, durationInFrames: 45, props: {} }

  it('keeps a saved intro or outro and defaults everything else to an overlay', () => {
    const out = normalizeLibraryAnimations([{ ...intro }, { ...outro }, { ...overlay, placement: 'sideways' }])
    expect(out?.map((a) => a.placement)).toEqual(['intro', 'outro', 'overlay'])
  })

  it('plans intros before the video, overlays shifted onto it and outros after', () => {
    const plan = planLibraryTimeline([overlay, intro, outro], 300)
    expect(plan.introFrames).toBe(90)
    expect(plan.outroFrames).toBe(45)
    expect(plan.totalFrames).toBe(435)
    expect(plan.startOf(intro)).toBe(0)
    expect(plan.startOf(overlay)).toBe(120)
    expect(plan.startOf(outro)).toBe(390)
  })

  it('stacks several intros one after another', () => {
    const second = { ...intro, id: 'i2', durationInFrames: 30 }
    const plan = planLibraryTimeline([intro, second], 300)
    expect(plan.startOf(second)).toBe(90)
    expect(plan.totalFrames).toBe(420)
  })

  it('exports the video after the intro, with the intro and outro layers around it', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:video')
    URL.revokeObjectURL = vi.fn()
    exportModel.mockResolvedValueOnce(new Blob(['x'], { type: 'video/mp4' }))
    await addLibraryAnimationsToVideo(new Blob(['v']), { libraryAnimations: [overlay, intro, outro], fps: 30 }, { width: 1280, height: 720, durationInFrames: 300 })
    const model = exportModel.mock.calls.at(-1)![0] as { durationInFrames: number; layers: Array<{ id: string; from: number }> }
    expect(model.durationInFrames).toBe(435)
    const by = Object.fromEntries(model.layers.map((l) => [l.id, l.from]))
    expect(by).toMatchObject({ 'personalized-video': 90, i: 0, o: 120, u: 390 })
  })

  it('previews intros and outros on the same timeline as the export: intro, then the video, then the outro', async () => {
    const model = (await libraryPreviewModel([overlay, intro, outro], { width: 1280, height: 720, fps: 30, durationInFrames: 300 })) as { durationInFrames: number; layers: Array<{ id: string; from: number }> }
    const by = Object.fromEntries(model.layers.map((l) => [l.id, l.from]))
    expect(by).toMatchObject({ i: 0, o: 120, u: 390 })
    expect(model.durationInFrames).toBe(435)
  })

  it('finds HyperFrames blocks and Remotion items, and nothing for an unknown id', async () => {
    expect((await resolveLibraryItem('lt-clean-bar'))?.editables.length).toBeGreaterThan(0)
    expect(await resolveLibraryItem('does-not-exist')).toBeUndefined()
  })

  it('skips a motion graphic that cannot be downloaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })))
    expect(await resolveLibraryItem('mg:missing')).toBeUndefined()
    await expect(libraryAnimationLayers([{ ...overlay, blockId: 'mg:missing', title: 'Gone' }], 30, undefined, true)).rejects.toThrow(/Gone/)
    expect(await libraryAnimationLayers([{ ...overlay, blockId: 'mg:missing' }], 30)).toEqual([])
    vi.unstubAllGlobals()
  })
})

describe('overlays stay inside the personalized video', () => {
  const overlay = (id: string, startFrame: number, durationInFrames: number) => ({ id, blockId: 'lt-clean-bar', placement: 'overlay' as const, title: id, startFrame, durationInFrames, props: {} })
  const outro = { id: 'u1', blockId: 'lt-clean-bar', placement: 'outro' as const, title: 'Outro', startFrame: 0, durationInFrames: 60, props: {} }

  it('cuts an overlay at the video end and drops one that starts after it; intros and outros are untouched', () => {
    const out = clipOverlaysToVideo([overlay('a', 30, 120), overlay('b', 150, 30), overlay('c', 0, 40), outro], 60)
    expect(out.map((a) => [a.id, a.durationInFrames])).toEqual([['a', 30], ['c', 40], ['u1', 60]])
  })

  it('an overlay that runs past the video does not play over the outro in the export', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:video')
    URL.revokeObjectURL = vi.fn()
    exportModel.mockResolvedValueOnce(new Blob(['x'], { type: 'video/mp4' }))
    await addLibraryAnimationsToVideo(new Blob(['v']), { libraryAnimations: [overlay('a', 0, 120), outro], fps: 30 }, { width: 1280, height: 720, durationInFrames: 60 })
    const model = exportModel.mock.calls.at(-1)![0] as { layers: Array<{ from: number; durationInFrames: number }> }
    const [, over] = model.layers
    expect(over.from + over.durationInFrames).toBeLessThanOrEqual(60)
  })

  it('the preview model lasts as long as the video, so the preview can move past the last overlay', async () => {
    const model = (await libraryPreviewModel([overlay('a', 0, 30)], { width: 1280, height: 720, fps: 30, durationInFrames: 300 })) as { durationInFrames: number }
    expect(model.durationInFrames).toBe(300)
    const short = (await libraryPreviewModel([overlay('a', 0, 90)], { width: 1280, height: 720, fps: 30, durationInFrames: 30 })) as { durationInFrames: number }
    expect(short.durationInFrames).toBe(30) // an overlay that runs past the video is cut at its end, as in the export
  })
})
