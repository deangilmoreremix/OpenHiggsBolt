import { describe, expect, it } from 'vitest'
import { collectTokens, findUnresolvedTokens } from '../rawTokens'

describe('raw placeholders', () => {
  it('finds each distinct placeholder in visible layers, brand and form, skipping hidden layers', () => {
    const src = {
      layers: [{ text: 'Hi {{firstname}}, welcome to {{company}}', visible: true }, { text: 'Hidden {{secret}}', visible: false }, { text: 'No placeholder' }],
      brand: { headline: 'Hello [[firstname]]!', cta: 'Call us', logoUrl: null },
      clientForm: { businessName: 'Acme', offer: '{{discount}} off', n: 5 },
    }
    expect(collectTokens(src).sort()).toEqual(['[[firstname]]', '{{company}}', '{{discount}}', '{{firstname}}'].sort())
    expect(collectTokens({ layers: [{ text: 'All filled in' }] })).toEqual([])
  })
  it('handles empty input', () => { expect(findUnresolvedTokens(undefined)).toEqual([]) })
})
