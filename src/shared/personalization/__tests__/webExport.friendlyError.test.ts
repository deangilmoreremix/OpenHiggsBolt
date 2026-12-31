import { describe, expect, it } from 'vitest'
import { friendlyRenderError } from '../webExport'

describe('friendlyRenderError', () => {
  it('replaces the browsers\' bare fetch failures with a plain-language message', () => {
    for (const m of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.']) {
      expect(friendlyRenderError(new TypeError(m))).toMatch(/couldn't read this video/)
    }
  })
  it('turns Remotion\'s frame-wait timeout (a stack trace) into a plain message', () => {
    const raw = 'A delayRender() "Extracting frame at time 0 from https://x/y.webm" was called but not cleared after 28000ms. Retries left: 1'
    expect(friendlyRenderError(new Error(raw))).toMatch(/took too long to load/)
    // the renderer's own wait gives up with just the label of what it was waiting for
    expect(friendlyRenderError(new Error('Extracting frame at time 0 from https://x/y.webm'))).toMatch(/took too long to load/)
  })
  it('keeps every other message, and has a default', () => {
    expect(friendlyRenderError(new Error('Encoder crashed'))).toBe('Encoder crashed')
    expect(friendlyRenderError('x')).toBe('The in-browser render failed.')
  })
})
