import { describe, it, expect } from 'vitest'
import { startingPuck } from '../PageEditor'

describe('startingPuck: older pages open in the editor', () => {
  it('keeps the saved Puck data when there is some', () => {
    const puck = { content: [{ type: 'Hero', props: { id: 'h' } }], root: { props: {} }, zones: {} }
    expect(startingPuck({ puck })).toBe(puck)
  })
  it('gives an empty config, a config with no Puck data and a missing config the complete starter content', () => {
    for (const cfg of [{}, { template: 'puck-starter', headline: 'Old shape' }, null, undefined, { puck: {} }]) {
      const p = startingPuck(cfg)
      expect(Array.isArray(p?.content) && p.content.length > 0).toBe(true)
    }
  })
})
