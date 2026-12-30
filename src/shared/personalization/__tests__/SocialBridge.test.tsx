// @vitest-environment jsdom
/**
 * SocialBridge mounts the bridge strip DURABLE (batches and finished videos kept in this browser, a reload resumes them), exactly as
 * remix-new-editor's SocialPage does. The provider, the host and the editor hand-off are stubbed: only the wiring is asserted here.
 * The real thing runs in a browser: docs/postmill/evidence/bulk-fix-ohb/README.md.
 */
import React, { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

const hostProps = vi.hoisted(() => ({ last: null as null | Record<string, unknown> }))
vi.mock('../PostmillBulkBridgeHost', () => ({ PostmillBulkBridgeHost: (p: Record<string, unknown>) => { hostProps.last = p; return null } }))
vi.mock('../DemoPersonalizeProvider', () => ({
  DemoPersonalizeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useDemoPersonalize: () => ({ openPersonalize: vi.fn() }),
}))
vi.mock('../bulkProjects', () => ({ openBulkProject: vi.fn(async () => ({ ok: true })), readOpenBulkProject: () => null }))

import { SocialBridge } from '../SocialBridge'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root | null = null
afterEach(() => { if (root) act(() => root!.unmount()); root = null; hostProps.last = null })

describe('SocialBridge', () => {
  it('mounts the bridge host durable, with the editor hand-off for the batch panel', async () => {
    const el = document.createElement('div'); document.body.appendChild(el)
    root = createRoot(el)
    await act(async () => { root!.render(<SocialBridge />) })
    expect(hostProps.last?.durable).toBe(true)
    expect(typeof hostProps.last?.openProject).toBe('function')
    el.remove()
  })
})
