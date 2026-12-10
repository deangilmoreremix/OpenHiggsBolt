// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { DiscoveryDepthControl, depthScopeHint } from '../DiscoveryDepthControl'

afterEach(cleanup)
const colors = { cyan: '#0ff', muted: '#999', border: '#333' }

describe('scope hint', () => {
  it('states limits for deep and complete, and no number for quick', () => {
    expect(depthScopeHint('quick')).not.toMatch(/\d/)
    expect(depthScopeHint('deep')).toMatch(/up to 24 pages/)
    expect(depthScopeHint('complete_profile')).toMatch(/up to 40 pages/)
  })
  it('renders the hint for the selected depth', () => {
    render(<DiscoveryDepthControl value="deep" onChange={() => {}} colors={colors} />)
    expect(screen.getByTestId('discovery-scope-hint').textContent).toMatch(/24 pages/)
  })
})

describe('category chips', () => {
  it('toggle categories, only for deep/complete', async () => {
    const { fireEvent } = await import('@testing-library/react')
    const seen: string[][] = []
    const { rerender } = render(<DiscoveryDepthControl value="quick" onChange={() => {}} colors={colors} categories={[]} onCategoriesChange={(c) => seen.push(c)} />)
    expect(screen.queryByTestId('discovery-categories')).toBeNull()
    rerender(<DiscoveryDepthControl value="deep" onChange={() => {}} colors={colors} categories={['logo']} onCategoriesChange={(c) => seen.push(c)} />)
    fireEvent.click(screen.getByText('Products'))
    fireEvent.click(screen.getByText('Logos'))
    expect(seen).toEqual([['logo', 'product'], []])
    expect(screen.getByTestId('discovery-categories').textContent).toMatch(/Only the selected/)
  })
})
