// @vitest-environment jsdom
/**
 * Bulk Create "Open project" must open the saved row (step 4, business details, logo and product), not an empty step 1.
 *
 * The real modal is lazy (`lazyModal.tsx`) and clears its mode when it mounts. That mount lands AFTER the provider's restore effect set the
 * fresh start, so (before the fix) the reset counted as the person starting work, the fresh start ended while the saved project was still
 * loading, and the resume was skipped. This harness mounts a modal stand-in that does exactly that, and delays the saved-project answer.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'

vi.mock('studio/src/muapi', () => ({ uploadFile: vi.fn() }))
vi.mock('../assetUploadService', () => ({ uploadPersonalizationAsset: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }) }))
vi.mock('@/components/SocialPublishProvider', () => ({
  SocialPublishContext: { Provider: ({ children }: any) => children, Consumer: ({ children }: any) => children(null) } as any,
  useSocialPublish: () => { throw new Error('no provider') },
}))
vi.mock('@/lib/authConfig', () => ({
  useAuthConfig: () => ({ apiKey: 'k', openaiKey: '', setApiKey: vi.fn(), setOpenAiKey: vi.fn(), clearApiKey: vi.fn(), clearOpenAiKey: vi.fn(), clearAllKeys: vi.fn(), hasApiKey: true, hasOpenaiKey: false, isAuthenticated: true }),
}))
vi.mock('../promptPersonalizer', () => ({ personalizePrompt: vi.fn(), regeneratePrompt: vi.fn() }))
vi.mock('../generationRouter', () => ({ runGeneration: vi.fn() }))
vi.mock('../postProcessor', () => ({ applyPostProcessing: vi.fn(), generateEndCardImage: vi.fn() }))
vi.mock('../editedAssetPersistence', () => ({ persistEditedPersonalizationAsset: vi.fn() }))

// The lazy modal: shows nothing first, then mounts the modal body one commit later, which clears the mode like the real one.
vi.mock('../lazyModal', async () => {
  const React = await import('react')
  // (reads the provider's context through the Capture below: importing the provider here would be circular)
  const Body = () => { React.useEffect(() => { (window as any).__ctx.setMode(null) }, []); return null }
  const LazyPersonalizationModal = () => { const [ready, setReady] = React.useState(false); React.useEffect(() => { setReady(true) }, []); return ready ? React.createElement(Body) : null }
  return { LazyPersonalizationModal, loadPersonalizationModal: async () => LazyPersonalizationModal }
})

const { DemoPersonalizeProvider, useDemoPersonalize } = await import('../DemoPersonalizeProvider')
const supabase = await import('../supabaseProjectPersistence')
const { factoryProjectRow } = await import('../../../../services/postmill/host-agent-tools/src/factoryProjectRow')

function Capture() { ;(window as any).__ctx = useDemoPersonalize(); return null }

const savedRow = () => {
  const row = factoryProjectRow('master-1', {
    id: 'row-1', idempotencyKey: 'k', label: 'Bright Smile Dental',
    inputProps: { videoUrl: 'https://cdn.example.com/master.mp4', brand: { businessName: 'Bright Smile Dental', offer: 'Free whitening', phone: '(555) 010-0101', website: 'brightsmile.example', logoUrl: 'https://cdn.example.com/logo.png', productUrl: 'https://cdn.example.com/product.jpg' } },
  })
  return supabase.projectStateFromRow({ ...row, id: '2c82b86e-8b54-44b6-97e7-75ef9a046c94' })!
}

async function open(resume: boolean) {
  let release!: () => void
  const gate = new Promise<void>((r) => { release = r })
  const state = savedRow()
  vi.spyOn(supabase, 'loadProject').mockImplementation(async () => { await gate; return { ok: true, data: state } as any })
  const container = document.createElement('div'); document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => { root.render(<DemoPersonalizeProvider><Capture /></DemoPersonalizeProvider>) })
  await act(async () => {
    ;(window as any).__ctx.openPersonalize({
      source: { sourceType: 'studio-project', id: state.sourceDemoId, title: 'Bright Smile Dental', mediaType: 'video', sourceMedia: 'https://cdn.example.com/master.mp4', poster: null, shortPrompt: '', fullPrompt: '', originalPrompt: '', sourceMetadata: {} },
      access: 'authenticated', originStudio: 'bulk-create-agent', ...(resume ? { resume: true } : {}),
    })
  })
  // the modal has mounted and cleared its mode while the saved project is still loading
  await act(async () => { await new Promise((r) => setTimeout(r, 30)) })
  await act(async () => { release(); await new Promise((r) => setTimeout(r, 150)) })
  return (window as any).__ctx
}

beforeEach(() => { localStorage.clear(); vi.restoreAllMocks() })

describe('Open project from Bulk Create', () => {
  it('the saved row is the project that opens: step 4, business details and pictures', async () => {
    const ctx = await open(true)
    expect(ctx.guidedStep).toBe(4)
    expect(ctx.clientForm.businessName).toBe('Bright Smile Dental')
    expect(ctx.clientForm.offer ?? ctx.clientForm.phone).toBeTruthy()
    expect(ctx.assets.logos.length).toBe(1)
    expect(ctx.assets.products.length).toBe(1)
    expect(ctx.resumableProject).toBeNull()
  })
  it('without `resume` the modal still offers the saved project (the reset on mount no longer hides the offer)', async () => {
    const ctx = await open(false)
    expect(ctx.resumableProject).toEqual({ label: 'your last project' })
    expect(ctx.guidedStep).toBe(1)
  })
})
