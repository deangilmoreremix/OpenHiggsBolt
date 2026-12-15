'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  normalizeWebsite, profileCacheKey, scopeSatisfies, isFresh, normalizeDiscovery, makeRequestToken, isStaleRequest,
} from '@/src/lib/landingPages/enhance/businessProfile.js'

export type DiscoveryStatus = 'idle' | 'discovering' | 'reviewing' | 'error'
export type DiscoveryScope = 'quick' | 'deep' | 'complete_profile'
export type DiscoveryOptions = { pollMs?: number; maxPolls?: number }

// One cache per browser session (module scope): the same business is never fetched twice while its profile is fresh.
const cache = new Map<string, any>()
/** Test helper: forget every cached profile. */
export const clearDiscoveryCache = () => cache.clear()

const friendly = (status: number, body: any) => {
  if (status === 401) return 'Please sign in to read your website.'
  if (status === 403) return 'Your account does not have access to this yet. Contact your administrator.'
  if (status === 404) return 'That read was lost. Please start it again.'
  return typeof body?.error === 'string' && body.error ? body.error : `We could not read that website (HTTP ${status}).`
}
/**
 * The message for a failed read. Only a message the server wrote for a known failure (its code starts with DISCOVERY_: a site that
 * blocks automated readers, a read that timed out, a lost read) is shown; anything else is the generic line, so worker text never reaches the page.
 */
export const failureMessage = (body: any): string =>
  typeof body?.errorMessage === 'string' && body.errorMessage && typeof body?.errorCode === 'string' && body.errorCode.startsWith('DISCOVERY_')
    ? body.errorMessage
    : 'We could not read that website. Check the address and try again.'
const readJson = async (res: Response) => { try { return await res.json() } catch { return {} } }
const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal.aborted) { reject(new DOMException('Aborted', 'AbortError')); return }
  const t = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve() }, ms)
  const onAbort = () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')) }
  signal.addEventListener('abort', onAbort, { once: true })
})

/**
 * Read a business website into a reviewable profile. Only the website address is ever sent.
 * Late answers for an older request (or after cancel) are dropped.
 */
/**
 * What the shared discovery route needs to use the Beam worker. Without a depth the route runs its "quick" path,
 * which does not use Beam and cannot launch a browser on the hosting platform. The worker only returns a business
 * profile (name, contact, hours, brand, catalog ...) for `complete_profile`; `deep` returns pictures only. So every
 * scope asks for `complete_profile`, and the page budget is bounded with maxPages (the worker crawls up to 5x that,
 * capped at 100): quick = 4 -> up to 20 pages, deep = 5 -> up to 25 (the same budget a plain deep read had), complete = the worker's default (8 -> up to 40).
 * The scope label kept on the saved profile is still the one the person chose.
 */
export function discoveryRequestBody(websiteUrl: string, scope: DiscoveryScope) {
  if (scope === 'complete_profile') return { websiteUrl, depth: 'complete_profile' }
  return { websiteUrl, depth: 'complete_profile', maxPages: scope === 'deep' ? 5 : 4 }
}

