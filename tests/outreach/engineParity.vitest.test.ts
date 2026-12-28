import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script
import { check, templateIds } from '../../scripts/outreach-engine-parity.mjs'

describe('the bundled personalized-thumbnail engine matches the authoritative one', () => {
  it('has no drift: shared files identical, every file classified, same 30 style ids', () => {
    const { problems, templates } = check()
    expect(problems).toEqual([])
    expect(templates).toBe(30)
  })
  it('lists the QR style among the 30 ids (it is offered once prospect links exist)', () => {
    const ids: string[] = templateIds(new URL('../../components/social-publishing/thumbnail/designer/personalized', import.meta.url).pathname)
    expect(ids).toContain('qr-card')
    expect(new Set(ids).size).toBe(30)
  })
})
