// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BulkDiscoveryPanel } from '../BulkDiscoveryPanel'
import type { BulkApi } from '../bulkDiscovery'

const colors = { cyan: '#0ff', muted: '#999', border: '#333' }
const results: any[] = [
  { id: 'a', name: 'Alpha Plumbing', category: 'plumber', website: 'https://alpha.example', city: 'Austin', phone: '555-1' },
  { id: 'b', name: 'Beta Roofing', category: 'roofer', website: 'https://beta.example' },
  { id: 'c', name: 'No Site Co' },
]
const prof: any = { name: 'X', products: [{ name: 'P', source_url: 'https://alpha.example/p' }] }
const okApi = (): BulkApi & { starts: string[] } => {
  const starts: string[] = []
  return { starts, start: async (u) => { starts.push(u); return { profile: prof, assetCount: 2 } }, poll: async () => ({ status: 'complete' }), cancel: async () => {} }
}

afterEach(cleanup)

describe('BulkDiscoveryPanel', () => {
  it('stays hidden unless there are at least two businesses with a website', () => {
    const { container } = render(<BulkDiscoveryPanel results={[results[0], results[2]]} clients={[]} saveClient={vi.fn()} colors={colors} api={okApi()} />)
    expect(container.innerHTML).toBe('')
  })

  it('saves each selected business as a client with its profile, and lists businesses without a site nowhere', async () => {
    const saved: any[] = []
    const api = okApi()
    render(<BulkDiscoveryPanel results={results} clients={[]} saveClient={(c) => saved.push(c)} colors={colors} api={api} />)
    expect(screen.queryByLabelText('Select No Site Co')).toBeNull()
    fireEvent.click(screen.getByTestId('bulk-select-all'))
    fireEvent.click(screen.getByTestId('bulk-start'))
    await waitFor(() => expect(saved).toHaveLength(2))
    expect(api.starts.sort()).toEqual(['https://alpha.example', 'https://beta.example'])
    expect(saved.map((c) => c.businessName).sort()).toEqual(['Alpha Plumbing', 'Beta Roofing'])
    expect(saved[0].savedProfile.profile.products[0].name).toBe('P')
    expect(saved[0].website).toMatch(/\.example$/)
  })

  it('does not re-read a business that already has a fresh saved profile', async () => {
    const api = okApi()
    const saved: any[] = []
    const { snapshotProfile } = await import('../savedProfile')
    const fresh = snapshotProfile(prof, 'deep', 'alpha.example')!
    render(<BulkDiscoveryPanel results={results} clients={[{ id: 'k', website: 'alpha.example', businessName: 'Alpha', savedProfile: fresh } as any]} saveClient={(c) => saved.push(c)} colors={colors} api={api} />)
    fireEvent.click(screen.getByTestId('bulk-select-all'))
    fireEvent.click(screen.getByTestId('bulk-start'))
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(api.starts).toEqual(['https://beta.example'])
    expect(screen.getByText(/1 already saved/)).toBeTruthy()
  })

  it('shows a per-business failure and offers Retry failed', async () => {
    let n = 0
    const api: BulkApi = { start: async () => { if (++n === 1) throw new Error('blocked by site'); return { profile: prof } }, poll: async () => ({ status: 'complete' }), cancel: async () => {} }
    render(<BulkDiscoveryPanel results={results} clients={[]} saveClient={vi.fn()} colors={colors} api={api} />)
    fireEvent.click(screen.getByTestId('bulk-select-all'))
    fireEvent.click(screen.getByTestId('bulk-start'))
    await waitFor(() => expect(screen.getByTestId('bulk-retry')).toBeTruthy())
    expect(screen.getByText(/blocked by site/)).toBeTruthy()
  })
})
