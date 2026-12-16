// @vitest-environment jsdom
/** FocusBackdrop draws the footage itself, so the subject-following crop looks the same in the preview and the export. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { createElement } from 'react'

let frameNow = 30
vi.mock('remotion', () => ({
  AbsoluteFill: ({ children }: { children?: React.ReactNode }) => createElement('div', null, children),
  useCurrentFrame: () => frameNow,
  useVideoConfig: () => ({ fps: 30 }),
  useDelayRender: () => ({ delayRender: () => 1, continueRender: () => undefined }),
}))
const draw = vi.fn(async () => undefined)
vi.mock('../cutout/frameSource', () => ({ sharedFrameSource: async () => ({ width: 1920, height: 1080, draw }) }))
vi.mock('../remoteMedia', () => ({ toPlayablePreviewMediaUrl: (u: string) => u }))

import { FocusBackdrop } from '../FocusBackdrop'

const flush = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 20)) }) }

beforeEach(() => {
  draw.mockClear()
  frameNow = 30
  HTMLCanvasElement.prototype.getContext = (() => ({ clearRect: () => undefined, drawImage: () => undefined })) as never
})
afterEach(() => cleanup())

describe('FocusBackdrop', () => {
  it('draws the source frame for the clip time, including the trim and the speed', async () => {
    render(createElement(FocusBackdrop, { videoUrl: '/v.mp4', width: 1080, height: 1920, videoFocus: { x: 0.5, y: 0.5 }, trimStart: 2, rate: 2 }))
    await flush()
    expect(draw).toHaveBeenCalledTimes(1)
    // frame 30 at 30 fps is 1 s of the clip; at 2x speed that is 2 s of source, after a 2 s trim.
    expect((draw.mock.calls[0] as unknown as number[])[1]).toBeCloseTo(4, 5)
  })

  it('anchors the crop on the subject for this frame (the track is interpolated)', async () => {
    const track = [{ frame: 0, x: 0, y: 0.5 }, { frame: 60, x: 1, y: 0.5 }]
    render(createElement(FocusBackdrop, { videoUrl: '/v.mp4', width: 1080, height: 1920, videoFocusTrack: track }))
    await flush()
    // The footage is drawn scaled to cover the frame: a 16:9 source in a 9:16 frame is 3413 px wide, shifted left by the focus.
    const [x, , w] = (draw.mock.calls[0] as unknown as number[]).slice(2)
    expect(w).toBeCloseTo(3413.33, 1)
    // At frame 30 the subject is halfway across, so the picture is centred: the overhang is split evenly.
    expect(x).toBeCloseTo(-(w! - 1080) / 2, 1)
  })

  it('moves the crop when the frame changes', async () => {
    const track = [{ frame: 0, x: 0, y: 0.5 }, { frame: 60, x: 1, y: 0.5 }]
    const { rerender } = render(createElement(FocusBackdrop, { videoUrl: '/v.mp4', width: 1080, height: 1920, videoFocusTrack: track }))
    await flush()
    const first = (draw.mock.calls[0] as unknown as number[])[2]!
    frameNow = 60
    rerender(createElement(FocusBackdrop, { videoUrl: '/v.mp4', width: 1080, height: 1920, videoFocusTrack: track }))
    await flush()
    const later = (draw.mock.calls[draw.mock.calls.length - 1] as unknown as number[])[2]!
    expect(later).toBeLessThan(first)   // subject moved right: the picture shifts left to follow
  })
})
