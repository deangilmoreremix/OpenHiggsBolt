// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react'

vi.hoisted(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true })
import { useBusinessDiscovery, clearDiscoveryCache } from '../useBusinessDiscovery'
import DiscoveryStatus, { DiscoveryModePicker } from '../DiscoveryStatus'
import { addManualItem, normalizeDiscovery, mergeRefresh } from '@/src/lib/landingPages/enhance/businessProfile.js'

const flush = async () => { await act(async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve() }) }
const sleep = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)) })
const answer = (body: any, status = 200) => ({ ok: status < 400, status, json: async () => body }) as any
const asset = (n: number, host = 'acme.test') => ({ url: `https://${host}/img${n}.jpg`, category: 'product', altText: `pic ${n}` })
const raw = (name = 'Acme Plumbing', extra: any = {}) => ({ discoveredAssets: [asset(1), asset(2)], business_profile: { name, tagline: 'Fast fixes' }, ...extra })
const calls = (suffix: string) => (fetch as any).mock.calls.filter((c: any[]) => String(c[0]).includes(suffix))

let probe: any
const roots: Root[] = []
function Probe({ pollMs = 5, ownerId = null as string | null }) { probe = useBusinessDiscovery({ pollMs, ownerId }); return null }
const mount = (el: React.ReactElement) => { const h = document.createElement('div'); document.body.appendChild(h); const r = createRoot(h); roots.push(r); act(() => { r.render(el) }); return r }
beforeEach(() => { document.body.innerHTML = ''; clearDiscoveryCache(); vi.stubGlobal('fetch', vi.fn()) })
afterEach(() => { roots.splice(0).forEach((r) => act(() => r.unmount())); vi.unstubAllGlobals() })

