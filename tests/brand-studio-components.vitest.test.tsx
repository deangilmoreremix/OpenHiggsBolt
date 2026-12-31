// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import React, { useState } from 'react'

const nav = vi.hoisted(() => ({ params: { id: 'a1' } as Record<string, string> }))
vi.mock('next/navigation', () => ({ useParams: () => nav.params, useRouter: () => ({ push: vi.fn(), back: vi.fn() }), usePathname: () => '/' }))

import { ChipEditor, LinesEditor, SwatchEditor } from '../src/components/brandStudio/editors'
import { ConceptCard } from '../src/components/brandStudio/ConceptCard'
import { PhotoStudio } from '../src/components/brandStudio/PhotoStudio'
import AnimatePage from '../app/(brand-studio)/animate/page'
import NewCampaignPage from '../app/(brand-studio)/brand/[id]/campaigns/new/page'
import AssetEditPage from '../app/(brand-studio)/asset/[id]/edit/page'
import { STUDIO_PLATFORMS } from '../src/lib/brandStudio/platforms'

type Call = { url: string; method: string; body: any }
/** Routes fetch to `handler`; a returned `{ __error }` becomes a 500. Never touches the network (no MuAPI credits). */
function mockFetch(handler: (c: Call) => any) {
  const calls: Call[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: any, init: any = {}) => {
    const c: Call = { url: String(url), method: init.method || 'GET', body: init.body && typeof init.body === 'string' ? JSON.parse(init.body) : undefined }
    calls.push(c)
    const out = await handler(c)
    if (out?.__error) return { ok: false, status: 500, json: async () => ({ error: out.__error }) } as never
    return { ok: true, status: 200, json: async () => ({ data: out ?? [] }) } as never
  }))
  return calls
}
const animateBtn = () => document.querySelector('[data-action="animate"]') as HTMLButtonElement
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

beforeEach(() => { localStorage.setItem('muapi_key', 'test-key') })
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); window.history.pushState({}, '', '/') })

