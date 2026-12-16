// @vitest-environment jsdom
/** "Speak this script": the generated script is sent to the existing spoken-line box (the free local Kokoro voice), nothing is spoken or generated until the person previews it. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('../../DemoPersonalizeProvider', () => ({
  useDemoPersonalize: () => ({
    clientForm: { businessName: 'Sunny Dental', industry: 'Dentist', location: 'Austin, TX' },
    previewSettings: { layers: [], width: 1080, height: 1920, fps: 30, durationInFrames: 300, audioTracks: [] },
    previewVideo: null, addAudioTrack: vi.fn(), updatePreviewLayer: vi.fn(), setPreviewLayout: vi.fn(),
  }),
}))
vi.mock('../../localAI/engine', () => ({ isModelCached: vi.fn(async () => true), modelInfo: vi.fn(), cancelLocalAI: vi.fn(), grabFramePixels: vi.fn(), detectObjects: vi.fn(), translateTexts: vi.fn() }))

const { FreeContentPanel } = await import('../SmartTools')

afterEach(() => cleanup())
const open = () => { render(<FreeContentPanel onPick={vi.fn()} />); act(() => { fireEvent.click(screen.getByTestId('free-content-toggle')) }) }

describe('Speak this script', () => {
  it('sends the script as shown (edits included) to the spoken line and says nothing was spoken yet', () => {
    const heard: string[] = []
    const on = (e: Event) => heard.push((e as CustomEvent<string>).detail)
    window.addEventListener('spoken-script-draft', on)
    open()
    act(() => { fireEvent.change(screen.getByTestId('fc-script'), { target: { value: '  Hello from Sunny Dental.  ' } }) })
    act(() => { fireEvent.click(screen.getByTestId('fc-speak-script')) })
    window.removeEventListener('spoken-script-draft', on)
    expect(heard).toEqual(['Hello from Sunny Dental.'])
    expect(screen.getByTestId('fc-speak-status').textContent).toMatch(/Nothing is spoken yet.*Preview speech/)
  })

  it('is off when the script is empty', () => {
    open()
    act(() => { fireEvent.change(screen.getByTestId('fc-script'), { target: { value: '   ' } }) })
    expect((screen.getByTestId('fc-speak-script') as HTMLButtonElement).disabled).toBe(true)
  })
})
