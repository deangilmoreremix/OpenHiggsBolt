// @vitest-environment jsdom
/**
 * The batch speech panel builds one record per saved business from that business's own saved website facts, and offers lines that businesses can
 * actually speak, with how many can. Choosing a line fills the script box.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { SAVED_PROFILE_SCHEMA_VERSION } from '../../savedProfile'

const Z = 'https://zedplumbing.example/'
const clients = [
  { id: 'a', businessName: 'Zed Plumbing', name: 'Zoe Zed', website: 'https://zedplumbing.example',
    savedProfile: { schemaVersion: SAVED_PROFILE_SCHEMA_VERSION, host: 'zedplumbing.example', savedAt: '2026-12-10T00:00:00Z', profile: { offers: [{ text: '10% off first visit', source_url: Z }] } } },
  { id: 'b', businessName: 'Pine Dental', name: 'Pat Pine', website: 'https://pinedental.example' },
]
vi.mock('../../clientProfile', () => ({ loadClients: () => clients }))
vi.mock('../../localAI/voice/useLocalVoice', () => ({ useLocalVoice: () => ({ engine: null, state: { consent: true }, ensure: vi.fn() }) }))

import { BatchSpeechPanel } from '../BatchSpeechPanel'

let root: Root | null = null
let container: HTMLDivElement | null = null
afterEach(() => { act(() => root?.unmount()); container?.remove(); root = null; container = null })

async function render() {
  container = document.createElement('div'); document.body.appendChild(container); root = createRoot(container)
  await act(async () => { root!.render(<BatchSpeechPanel defaultOpen />) })
  return container
}

describe('BatchSpeechPanel lines from saved business facts', () => {
  it('lists the lines the saved businesses can speak with how many can, and fills the script when one is chosen', async () => {
    const view = await render()
    expect(view.querySelector('[data-testid="batch-count"]')?.textContent).toMatch(/2 saved clients/)
    const offer = view.querySelector('[data-testid="batch-line-offer"]') as HTMLButtonElement
    expect(offer.textContent).toMatch(/Offer · 1 of 2/)
    expect(view.querySelector('[data-testid="batch-line-intro"]')?.textContent).toMatch(/Introduction · 2 of 2/)
    expect(view.querySelector('[data-testid="batch-line-service"]')).toBeNull()
    await act(async () => { offer.click() })
    expect((view.querySelector('[data-testid="batch-script"]') as HTMLTextAreaElement).value).toBe('{{business_name}} is offering {{offer}}.')
    expect(view.querySelector('[data-testid="batch-count"]')?.textContent).toMatch(/1 lack a value this line uses and will fail/)
  })
})