describe('DNA editors', () => {
  function Chips({ initial = [] as string[] }) { const [v, set] = useState(initial); return <ChipEditor label="Tone of voice" values={v} onChange={set} /> }
  it('chip editor: empty text, placeholder, Enter adds, trims, ignores empty and duplicates, × removes', () => {
    render(<Chips />)
    expect(screen.getByText('None yet — add below.')).toBeTruthy()
    const input = screen.getByPlaceholderText('Add and press Enter') as HTMLInputElement
    fireEvent.change(input, { target: { value: '  bold ' } }); fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.change(input, { target: { value: 'bold' } }); fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.change(input, { target: { value: '   ' } }); fireEvent.keyDown(input, { key: 'Enter' })
    expect(screen.getAllByText('bold')).toHaveLength(1)
    expect(input.value).toBe('')
    fireEvent.click(screen.getByLabelText('Remove bold'))
    expect(screen.getByText('None yet — add below.')).toBeTruthy()
  })

  function Lines({ initial = [] as string[] }) { const [v, set] = useState(initial); return <LinesEditor label="Key messages" values={v} onChange={set} /> }
  it('key messages: editable inline, duplicates allowed, × removes', () => {
    render(<Lines initial={['one']} />)
    const add = screen.getByPlaceholderText('Add a key message')
    fireEvent.change(add, { target: { value: 'one' } }); fireEvent.keyDown(add, { key: 'Enter' })
    const inputs = screen.getAllByDisplayValue('one') as HTMLInputElement[]
    expect(inputs).toHaveLength(2)
    fireEvent.change(inputs[0], { target: { value: 'uno' } })
    expect(screen.getByDisplayValue('uno')).toBeTruthy()
    fireEvent.click(screen.getAllByLabelText('Remove message')[0])
    expect(screen.queryByDisplayValue('uno')).toBeNull()
  })

  function Swatches({ initial = [] as string[] }) { const [v, set] = useState(initial); return <SwatchEditor label="Primary" values={v} onChange={set} /> }
  it('palette: accepts #rrggbb, rrggbb and #rgb; ignores invalid and duplicates; edits in place; removes', () => {
    render(<Swatches initial={['#112233']} />)
    const text = screen.getByPlaceholderText('#3366ff') as HTMLInputElement
    expect(text.value).toBe('#')
    const add = (v: string) => { fireEvent.change(text, { target: { value: v } }); fireEvent.keyDown(text, { key: 'Enter' }) }
    add('AABBCC'); add('#F0A'); add('#nothex'); add('#112233'); add('#ABC')
    expect(screen.getByText('#aabbcc')).toBeTruthy()
    expect(screen.getByText('#ff00aa')).toBeTruthy()
    expect(screen.getAllByText(/^#[0-9a-f]{6}$/)).toHaveLength(3)
    expect(text.value).toBe('#')
    fireEvent.change(screen.getByLabelText('Edit #112233'), { target: { value: '#445566' } })
    expect(screen.getByText('#445566')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('Remove #445566'))
    expect(screen.queryByText('#445566')).toBeNull()
  })
})

describe('campaign concept card', () => {
  const brand = { id: 'b1', brandName: 'Acme', url: 'https://acme.test' }
  const campaign = { id: 'c1', brand_id: 'b1' }
  const concept = { title: 'T', theme: 'Th', hook: 'H', key_message: '', cta: 'Go', tone_notes: '', visual_direction: 'Vis', recommended_platforms: ['linkedin'] }

  it('shows only filled rows, is closed by default and pre-selects recommended platforms', () => {
    render(<ConceptCard concept={concept} index={0} brand={brand} campaign={campaign} assets={[]} hasKey onAsset={() => {}} />)
    expect(screen.getByText('Hook')).toBeTruthy(); expect(screen.getByText('CTA')).toBeTruthy(); expect(screen.getByText('Visual')).toBeTruthy()
    expect(screen.queryByText('Key message')).toBeNull(); expect(screen.queryByText('Tone')).toBeNull()
    expect(screen.queryByText('Platforms')).toBeNull()
    fireEvent.click(screen.getByText('Generate assets →'))
    expect(screen.getByText('Hide platforms')).toBeTruthy()
    expect(screen.getAllByRole('checkbox')).toHaveLength(8)
    expect(screen.getAllByRole('checkbox').filter((c) => (c as HTMLInputElement).checked)).toHaveLength(1)
    expect(screen.getByText('1 selected')).toBeTruthy()
    expect(screen.getByText('Generate 1')).toBeTruthy()
  })

  it('pre-selects all 8 when no recommendation matches', () => {
    render(<ConceptCard concept={{ ...concept, recommended_platforms: ['google_ad'] }} index={0} brand={brand} campaign={campaign} assets={[]} hasKey onAsset={() => {}} />)
    fireEvent.click(screen.getByText('Generate assets →'))
    expect(screen.getByText('8 selected')).toBeTruthy()
    expect(screen.getByText('Generate 8')).toBeTruthy()
  })

  it('renders its own assets as thumbnails linking to the editor', () => {
    render(<ConceptCard concept={concept} index={0} brand={brand} campaign={campaign} hasKey onAsset={() => {}}
      assets={[{ id: 'x1', platform: 'twitter', headline: 'Big', cta: 'Buy', image_url: 'https://i.test/1.png' }]} />)
    const link = screen.getByText('Big').closest('a')!
    expect(link.getAttribute('href')).toBe('/asset/x1/edit')
    expect(within(link).getByText('X / Twitter — Post (16:9)')).toBeTruthy()
    expect(within(link).getByText('Buy')).toBeTruthy(); expect(within(link).getByText('Edit →')).toBeTruthy()
    expect(screen.getByText('Generated assets (1)')).toBeTruthy()
  })

  it('generates with a pool of 3, keeps going after a platform error and reports progress', async () => {
    let inFlight = 0, peak = 0
    const created: any[] = []
    mockFetch(async (c) => {
      if (c.url === '/api/brand-studio') {
        inFlight++; peak = Math.max(peak, inFlight); await sleep(15); inFlight--
        if (c.body.platform === 'twitter') return { __error: 'x'.repeat(200) }
        return { platform: c.body.platform, headline: `h-${c.body.platform}`, body: '', cta: 'c', imageUrl: 'https://i.test/x.png' }
      }
      created.push(c.body.data); return { id: `row-${created.length}`, ...c.body.data }
    })
    const onAsset = vi.fn()
    render(<ConceptCard concept={{ ...concept, recommended_platforms: [] }} index={2} brand={brand} campaign={campaign} assets={[]} hasKey onAsset={onAsset} />)
    fireEvent.click(screen.getByText('Generate assets →'))
    await waitFor(() => expect((screen.getByText('Generate 8') as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByText('Generate 8'))
    await waitFor(() => expect(screen.getByText(/^error — /)).toBeTruthy(), { timeout: 3000 })
    await waitFor(() => expect(onAsset).toHaveBeenCalledTimes(7), { timeout: 3000 })
    expect(peak).toBe(3)
    expect(screen.getByText(/^error — /).textContent).toBe(`error — ${'x'.repeat(80)}`)
    expect(created).toHaveLength(7)
    expect(created.every((r) => r.concept_index === 2 && r.campaign_id === 'c1' && r.brand_id === 'b1')).toBe(true)
    expect(created.map((r) => r.platform).sort()).toEqual(STUDIO_PLATFORMS.map((p) => p.id).filter((id) => id !== 'twitter').sort())
    await waitFor(() => expect(screen.getByText('Generate 8')).toBeTruthy()) // back to idle label
  })
})

describe('Photo Studio', () => {
  const rows = [
    { id: 'p1', brand_id: null, style: 'Studio white', category: 'General', image_url: 'https://i.test/p1.png' },
    { id: 'p2', brand_id: 'b1', style: 'Marble clean', category: 'Beauty', image_url: 'https://i.test/p2.png' },
  ]
  const brands = [{ id: 'b1', brand_name: 'Acme', url: 'https://acme.test' }]
  const store = (c: Call) => {
    if (c.url.includes('kind=brand')) return brands
    if (c.url.includes('kind=photoshoot')) return c.url.includes('brand_id=b1') ? [rows[1]] : rows
  }

  it('shows brand-less shots on the global route, header, empty product state and nothing preselected', async () => {
    mockFetch(store)
    render(<PhotoStudio />)
    expect(screen.getByText('Product photography')).toBeTruthy()
    expect(screen.getByText('No product image')).toBeTruthy()
    expect(screen.getByText('Upload a product first')).toBeTruthy()
    await waitFor(() => expect(screen.getByAltText('Studio white')).toBeTruthy())
    expect(screen.queryByAltText('Marble clean')).toBeNull()
    expect(screen.getByText('Animate →').getAttribute('href')).toBe('/animate?image=https%3A%2F%2Fi.test%2Fp1.png&sourceType=photoshoot&sourceId=p1')
    expect(screen.queryByText('Brand context: Acme')).toBeNull()
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0)
    expect((screen.getByPlaceholderText(/Optional direction \(e\.g\./) as HTMLTextAreaElement).placeholder).toBe("Optional direction (e.g. 'autumn tones, single product, no humans')")
  })

  it('brand-scoped route shows that brand context and only its shots', async () => {
    const calls = mockFetch(store)
    render(<PhotoStudio brandId="b1" />)
    await waitFor(() => expect(screen.getByText('Brand context: Acme')).toBeTruthy())
    await waitFor(() => expect(screen.getByAltText('Marble clean')).toBeTruthy())
    expect(screen.queryByAltText('Studio white')).toBeNull()
    expect(calls.some((c) => c.url.includes('kind=photoshoot') && c.url.includes('brand_id=b1'))).toBe(true)
    expect(screen.queryByLabelText('Brand')).toBeNull()
  })

  it('multi-selects across category tabs, runs a batch with a pool of 2, shows per-card errors, then clears the selection', async () => {
    let inFlight = 0, peak = 0
    const saved: any[] = []
    mockFetch(async (c) => {
      if (c.url === '/api/brand-studio') {
        inFlight++; peak = Math.max(peak, inFlight); await sleep(15); inFlight--
        if (c.body.style === 'dark_dramatic') return { __error: 'e'.repeat(300) }
        return { styleLabel: `L-${c.body.style}`, category: 'General', imageUrl: `https://i.test/${c.body.style}.png` }
      }
      if (c.method === 'POST') { saved.push(c.body.data); return { id: `s${saved.length}`, ...c.body.data } }
      if (c.url.includes('kind=brand')) return []
      return []
    })
    render(<PhotoStudio />)
    fireEvent.change(screen.getByPlaceholderText('…or paste an image URL'), { target: { value: 'https://i.test/product.png' } })
    expect(screen.getByText('Generate 0 shots')).toBeTruthy()
    const pick = (name: string) => fireEvent.click(screen.getByText(name).closest('button')!)
    pick('Studio white'); pick('Dark dramatic'); pick('Lifestyle natural')
    fireEvent.click(screen.getByText('Beauty')); pick('Marble clean')
    fireEvent.click(screen.getByText('General'))
    expect(screen.getByText('Studio white').closest('button')!.getAttribute('aria-pressed')).toBe('true') // persists across tabs
    expect(screen.getByText('Generate 4 shots')).toBeTruthy()
    await waitFor(() => expect((screen.getByText('Generate 4 shots') as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByText('Generate 4 shots'))
    await waitFor(() => expect(document.querySelectorAll('[data-shot]').length).toBe(4))
    await waitFor(() => expect(document.querySelectorAll('[data-status="running"]').length).toBe(0), { timeout: 3000 })
    expect(peak).toBe(2)
    expect(saved).toHaveLength(3)
    expect(saved[0]).toMatchObject({ product_url: 'https://i.test/product.png' })
    const err = document.querySelector('[data-status="error"]')!
    expect(err.textContent).toContain('e'.repeat(100)); expect(err.textContent).not.toContain('e'.repeat(101))
    expect(screen.getByText('Generate 0 shots')).toBeTruthy() // selection cleared after the batch
    expect(document.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0)
  })
})

describe('Animate page', () => {
  const frame = 'https://i.test/frame.png'
  const prompts = { asset: /^Subtle hero motion/, photoshoot: /^Slow rotational camera move/, upload: /^Cinematic motion/ }

  it('reads image/sourceType/sourceId/brandId from the query, offers the three defaults and 720p by default', async () => {
    window.history.pushState({}, '', `/animate?image=${encodeURIComponent(frame)}&sourceType=photoshoot&sourceId=s9&brandId=b1`)
    mockFetch(() => [])
    render(<AnimatePage />)
    await waitFor(() => expect(screen.getByAltText('Source frame').getAttribute('src')).toBe(frame))
    const prompt = () => (screen.getByLabelText('Motion prompt') as HTMLTextAreaElement).value
    expect(prompt()).toMatch(prompts.photoshoot)
    fireEvent.click(screen.getByText('Use default (asset)')); expect(prompt()).toMatch(prompts.asset)
    fireEvent.click(screen.getByText('Use default (upload)')); expect(prompt()).toMatch(prompts.upload)
    fireEvent.click(screen.getByText('Use default (photoshoot)')); expect(prompt()).toMatch(prompts.photoshoot)
    expect(document.querySelector('[data-resolution="720p"]')!.getAttribute('style')).toContain('var(--color-primary)')
    expect(screen.getByText('The video aspect ratio matches the source image. For 9:16 stories, upload or pick a 9:16 frame.')).toBeTruthy()
    expect(document.querySelectorAll('[data-duration]')).toHaveLength(2) // MuAPI only accepts 5s / 10s
    expect(screen.getByText('No animations yet. Pick a frame above and animate it.')).toBeTruthy()
  })

  it('falls back to upload and disables Animate without a frame', () => {
    mockFetch(() => [])
    render(<AnimatePage />)
    expect(screen.getByText('No frame')).toBeTruthy()
    expect(screen.getByText('Upload frame')).toBeTruthy()
    expect(animateBtn().disabled).toBe(true)
    expect((screen.getByLabelText('Motion prompt') as HTMLTextAreaElement).value).toMatch(prompts.upload)
  })

  it('animates, prepends a running card, saves the row with the source ids; an uploaded replacement resets them', async () => {
    window.history.pushState({}, '', `/animate?image=${encodeURIComponent(frame)}&sourceType=asset&sourceId=a7&brandId=b1`)
    const created: any[] = []
    const calls = mockFetch(async (c) => {
      if (c.url === '/api/brand-studio') {
        if (c.body.action === 'animate') { await sleep(30); return { requestId: 'r1' } }
        if (c.body.action === 'poll') return { status: 'completed', url: `https://v.test/${created.length}.mp4` }
        if (c.body.action === 'upload') return { url: 'https://i.test/new.png' }
      }
      if (c.method === 'POST') { created.push(c.body.data); return { id: `an${created.length}`, ...c.body.data } }
      return []
    })
    render(<AnimatePage />)
    await waitFor(() => expect(screen.getByAltText('Source frame')).toBeTruthy())
    await waitFor(() => expect(animateBtn().disabled).toBe(false))
    fireEvent.click(animateBtn())
    await waitFor(() => expect(screen.getByText('Rendering…')).toBeTruthy())
    expect(document.querySelector('[data-render="running"]')!.textContent).toContain('rendering…')
    await waitFor(() => expect(document.querySelector('[data-render="done"]')).toBeTruthy(), { timeout: 3000 })
    expect(created[0]).toMatchObject({ source_image_url: frame, source_type: 'asset', source_id: 'a7', brand_id: 'b1', resolution: '720p', duration: 5 })
    const video = document.querySelector('video')!
    expect(video.getAttribute('poster')).toBe(frame); expect(video.loop).toBe(true); expect(video.muted).toBe(true); expect(video.controls).toBe(true)
    expect(screen.getByText('Open ↗').getAttribute('href')).toBe('https://v.test/0.mp4')
    expect(screen.getByText('asset · 5s · 720p')).toBeTruthy()
    expect(calls.find((c) => c.body?.action === 'animate')!.body).toMatchObject({ sourceUrl: frame, duration: 5, resolution: '720p' })

    // Replace the frame: it is now a plain upload with no stale id.
    const file = new File(['x'], 'f.png', { type: 'image/png' })
    fireEvent.change(document.querySelector('[data-field="frame-file"]')!, { target: { files: [file] } })
    await waitFor(() => expect(screen.getByAltText('Source frame').getAttribute('src')).toBe('https://i.test/new.png'))
    fireEvent.click(animateBtn())
    await waitFor(() => expect(created).toHaveLength(2), { timeout: 3000 })
    expect(created[1].source_type).toBe('upload')
    expect(created[1].source_id).toBeUndefined()
  })

  it('lists the latest 24 renders across brands; rows without a video are error cards', async () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, source_image_url: frame, source_type: 'upload', duration: 10, resolution: '1080p', prompt: `p${i}`, video_url: i === 1 ? null : `https://v.test/${i}.mp4` }))
    mockFetch((c) => (c.url.includes('kind=animation') ? rows : []))
    render(<AnimatePage />)
    await waitFor(() => expect(document.querySelectorAll('[data-render]').length).toBe(24))
    expect(document.querySelectorAll('[data-render="error"]')).toHaveLength(1)
    expect(screen.getAllByText('upload · 10s · 1080p').length).toBe(24)
  })
})

describe('New campaign page', () => {
  it('preselects Product launch, labels the fields and shows the brand', async () => {
    nav.params = { id: 'b1' }
    mockFetch((c) => (c.url.includes('kind=brand') ? { id: 'b1', url: 'https://acme.test', brand_name: 'Acme' } : []))
    render(<NewCampaignPage />)
    expect(screen.getByText('New campaign')).toBeTruthy()
    await waitFor(() => expect(screen.getByText('For Acme')).toBeTruthy())
    expect(screen.getByText('← Back to DNA').getAttribute('href')).toBe('/brand/b1')
    expect(screen.getByText('Goal')).toBeTruthy()
    expect(screen.getAllByRole('radio')).toHaveLength(6)
    expect((screen.getByDisplayValue('product-launch') as HTMLInputElement).checked).toBe(true)
    expect(screen.getByLabelText('Custom direction (optional)').getAttribute('placeholder')).toBe('e.g. focus on the new pricing tier, target indie devs, summer angle')
    expect(screen.getByText('Generate 4 concepts')).toBeTruthy()
  })
})

describe('Asset editor', () => {
  const asset = { id: 'a1', brand_id: 'b1', campaign_id: 'c1', concept_index: 0, platform: 'twitter', image_url: 'https://i.test/old.png', headline: 'Head', body: 'Body', cta: 'Go', canvas_data: null }
  const setup = (extra?: (c: Call) => any) => mockFetch(async (c) => {
    const r = await extra?.(c); if (r !== undefined) return r
    if (c.url.includes('kind=asset') && c.method === 'GET') return asset
    if (c.url.includes('kind=brand')) return { id: 'b1', url: 'https://acme.test', brand_name: 'Acme', fonts: 'Poppins, -apple-system', primary_colors: '#112233', secondary_colors: '#445566' }
    if (c.url.includes('kind=campaign')) return { id: 'c1', concepts: [{ title: 'T', hook: 'h' }] }
    if (c.method === 'PATCH') return { ...asset, ...c.body.data }
  })

  it('has the upstream top bar, a font select with brand fonts first, and palette swatches', async () => {
    nav.params = { id: 'a1' }
    setup()
    render(<AssetEditPage />)
    await waitFor(() => expect(screen.getByText('← Back to campaign')).toBeTruthy())
    expect(screen.getByText('← Back to campaign').getAttribute('href')).toBe('/campaign/c1')
    expect(screen.getByText('Clean background').getAttribute('title')).toBe('Generate a clean background with no baked-in text')
    expect(screen.getByText('Animate →').getAttribute('href')).toBe('/animate?image=https%3A%2F%2Fi.test%2Fold.png&sourceType=asset&sourceId=a1')
    const select = document.querySelector('[data-field="font"]') as HTMLSelectElement
    const opts = Array.from(select.options).map((o) => o.textContent)
    expect(opts.slice(0, 2)).toEqual(['Poppins (brand)', 'System Sans'])
    expect(select.value).toBe('Poppins, system-ui, sans-serif') // never a blank select
    for (const c of ['#ffffff', '#000000', '#112233', '#445566']) expect(document.querySelectorAll(`[data-swatch="${c}"]`).length).toBe(2) // colour + background rows
    expect(document.querySelectorAll('[data-swatch="none"]')).toHaveLength(1)
    expect(screen.getByText('bottom left')).toBeTruthy()
  })

  it('persists a swapped image immediately and disables the controls while busy', async () => {
    nav.params = { id: 'a1' }
    const calls = setup(async (c) => { if (c.body?.action === 'regenerate-image') { await sleep(30); return { imageUrl: 'https://i.test/new.png' } } })
    render(<AssetEditPage />)
    await waitFor(() => expect(screen.getByText('Swap image')).toBeTruthy())
    await waitFor(() => expect((screen.getByText('Swap image') as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByText('Swap image'))
    await waitFor(() => expect(screen.getByText('Regenerating…')).toBeTruthy())
    expect((screen.getByText('Clean background') as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByText('Save') as HTMLButtonElement).disabled).toBe(true)
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true))
    expect(calls.find((c) => c.method === 'PATCH')!.body).toMatchObject({ kind: 'asset', id: 'a1', data: { image_url: 'https://i.test/new.png' } })
    await waitFor(() => expect(screen.getByText('Animate →').getAttribute('href')).toContain(encodeURIComponent('https://i.test/new.png')))
    expect(calls.find((c) => c.body?.noText !== undefined)!.body.noText).toBe(false)
  })
})