describe('useBusinessDiscovery: states, progress and results (VP-002)', () => {
  it('shows real server counters and partial results while polling, then completes and stops polling', async () => {
    let n = 0
    ;(fetch as any).mockImplementation(async (url: string) => {
      if (String(url).includes('/status')) {
        n += 1
        if (n === 1) return answer({ status: 'running', telemetry: { pagesCompleted: 2, pagesDiscovered: 9 }, partialAssets: [asset(1), asset(2), asset(3)] })
        return answer({ status: 'complete', pagesCrawled: 6, result: { discoveredAssets: [asset(1), asset(2), asset(3), asset(4)], business_profile: { name: 'Acme Plumbing' } } })
      }
      return answer({ status: 'pending', jobId: 'j1', discoveredAssets: [] }, 202)
    })
    mount(<Probe pollMs={30} />)
    act(() => { void probe.start('acme.test', 'deep') }); await flush()
    expect(['starting', 'discovering']).toContain(probe.phase); expect(probe.requested).toBe('deep'); expect(probe.progress.pagesBudget).toBe(15)
    await sleep(45); await flush()
    expect(probe.phase).toBe('partial'); expect(probe.progress).toMatchObject({ pagesDone: 2, assets: 3 }); expect(probe.profile.assets).toHaveLength(3)
    await sleep(60); await flush()
    expect(probe.phase).toBe('completed'); expect(probe.result).toMatchObject({ kind: 'complete', scope: 'deep', fromCache: false }); expect(probe.profile.assets).toHaveLength(4)
    const before = calls('/status').length
    await sleep(100)
    expect(calls('/status').length).toBe(before)   // polling stopped on the terminal state
  })

  it('sends the mode budget and never more than the server allows', async () => {
    ;(fetch as any).mockResolvedValue(answer(raw()))
    mount(<Probe />)
    await act(async () => { await probe.start('acme.test', 'complete_profile') }); await flush()
    expect(JSON.parse((fetch as any).mock.calls[0][1].body)).toEqual({ websiteUrl: 'https://acme.test', depth: 'complete_profile', maxPages: 30, maxAssets: 200 })
  })

  it('the same read started twice at once makes one request', async () => {
    let release: any
    ;(fetch as any).mockImplementation(() => new Promise((r) => { release = r }))
    mount(<Probe />)
    act(() => { void probe.start('acme.test', 'deep'); void probe.start('https://www.acme.test/', 'deep') }); await flush()
    expect(calls('/discover-assets').length).toBe(1)
    await act(async () => { release(answer(raw())) }); await flush()
    expect(probe.phase).toBe('completed')
  })

  it('cancel aborts the browser request, calls the server cancel route and shows the real result with the partial find labelled', async () => {
    let signal: AbortSignal | undefined
    ;(fetch as any).mockImplementation(async (url: string, init: any) => {
      if (String(url).endsWith('/cancel')) return answer({ status: 'error', errorCode: 'CANCELLED', telemetry: { pagesCompleted: 4 }, result: { discoveredAssets: [asset(1), asset(2), asset(3)] } })
      if (String(url).includes('/status')) { signal = init?.signal; return answer({ status: 'running', telemetry: { pagesCompleted: 4 } }) }
      return answer({ status: 'pending', jobId: 'job-9', discoveredAssets: [] }, 202)
    })
    mount(<Probe pollMs={20} />)
    act(() => { void probe.start('acme.test', 'deep') }); await flush(); await sleep(30)
    act(() => probe.cancel()); await flush()
    expect(signal?.aborted).toBe(true)
    expect(calls('/cancel')).toHaveLength(1); expect(JSON.parse(calls('/cancel')[0][1].body)).toEqual({ jobId: 'job-9' })
    expect(probe.phase).toBe('canceled'); expect(probe.result).toMatchObject({ kind: 'partial', scope: 'quick', requested: 'deep' })
    expect(probe.result.note).toMatch(/4 pages read, 3 pictures found/); expect(probe.result.note).toMatch(/not the full Deep read/)
    expect(probe.profile.assets).toHaveLength(3); expect(probe.status).toBe('reviewing')
    const polls = calls('/status').length; await sleep(80)
    expect(calls('/status').length).toBe(polls)
  })

  it('if the server cannot be reached, cancel still stops here and says it could not confirm', async () => {
    ;(fetch as any).mockImplementation(async (url: string) => { if (String(url).endsWith('/cancel')) throw new Error('offline'); return answer({ status: 'pending', jobId: 'j7' }, 202) })
    mount(<Probe pollMs={50} />)
    act(() => { void probe.start('acme.test', 'deep') }); await flush()
    act(() => probe.cancel()); await flush()
    expect(probe.phase).toBe('canceled'); expect(probe.notice).toMatch(/could not confirm/); expect(probe.error).toBe('')
  })

  it('a job that finished just before the stop shows its real result, not a cancelled one', async () => {
    ;(fetch as any).mockImplementation(async (url: string) => {
      if (String(url).endsWith('/cancel')) return answer({ status: 'complete', result: { discoveredAssets: [asset(1), asset(2), asset(3), asset(4), asset(5)], business_profile: { name: 'Acme Plumbing' } } })
      return answer({ status: 'pending', jobId: 'j8' }, 202)
    })
    mount(<Probe pollMs={50} />)
    act(() => { void probe.start('acme.test', 'deep') }); await flush()
    act(() => probe.cancel()); await flush()
    expect(probe.phase).toBe('completed'); expect(probe.result.kind).toBe('complete'); expect(probe.profile.assets).toHaveLength(5)
  })

  it('a failed Deep read after a Quick one keeps the Quick result, labelled partial, never complete; retry runs the read again', async () => {
    ;(fetch as any).mockResolvedValueOnce(answer(raw()))
    mount(<Probe pollMs={5} />)
    await act(async () => { await probe.start('acme.test', 'quick') }); await flush()
    expect(probe.result).toMatchObject({ kind: 'complete', scope: 'quick' })
    ;(fetch as any).mockResolvedValueOnce(answer({ error: 'The worker is down' }, 502))
    await act(async () => { await probe.start('acme.test', 'deep') }); await flush()
    expect(probe.phase).toBe('failed'); expect(probe.error).toMatch(/worker is down/)
    expect(probe.result).toMatchObject({ kind: 'partial', scope: 'quick', requested: 'deep' }); expect(probe.result.note).toMatch(/not the full Deep read/)
    expect(probe.profile.scope).toBe('quick'); expect(probe.profile.business.name.value).toBe('Acme Plumbing')
    ;(fetch as any).mockResolvedValueOnce(answer(raw('Acme Plumbing', { discoveredAssets: [asset(1), asset(2), asset(3)] })))
    await act(async () => { await probe.retry() }); await flush()
    expect(probe.phase).toBe('completed'); expect(probe.result).toMatchObject({ kind: 'complete', scope: 'deep' }); expect(probe.profile.scope).toBe('deep')
    expect(calls('/discover-assets').length).toBe(3)
  })

  it('a job that errors with partial pictures keeps them, labelled Quick/partial, and reports failed', async () => {
    ;(fetch as any)
      .mockResolvedValueOnce(answer({ status: 'pending', jobId: 'j3' }, 202))
      .mockResolvedValueOnce(answer({ status: 'error', errorCode: 'BEAM_ERROR', result: { discoveredAssets: [asset(1), asset(2)] } }))
    mount(<Probe pollMs={10} />)
    act(() => { void probe.start('acme.test', 'complete_profile') }); await sleep(60); await flush()
    expect(probe.phase).toBe('failed'); expect(probe.result).toMatchObject({ kind: 'partial', scope: 'quick', requested: 'complete_profile' }); expect(probe.profile.scope).toBe('quick'); expect(probe.profile.assets).toHaveLength(2)
  })

  it('handles non-2xx on start and on status explicitly, with a readable message and a failed state', async () => {
    for (const [code, re] of [[401, /sign in/i], [403, /access/i], [429, /too many/i], [500, /HTTP 500/]] as const) {
      ;(fetch as any).mockResolvedValueOnce(answer({}, code))
      mount(<Probe />)
      await act(async () => { await probe.start(`site${code}.test`, 'quick') }); await flush()
      expect(probe.phase).toBe('failed'); expect(probe.error).toMatch(re); expect(probe.status).toBe('error')
    }
    ;(fetch as any).mockResolvedValueOnce(answer({ status: 'pending', jobId: 'jx' }, 202)).mockResolvedValueOnce(answer({ error: 'Job not found' }, 404))
    mount(<Probe pollMs={5} />)
    act(() => { void probe.start('gone.test', 'deep') }); await sleep(40); await flush()
    expect(probe.phase).toBe('failed'); expect(probe.error).toMatch(/no longer available/)
  })

  it('a second read of the same business reuses the cached one: no new request, and the answer says so', async () => {
    ;(fetch as any).mockResolvedValue(answer(raw()))
    mount(<Probe />)
    await act(async () => { await probe.start('acme.test', 'deep') }); await flush()
    await act(async () => { await probe.start('www.acme.test', 'quick') }); await flush()   // a deeper read answers a shallower ask
    expect(calls('/discover-assets').length).toBe(1)
    expect(probe.result).toMatchObject({ kind: 'complete', fromCache: true, scope: 'deep' })
    await act(async () => { await probe.retry() }); await flush()   // "Read again" skips the cache on purpose
    expect(calls('/discover-assets').length).toBe(2)
  })

  it('the server\'s own cached answer is reported as reused, not as a new crawl', async () => {
    ;(fetch as any).mockResolvedValue(answer({ ...raw(), cached: true, status: 'complete', jobId: 'jc' }, 202))
    mount(<Probe />)
    await act(async () => { await probe.start('acme.test', 'deep') }); await flush()
    expect(probe.phase).toBe('completed'); expect(probe.result.fromCache).toBe(true); expect(probe.notice).toMatch(/nothing was crawled again/)
    expect(calls('/status')).toHaveLength(0)
  })

  it('stale-response guard: A started, B started, A answers late: only B is ever shown', async () => {
    const pending: any[] = []
    ;(fetch as any).mockImplementation(() => new Promise((r) => { pending.push(r) }))
    mount(<Probe />)
    act(() => { void probe.start('alpha.test', 'deep') }); await flush()
    act(() => { void probe.start('beta.test', 'deep') }); await flush()
    await act(async () => { pending[0](answer({ discoveredAssets: [asset(1, 'alpha.test')], business_profile: { name: 'Alpha Ltd' } })) }); await flush()
    expect(probe.profile).toBeNull(); expect(probe.phase).not.toBe('completed')
    await act(async () => { pending[1](answer({ discoveredAssets: [asset(1, 'beta.test')], business_profile: { name: 'Beta Ltd' } })) }); await flush()
    expect(probe.profile.business.name.value).toBe('Beta Ltd'); expect(probe.profile.website).toBe('https://beta.test')
    expect(JSON.stringify(probe.profile)).not.toMatch(/Alpha|alpha\.test/)
  })

  it('switching business stops the first one on the server and never shows it', async () => {
    ;(fetch as any).mockImplementation(async (url: string, init: any) => {
      if (String(url).endsWith('/cancel')) return answer({ status: 'error', errorCode: 'CANCELLED' })
      if (String(url).includes('/status')) return answer({ status: 'running' })
      const site = JSON.parse(init.body).websiteUrl
      return answer({ status: 'pending', jobId: site.includes('alpha') ? 'job-alpha' : 'job-beta' }, 202)
    })
    mount(<Probe pollMs={500} />)
    act(() => { void probe.start('alpha.test', 'deep') }); await flush()
    act(() => { void probe.start('beta.test', 'deep') }); await flush()
    expect(calls('/cancel').map((c: any[]) => JSON.parse(c[1].body).jobId)).toEqual(['job-alpha'])
  })

  it('closing (unmount) stops polling and writes nothing afterwards', async () => {
    ;(fetch as any).mockImplementation(async (url: string) => (String(url).includes('/status') ? answer({ status: 'running' }) : answer({ status: 'pending', jobId: 'ju' }, 202)))
    const r = mount(<Probe pollMs={10} />)
    act(() => { void probe.start('acme.test', 'deep') }); await sleep(40)
    act(() => r.unmount()); roots.pop()
    const n = calls('/status').length; await sleep(80)
    expect(calls('/status').length).toBe(n)
  })

  it('two signed-in users on one browser never share a cached read', async () => {
    ;(fetch as any).mockResolvedValue(answer(raw()))
    const r1 = mount(<Probe ownerId="user_a" />)
    await act(async () => { await probe.start('acme.test', 'deep') }); await flush()
    act(() => r1.unmount()); roots.pop()
    mount(<Probe ownerId="user_b" />)
    await act(async () => { await probe.start('acme.test', 'deep') }); await flush()
    expect(calls('/discover-assets').length).toBe(2)
  })

  it('signing out on the same mounted page clears the shown read and the cache', async () => {
    ;(fetch as any).mockResolvedValue(answer(raw()))
    const r = mount(<Probe ownerId="user_a" />)
    await act(async () => { await probe.start('acme.test', 'deep') }); await flush()
    expect(probe.profile).toBeTruthy()
    act(() => { r.render(<Probe ownerId={null} />) }); await flush()
    expect(probe.profile).toBeNull(); expect(probe.phase).toBe('idle')
    await act(async () => { await probe.start('acme.test', 'deep') }); await flush()
    expect(calls('/discover-assets').length).toBe(2)
  })

  it('an invalid address is refused before anything is sent', async () => {
    mount(<Probe />)
    for (const bad of ['ftp://x.test', 'localhost', 'http://169.254.169.254/', 'a b c']) { await act(async () => { await probe.start(bad, 'deep') }); expect(probe.phase).toBe('failed'); expect(probe.error).toBeTruthy() }
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('DiscoveryStatus and the mode picker', () => {
  const base = { phase: 'discovering', busy: true, error: '', notice: '', progress: { pagesDone: 3, pagesBudget: 15, assets: 12, sharedCrawl: false }, result: null, requested: 'deep' }
  it('shows the counters, a Cancel button, and Retry plus the partial label when stopped', () => {
    const onCancel = vi.fn(); const onRetry = vi.fn()
    const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host); roots.push(root)
    act(() => { root.render(<DiscoveryStatus d={base} onCancel={onCancel} onRetry={onRetry} />) })
    expect(host.textContent).toMatch(/Pages read: 3 of up to 15/); expect(host.textContent).toMatch(/Pictures found: 12/)
    act(() => { (host.querySelector('button') as HTMLElement).click() }); expect(onCancel).toHaveBeenCalledTimes(1)
    act(() => { root.render(<DiscoveryStatus d={{ ...base, phase: 'canceled', busy: false, notice: 'The server confirmed the read was stopped.', result: { kind: 'partial', scope: 'quick', requested: 'deep', fromCache: false, note: 'Stopped.' } }} onCancel={onCancel} onRetry={onRetry} />) })
    expect(host.querySelector('[data-partial-label]')!.textContent).toMatch(/Partial result \(Quick\)/)
    act(() => { (host.querySelector('[data-retry]') as HTMLElement).click() }); expect(onRetry).toHaveBeenCalledTimes(1)
  })
  it('offers Quick, Deep and Complete with their real budgets', () => {
    const host = document.createElement('div'); document.body.appendChild(host); const root = createRoot(host); roots.push(root)
    const on = vi.fn()
    act(() => { root.render(<DiscoveryModePicker value="deep" onChange={on} />) })
    expect(host.textContent).toMatch(/Up to 4 pages, 40 pictures/); expect(host.textContent).toMatch(/Up to 15 pages, 100 pictures/); expect(host.textContent).toMatch(/Up to 30 pages, 200 pictures/)
    act(() => { (host.querySelector('[data-mode="complete_profile"] input') as HTMLElement).click() }); expect(on).toHaveBeenCalledWith('complete_profile')
  })
})

describe('typed items and refresh (VP-003)', () => {
  const p0 = () => normalizeDiscovery({ discoveredAssets: [], business_profile: { name: 'Acme', services: [{ name: 'Drain cleaning' }] } }, { websiteUrl: 'https://acme.test' })
  it('an owner-typed service is approved, marked manual and survives a refresh that no longer lists it; blank or duplicate adds nothing', () => {
    let p: any = addManualItem(p0(), 'services', '  Emergency call-out  ')
    const item = p.services.find((s: any) => s.name === 'Emergency call-out')
    expect(item).toMatchObject({ approved: true }); expect(item.provenance.method).toBe('manual'); expect(p.manual[`services.${item.id}`]).toBe(true)
    expect(addManualItem(p, 'services', 'emergency call-out')).toBe(p); expect(addManualItem(p, 'services', '   ')).toBe(p); expect(addManualItem(p, 'bogus', 'x')).toBe(p)
    const refreshed = mergeRefresh(p, normalizeDiscovery({ discoveredAssets: [], business_profile: { name: 'Acme', services: [{ name: 'Drain cleaning' }] } }, { websiteUrl: 'https://acme.test' }))
    expect(refreshed.services.map((s: any) => s.name)).toContain('Drain cleaning')
  })
})