export function useBusinessDiscovery({ pollMs = 2000, maxPolls = 60 }: DiscoveryOptions = {}) {
  const [status, setStatus] = useState<DiscoveryStatus>('idle')
  const [profile, setProfile] = useState<any>(null)
  const [error, setError] = useState('')
  const [partial, setPartial] = useState(false)
  /** True while the server is starting the read again after it lost it, so the page can say so instead of looking stuck. */
  const [restarting, setRestarting] = useState(false)
  const seq = useRef(0)
  const current = useRef(makeRequestToken('', 0))
  const abort = useRef<AbortController | null>(null)
  const activeJob = useRef('')   // server job id of the read in flight, once the POST answered; '' when none
  const last = useRef<{ website: string; scope: DiscoveryScope } | null>(null)

  const cancel = useCallback(() => {
    // Tell the server too, so a worker crawl does not keep running after the person gave up. Fire and forget: the
    // route is owner-scoped (another user's job id answers 404), and a failure here changes nothing for the person.
    const jobId = activeJob.current; activeJob.current = ''
    if (jobId) {
      try { void Promise.resolve(fetch('/api/personalization/discover-assets/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId }), credentials: 'same-origin', keepalive: true })).catch(() => {}) } catch { /* ignore */ }
    }
    abort.current?.abort(); abort.current = null
    seq.current += 1; current.current = makeRequestToken('', seq.current)
    setStatus((s) => (s === 'discovering' ? 'idle' : s)); setPartial(false); setRestarting(false)
  }, [])

  const run = useCallback(async (website: string, scope: DiscoveryScope, force: boolean) => {
    const site = normalizeWebsite(website)
    if (!site.ok) { setError(site.error); setStatus('error'); return }
    const key = profileCacheKey({ website: site.url, scope } as any)
    abort.current?.abort()
    seq.current += 1
    const token = makeRequestToken(key, seq.current)
    current.current = token
    last.current = { website: site.url, scope }
    const cached = cache.get(key)
    if (!force && cached && isFresh(cached) && scopeSatisfies(cached.scope, scope)) {
      abort.current = null
      setProfile({ ...cached }); setError(''); setPartial(false); setStatus('reviewing'); return   // a new object each time, so a screen that watches the profile shows it again
    }
    const ctl = new AbortController(); abort.current = ctl
    activeJob.current = ''
    const stale = () => isStaleRequest(token, current.current)
    const previousRevision = cached?.revision || 0
    const build = (raw: any, extra: any = {}) => normalizeDiscovery(raw, { websiteUrl: site.url, scope, previousRevision, ...extra })
    setError(''); setStatus('discovering'); setPartial(false); setRestarting(false)
    if (force) setProfile(null)
    try {
      const res = await fetch('/api/personalization/discover-assets', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(discoveryRequestBody(site.url, scope)), credentials: 'same-origin', signal: ctl.signal,
      })
      if (stale()) return
      if (!res.ok) { const body = await readJson(res); if (stale()) return; throw new Error(friendly(res.status, body)) }
      const data = await readJson(res)
      if (stale()) return
      const jobId = typeof data?.jobId === 'string' ? data.jobId : ''
      const st = typeof data?.status === 'string' ? data.status : res.status === 202 ? 'processing' : 'complete'
      const first = build(data, { jobId })
      if (jobId && (st === 'processing' || st === 'pending' || data?.browserQueued)) activeJob.current = jobId
      if (!jobId || !(st === 'processing' || st === 'pending' || data?.browserQueued)) {
        activeJob.current = ''; cache.set(key, first); setProfile(first); setStatus('reviewing'); return
      }
      if (first.assets.length) { setProfile(first); setPartial(true); setStatus('reviewing') }
      for (let i = 0; i < maxPolls; i += 1) {
        await wait(pollMs, ctl.signal)
        if (stale()) return
        const sres = await fetch(`/api/personalization/discover-assets/status?jobId=${encodeURIComponent(jobId)}`, { credentials: 'same-origin', signal: ctl.signal })
        if (stale()) return
        if (!sres.ok) { const body = await readJson(sres); if (stale()) return; throw new Error(friendly(sres.status, body)) }
        const sdata = await readJson(sres)
        if (stale()) return
        const js = typeof sdata?.status === 'string' ? sdata.status : 'unknown'
        setRestarting(js !== 'complete' && js !== 'error' && sdata?.restarting === true)
        if (js === 'complete') {
          activeJob.current = ''; const done = build(sdata, { jobId }); cache.set(key, done)
          setProfile(done); setPartial(false); setStatus('reviewing'); return
        }
        if (js === 'error') {
          activeJob.current = ''
          const salvaged = Array.isArray(sdata?.result?.discoveredAssets) ? sdata.result.discoveredAssets : []
          if (salvaged.length) { setProfile(build(sdata, { jobId })); setPartial(false); setError('Some pictures could not be checked. The rest are ready to review.'); setStatus('reviewing'); return }
          throw new Error(failureMessage(sdata))
        }
      }
      throw new Error('Reading the website is taking too long. Try again in a moment.')
    } catch (err) {
      if (stale() || (err as any)?.name === 'AbortError') return
      setError(err instanceof Error ? err.message : 'We could not read that website.')
      setPartial(false); setRestarting(false); setStatus('error')
    }
  }, [pollMs, maxPolls])

  const start = useCallback((website: string, scope: DiscoveryScope = 'quick') => run(website, scope, false), [run])
  /** Read again, skipping the cache. Works from the last read of this session or, after a reload, from a saved profile's own address. */
  const refresh = useCallback((saved?: { website?: string; scope?: string } | null) => {
    const site = saved?.website || last.current?.website
    if (!site) return Promise.resolve()
    const scope = (['quick', 'deep', 'complete_profile'].includes(saved?.scope || '') ? saved?.scope : last.current?.scope) as DiscoveryScope | undefined
    return run(site, scope || 'quick', true)
  }, [run])
  useEffect(() => () => { abort.current?.abort() }, [])

  return { status, profile, error, partial, restarting, start, cancel, refresh }
}
