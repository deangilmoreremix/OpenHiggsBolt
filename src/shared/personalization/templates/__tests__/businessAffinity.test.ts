import { describe, it, expect } from 'vitest'
import { businessAffinity, recommendDesigns } from '../recommendations'
import type { RemotionDesignTemplate } from '../types'

const d = (id: string, name: string, description: string): RemotionDesignTemplate => ({
  id, name, description, category: 'animated-headline', source: {} as never, component: 'x' as never, capabilities: {} as never,
})

describe('businessAffinity', () => {
  it('names the match from the design\'s own words, and nothing without a hint', () => {
    expect(businessAffinity(d('a', 'Menu board', 'Dish names and prices'), { category: 'Italian restaurant' })).toBe('suits Italian restaurant')
    expect(businessAffinity(d('a', 'Menu board', 'Dish names'), null)).toBeNull()
    expect(businessAffinity(d('a', 'Plain title', 'Simple'), { category: 'Italian restaurant' })).toBeNull()
  })
  it('uses tone when the category does not match', () => {
    expect(businessAffinity(d('a', 'Bold title', 'High impact'), { category: 'plumber', tone: 'confident and bold' })).toBe('matches a confident and bold tone')
  })
})

describe('recommendDesigns with a business hint', () => {
  const designs = [d('plain', 'Aaa plain', 'Simple title'), d('menu', 'Zzz menu board', 'Dish names and prices')]
  const run = (business?: { category?: string }) => recommendDesigns({ designs, aspectRatio: '16:9', goal: 'introduce', available: {}, business })
  it('lifts the suiting design above an equal one and says why; without a hint order is unchanged', () => {
    expect(run()[0].design.id).toBe('plain')
    const hinted = run({ category: 'restaurant' })
    expect(hinted[0].design.id).toBe('menu')
    expect(hinted[0].reason).toContain('suits restaurant')
  })
})
