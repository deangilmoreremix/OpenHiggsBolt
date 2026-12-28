import { afterEach, describe, expect, it } from 'vitest'
import { cancelActiveExport, claimRenderSlot, isExportActive, resetActiveExport } from '../webExport'

afterEach(() => resetActiveExport())

describe('claimRenderSlot (same contract as remix-new-editor)', () => {
  it('hands out one slot at a time and reports the export as active', () => {
    const a = claimRenderSlot()
    expect(a).not.toBeNull()
    expect(isExportActive()).toBe(true)
    expect(claimRenderSlot()).toBeNull() // duplicate request refused
    a!.release()
    expect(isExportActive()).toBe(false)
    expect(claimRenderSlot()).not.toBeNull()
  })

  it('release is owned: a stale release cannot free a newer slot', () => {
    const a = claimRenderSlot()!
    a.release()
    const b = claimRenderSlot()!
    a.release() // stale
    expect(isExportActive()).toBe(true)
    b.release()
    expect(isExportActive()).toBe(false)
  })

  it('cancelling aborts the owner signal and the slot stays blocked through the settle grace', () => {
    const a = claimRenderSlot()!
    expect(cancelActiveExport()).toBe(true)
    expect(a.controller.signal.aborted).toBe(true)
    expect(claimRenderSlot()).toBeNull() // still unwinding
    a.release() // owner finishes unwinding
    expect(claimRenderSlot()).not.toBeNull()
  })

  it('cancel with nothing running is a no-op', () => {
    expect(cancelActiveExport()).toBe(false)
  })
})
