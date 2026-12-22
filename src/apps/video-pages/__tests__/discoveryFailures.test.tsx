// @vitest-environment jsdom
// What a person reading a website sees when the read fails or is restarted: our plain wording, never the worker's.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
import { useBusinessDiscovery, clearDiscoveryCache, failureMessage } from '../useBusinessDiscovery'
import { DISCOVERY_MESSAGES } from '@/src/server/discoveryErrors'

const flush = async () => { await act(async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve() }) }
const answer = (body: any, status = 200) => ({ ok: status < 400, status, json: async () => body }) as any
let probe: any
function Probe() { probe = useBusinessDiscovery({ pollMs: 5, maxPolls: 200 }); return null }
const mount = () => { const h = document.createElement('div'); document.body.appendChild(h); act(() => { createRoot(h).render(<Probe />) }) }
const sleep = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })

beforeEach(() => { document.body.innerHTML = ''; clearDiscoveryCache(); vi.stubGlobal('fetch', vi.fn()) })
afterEach(() => { vi.unstubAllGlobals() })

describe('failureMessage', () => {
  it('shows only a message the server wrote for a known failure code', () => {
    expect(failureMessage({ errorCode: 'DISCOVERY_ROBOTS_BLOCKED', errorMessage: DISCOVERY_MESSAGES.DISCOVERY_ROBOTS_BLOCKED.message })).toBe(DISCOVERY_MESSAGES.DISCOVERY_ROBOTS_BLOCKED.message)
  })
  it('never passes worker text through: an unknown code, or no code, gets the generic line', () => {
    const generic = 'We could not read that website. Check the address and try again.'
    expect(failureMessage({ errorCode: 'BEAM_ERROR', errorMessage: 'Scrapling Traceback at crawler.py:12' })).toBe(generic)
    expect(failureMessage({ errorMessage: 'robots.txt disallows crawling the homepage' })).toBe(generic)
    expect(failureMessage(null)).toBe(generic)
  })
})

describe('useBusinessDiscovery failures', () => {
  it('a site that blocks automated readers shows the plain "blocks automated readers" message', async () => {
    ;(fetch as any)
      .mockResolvedValueOnce(answer({ jobId: 'j1', status: 'pending', discoveredAssets: [] }, 202))
      .mockResolvedValue(answer({ status: 'error', errorCode: 'DISCOVERY_SITE_BLOCKED', errorMessage: DISCOVERY_MESSAGES.DISCOVERY_SITE_BLOCKED.message, result: { discoveredAssets: [] } }))
    mount()
    act(() => { void probe.start('blocked.test') }); await sleep(60); await flush()
    expect(probe.status).toBe('error')
    expect(probe.error).toBe(DISCOVERY_MESSAGES.DISCOVERY_SITE_BLOCKED.message)
    expect(probe.error).not.toMatch(/beam|scrapling|robots\.txt|captcha/i)
  })
  it('a lost read (404 from the status call) is not shown as "Job not found"', async () => {
    ;(fetch as any)
      .mockResolvedValueOnce(answer({ jobId: 'j2', status: 'pending', discoveredAssets: [] }, 202))
      .mockResolvedValue(answer({ error: 'Job not found' }, 404))
    mount()
    act(() => { void probe.start('lost.test') }); await sleep(60); await flush()
    expect(probe.status).toBe('error')
    expect(probe.error).toBe('That read is no longer available. Start it again.')
  })
  it('says it is restarting while the server starts a lost read again, then clears it when the read finishes', async () => {
    let phase: 'restarting' | 'done' = 'restarting'
    ;(fetch as any).mockImplementation(async (url: string) => {
      if (!String(url).includes('/status')) return answer({ jobId: 'j3', status: 'pending', discoveredAssets: [] }, 202)
      return phase === 'restarting'
        ? answer({ status: 'running', restarting: true })
        : answer({ status: 'complete', result: { discoveredAssets: [{ url: 'https://a.test/i.jpg', category: 'product' }] } })
    })
    mount()
    act(() => { void probe.start('slow.test') }); await sleep(30); await flush()
    expect(probe.restarting).toBe(true)
    expect(probe.status).toBe('discovering')
    phase = 'done'
    await sleep(40); await flush()
    expect(probe.status).toBe('reviewing')
    expect(probe.restarting).toBe(false)
  })
})
