// @vitest-environment jsdom
/**
 * "Practice selling this video" lives on the personalized video itself, in the
 * Simple Mode preview step — not only on the hub's active profile. The action
 * must carry the real client/profile id as `businessId`, the saved project row
 * as `videoId`, and the business name; it must never invent an id and must not
 * mutate the project or send anything over the network.
 *
 * `useDemoPersonalize` is mocked (same idiom as zz-fix-render-progress.test.tsx)
 * so the surface is driven without the real provider's persistence and I/O.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'

vi.mock('../DemoPersonalizeProvider', () => ({ useDemoPersonalize: vi.fn() }))
// The on-video overlay editor needs a browser-only module graph that is unrelated to this action and is already
// unavailable in this jsdom environment at HEAD (zz-fix-render-progress fails on the same OverlayEditor render).
vi.mock('../guided/OverlayEditor', () => ({ OverlayEditor: () => null }))
// Navigation goes through one helper; the link itself comes from the real smartsalesLinks contract.
vi.mock('@/src/lib/smartsalesNav', () => ({ openSmartSalesHref: vi.fn() }))
const access = { requireEntitlement: vi.fn(async (_e: string, ok: () => unknown) => ok()), hasSmartSalesAI: true, isSuperUser: false, openUpgradeModal: vi.fn() }
vi.mock('@/access/SmartVideoAccessProvider', () => ({ useSmartVideoAccess: () => access }))

import { openSmartSalesHref } from '@/src/lib/smartsalesNav'
import { useDemoPersonalize } from '../DemoPersonalizeProvider'
import { StepPreviewApprove } from '../guided/StepPreviewApprove'
import { peekBriefing } from '@/src/lib/smartsales/briefing'

// The pre-existing navigation target, decoded back into the params the studio will read.
const openVideoPractice = openSmartSalesHref as unknown as ReturnType<typeof vi.fn>
const videoPracticeParams = (href: string) => Object.fromEntries(new URL(href, 'http://x').searchParams.entries())

URL.createObjectURL = vi.fn(() => 'blob:http://localhost/test')
URL.revokeObjectURL = vi.fn()

const baseCtx = {
  source: {
    id: 'video-practice-test',
    title: 'Video practice test',
    mediaType: 'video',
    originalPrompt: 'p',
    sourceMedia: null,
    poster: null,
    fullPrompt: 'p',
    shortPrompt: 'p',
    sourceType: 'landing-demo',
    sourceMetadata: {},
  },
  access: 'authenticated',
  clientForm: {},
  selectedClientId: '',
  loadedProject: null,
  assets: {},
  previewSettings: {
    layout: 'business-introduction',
    layers: [],
    brandColors: { primary: '#222', secondary: '#888', accent: '#0ff' },
    aspectRatio: '16:9',
    fps: 30,
    durationInFrames: 90,
    showEndCard: false,
    width: 1280,
    height: 720,
  },
  previewVideo: null,
  updatePreviewComposition: vi.fn(),
  setPreviewLayout: vi.fn(),
  previewApproved: true,
  approvePersonalization: vi.fn(),
  createFinalVideo: vi.fn(),
  cancelExport: vi.fn(),
  apiKey: 'test-key',
  generation: { status: 'idle' },
  result: null,
  mode: null,
}

function renderStep(overrides = {}) {
  vi.mocked(useDemoPersonalize).mockReturnValue({ ...baseCtx, ...overrides } as never)
  return render(<StepPreviewApprove />)
}

const practiceButton = () => screen.getByRole('button', { name: /practice selling this video/i }) as HTMLButtonElement
const clickAndWait = async () => { fireEvent.click(practiceButton()); await Promise.resolve(); await Promise.resolve() }

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  access.requireEntitlement.mockImplementation(async (_e: string, ok: () => unknown) => ok())
  vi.mocked(useDemoPersonalize).mockReturnValue(baseCtx as never)
})

afterEach(cleanup)

describe('StepPreviewApprove — practice selling this video', () => {
  it('renders one action on the video and sends the real business id, project id and name', async () => {
    renderStep({
      clientForm: { id: 'client_42', businessName: 'Northwind Dental' },
      selectedClientId: 'client_42',
      loadedProject: {
        id: 'project_9',
        sourceDemoId: 'video-practice-test',
        personalizedPrompt: '',
        clientId: 'client_42',
        status: 'draft',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    })

    await clickAndWait()

    expect(openVideoPractice).toHaveBeenCalledTimes(1)
    expect(videoPracticeParams(vi.mocked(openVideoPractice).mock.calls[0][0] as string)).toEqual({
      intent: 'practice',
      source: 'video',
      businessId: 'client_42',
      videoId: 'project_9',
      businessName: 'Northwind Dental',
    })
  })

  it('falls back to the selected saved client when the form carries no id', async () => {
    renderStep({
      clientForm: { businessName: 'Northwind Dental' },
      selectedClientId: 'client_saved',
      loadedProject: {
        id: 'project_9',
        sourceDemoId: 'video-practice-test',
        personalizedPrompt: '',
        clientId: 'client_saved',
        status: 'draft',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    })

    await clickAndWait()

    expect(videoPracticeParams(vi.mocked(openVideoPractice).mock.calls[0][0] as string)).toEqual({
      intent: 'practice',
      source: 'video',
      businessId: 'client_saved',
      videoId: 'project_9',
      businessName: 'Northwind Dental',
    })
  })

  it('carries the profile id as both ids when no saved project row exists yet', async () => {
    renderStep({ clientForm: { id: 'client_42', businessName: 'Northwind Dental' }, selectedClientId: 'client_42', loadedProject: null })

    await clickAndWait()

    expect(videoPracticeParams(vi.mocked(openVideoPractice).mock.calls[0][0] as string)).toEqual({
      intent: 'practice',
      source: 'video',
      businessId: 'client_42',
      videoId: 'client_42',
      businessName: 'Northwind Dental',
    })
  })

  it('passes a name alone when no id exists, without inventing one', async () => {
    renderStep({ clientForm: { businessName: 'Only a Name' }, selectedClientId: '', loadedProject: null })

    await clickAndWait()

    const params = videoPracticeParams(vi.mocked(openVideoPractice).mock.calls[0][0] as string)
    expect(params).toEqual({ intent: 'practice', source: 'video', businessName: 'Only a Name' })
    expect(params).not.toHaveProperty('businessId')
    expect(params).not.toHaveProperty('videoId')
  })

  it('disables the action with an explanation when there is no id and no name', async () => {
    renderStep({ clientForm: {}, selectedClientId: '', loadedProject: null })

    const button = practiceButton()
    expect(button.disabled).toBe(true)
    expect(button.title).toMatch(/add the business/i)

    fireEvent.click(button)
    expect(openVideoPractice).not.toHaveBeenCalled()
  })

  it('leaves the project untouched: no approval, no prompt/layout write, no mutations', async () => {
    const ctx = {
      ...baseCtx,
      clientForm: { id: 'client_42', businessName: 'Northwind Dental', offer: 'Free cleaning' },
      selectedClientId: 'client_42',
      loadedProject: {
        id: 'project_9',
        sourceDemoId: 'video-practice-test',
        personalizedPrompt: 'keep me',
        clientId: 'client_42',
        status: 'draft',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    }
    const before = JSON.stringify(ctx)
    vi.mocked(useDemoPersonalize).mockReturnValue(ctx as never)
    render(<StepPreviewApprove />)

    await clickAndWait()

    expect(JSON.stringify(ctx)).toBe(before)
    expect(ctx.approvePersonalization).not.toHaveBeenCalled()
    expect(ctx.updatePreviewComposition).not.toHaveBeenCalled()
    expect(ctx.setPreviewLayout).not.toHaveBeenCalled()
    expect(ctx.createFinalVideo).not.toHaveBeenCalled()
  })

  it('hands the video title and the discovered business facts to SmartSales (already in memory: no request)', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    renderStep({
      clientForm: { id: 'client_42', businessName: 'Northwind Dental', industry: 'Dentist' },
      selectedClientId: 'client_42',
      discoveredProfile: { name: 'Northwind Dental', services: [{ name: 'Implants' }] },
    })
    await clickAndWait()
    expect(peekBriefing()).toMatchObject({ source: 'video', businessName: 'Northwind Dental', industryId: 'dentists', videoTitle: 'Video practice test' })
    expect(peekBriefing()?.facts.map((f) => f.text)).toContain('Services on its website: Implants')
    expect(peekBriefing()?.facts.every((f) => f.provenance === 'discovered')).toBe(true)
    expect(fetchSpy).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('without the smartsalesai entitlement the upgrade path runs and nothing opens or is saved', async () => {
    access.requireEntitlement.mockImplementation(async () => undefined)
    renderStep({ clientForm: { businessName: 'Northwind Dental' } })
    await clickAndWait()
    expect(access.requireEntitlement).toHaveBeenCalledWith('smartsalesai', expect.any(Function))
    expect(openVideoPractice).not.toHaveBeenCalled()
    expect(peekBriefing()).toBeNull()
  })
})
