'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  normalizeWebsite, profileCacheKey, scopeSatisfies, isFresh, normalizeDiscovery, makeRequestToken, isStaleRequest,
} from '@/src/lib/landingPages/enhance/businessProfile.js'
import { discoveryBody, modeLimits, modeOf, isCancelledJob, progressOf, ACTIVE_PHASES } from '@/src/lib/landingPages/enhance/discoveryModes.js'
import { saveRecovery, loadRecovery, clearRecovery, settleRecovery, type RecoveryRecord } from './discoveryRecovery'

/** Legacy summary kept for older callers: idle | discovering | reviewing | error. `phase` is the full state. */
export type DiscoveryStatus = 'idle' | 'discovering' | 'reviewing' | 'error'
export type DiscoveryScope = 'quick' | 'deep' | 'complete_profile'
export type DiscoveryPhase = 'idle' | 'validating' | 'checking_cache' | 'starting' | 'discovering' | 'partial' | 'completed' | 'failed' | 'canceling' | 'canceled'
export type DiscoveryProgress = { pagesDone: number | null; pagesBudget: number; assets: number | null; sharedCrawl: boolean }
export type DiscoveryOptions = { pollMs?: number; maxPolls?: number; /** The signed-in user. Recovery after a reload is kept per user and only when this is set. */ ownerId?: string | null }
/** What a finished read is: a complete answer, or only part of one (a stopped or failed read keeps what it found, labelled). */
export type DiscoveryResult = { kind: 'complete' | 'partial'; scope: DiscoveryScope; requested: DiscoveryScope; fromCache: boolean; jobId: string; note: string } | null

const ORDER: DiscoveryScope[] = ['quick', 'deep', 'complete_profile']

// One cache per browser session (module scope), keyed by signed-in user AND business: the same business is never fetched twice while its
// profile is fresh, and a second account on the same browser never sees the first one's profile. Only COMPLETE reads are cached.
const cache = new Map<string, any>()
/** Test helper: forget every cached profile. */
export const clearDiscoveryCache = () => cache.clear()

const friendly = (status: number, body: any) => {
  if (status === 401) return 'Please sign in to read your website.'
  if (status === 403) return 'Your account does not have access to this yet. Contact your administrator.'
  if (status === 404) return 'That read is no longer available. Start it again.'
  if (status === 429) return 'Too many reads in a short time. Wait a minute and try again.'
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
 * What the shared discovery route needs to use the Beam worker. Without a depth the route runs its "quick" path, which does not
 * use Beam and cannot launch a browser on the hosting platform, and only `complete_profile` returns business facts. So every mode
 * asks for `complete_profile` and differs in its budget (see discoveryModes.js, which clamps it to what the route and the worker allow):
 * Quick 4 pages / 40 pictures, Deep 15 / 100, Complete 30 / 200. The scope label kept on the saved profile is the one the person chose.
 */
export function discoveryRequestBody(websiteUrl: string, scope: DiscoveryScope) {
  return discoveryBody(websiteUrl, scope)
}

const modeLabel = (s: string) => modeOf(s).label

export function useBusinessDiscovery({ pollMs = 2000, maxPolls = 150, ownerId = null }: DiscoveryOptions = {}) {
  const [phase, setPhase] = useState<DiscoveryPhase>('idle')
  const [profile, setProfile] = useState<any>(null)
  const [error, setError] = useState('')
  /** True while the server starts a lost read again, so the page can say so instead of looking stuck. */
  const [restartingRaw, setRestartingRaw] = useState(false)
  const [notice, setNotice] = useState('')
  const [result, setResult] = useState<DiscoveryResult>(null)
  const [progress, setProgress] = useState<DiscoveryProgress>({ pagesDone: null, pagesBudget: 0, assets: null, sharedCrawl: false })
  const [requested, setRequested] = useState<DiscoveryScope>('quick')
  const [jobId, setJobId] = useState('')
  const [recovered, setRecovered] = useState<RecoveryRecord | null>(null)
  const seq = useRef(0)
  const current = useRef(makeRequestToken('', 0))
  const abort = useRef<AbortController | null>(null)
  const activeJob = useRef('')   // server job id of the read in flight, once the POST answered; '' when none
  const running = useRef<{ key: string; promise: Promise<void> } | null>(null)   // the read in flight, so the same business is never read twice at once
  const last = useRef<{ website: string; scope: DiscoveryScope } | null>(null)
  const gotPartial = useRef(false)   // this read already labelled what it kept as partial
  const latest = useRef<any>(null)   // the newest profile shown, for a read that fails after showing partial results
  const owner = useRef<string>('')
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const ownerKey = (o: string, key: string) => `${o}|${key}`
  const setShown = (p: any) => { latest.current = p; setProfile(p) }

  // Sign-out (or another account) wipes this user's recovery record and cached reads; another user's data is never read back.
  useEffect(() => {
    const prev = owner.current; const next = ownerId || ''
    if (prev && prev !== next) {
      void clearRecovery(prev)
      for (const k of [...cache.keys()]) if (k.startsWith(`${prev}|`)) cache.delete(k)
      abort.current?.abort(); abort.current = null; activeJob.current = ''; running.current = null
      seq.current += 1; current.current = makeRequestToken('', seq.current)
      latest.current = null; setProfile(null); setPhase('idle'); setError(''); setNotice(''); setResult(null); setRecovered(null); setJobId('')
    }
    owner.current = next
    if (next && next !== prev) { let live = true; void loadRecovery(next).then((r) => { if (live && r && owner.current === next && (r.jobId || r.draft)) setRecovered(r) }); return () => { live = false } }
    return undefined
  }, [ownerId])

  /** Ask the server to stop a job and read its real answer. Resolves with the job answer, or null when it could not be reached. */
  const askServerToCancel = useCallback(async (id: string): Promise<any | null> => {
    try {
      const res = await fetch('/api/personalization/discover-assets/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId: id }), credentials: 'same-origin', keepalive: true })
      if (!res || !res.ok) return null
      return await readJson(res)
    } catch { return null }
  }, [])

  const stopLocal = () => {
    abort.current?.abort(); abort.current = null
    seq.current += 1; current.current = makeRequestToken('', seq.current)
    running.current = null
  }

  /** Stop the read: the browser request and polling at once, the server job through the cancel route. Returns nothing (its answer is shown as the stopped state). */
  const cancel = useCallback((): void => {
    const id = activeJob.current; activeJob.current = ''
    const wasActive = running.current !== null
    stopLocal()
    const mySeq = seq.current
    const want = last.current?.scope || 'quick'
    if (!id) { if (wasActive) { setPhase('canceled'); setNotice('Stopped.'); setError('') } return }
    setPhase('canceling'); setError(''); setNotice('Stopping the read…')
    void askServerToCancel(id).then((job) => {
    if (seq.current !== mySeq) return   // a new read started meanwhile: it owns the screen now
    void settleRecovery(owner.current)
    if (!job) { setPhase('canceled'); setNotice('We stopped waiting, but could not confirm that the server stopped the job.'); setResult(latest.current ? { kind: 'partial', scope: 'quick', requested: want, fromCache: false, jobId: id, note: 'Stopped before it finished.' } : null); return }
    const p = progressOf(job)
    setProgress((g) => ({ ...g, pagesDone: p.pagesDone ?? g.pagesDone, assets: p.assets ?? g.assets }))
    if (job.status === 'complete') {   // the read finished just before the stop reached the server: show what it really produced
      const site = last.current?.website || ''
      const done = normalizeDiscovery(job, { websiteUrl: site, scope: want, previousRevision: 0, jobId: id })
      setShown(done); setResult({ kind: 'complete', scope: want, requested: want, fromCache: false, jobId: id, note: 'The read had already finished.' })
      setPhase('completed'); setNotice('It had already finished, so nothing was lost.'); return
    }
    const found = Array.isArray(job?.result?.discoveredAssets) ? job.result.discoveredAssets : []
    const site = last.current?.website || ''
    if (found.length && site) setShown(normalizeDiscovery(job, { websiteUrl: site, scope: 'quick', previousRevision: 0, jobId: id }))
    const have = latest.current
    setResult(have ? { kind: 'partial', scope: 'quick', requested: want, fromCache: false, jobId: id, note: `Stopped. ${p.pagesDone ?? 'Some'} page${p.pagesDone === 1 ? '' : 's'} read, ${p.assets ?? have.assets?.length ?? 0} picture${(p.assets ?? have.assets?.length) === 1 ? '' : 's'} found. This is not the full ${modeLabel(want)} read.` } : null)
    setPhase('canceled'); setNotice('The server confirmed the read was stopped.')
    })
  }, [askServerToCancel])

  const execute = useCallback((website: string, scope: DiscoveryScope, force: boolean, resumeJob = ''): Promise<void> => {
    const site = normalizeWebsite(website)
    setPhase('validating'); setError(''); setNotice('')
    if (!site.ok) { setError(site.error); setPhase('failed'); return Promise.resolve() }
    const key = ownerKey(owner.current, profileCacheKey({ website: site.url, scope } as any))
    // The same business, mode and moment: never start a second read (the Start button is also disabled while one runs).
    if (!force && !resumeJob && running.current?.key === key) return running.current.promise

    // A read that is still running for another business (or being restarted) is superseded: stop it here and on the server.
    const superseded = activeJob.current; activeJob.current = ''
    if (superseded && superseded !== resumeJob) void askServerToCancel(superseded)
    abort.current?.abort()
    if ((force && !resumeJob) || (latest.current && latest.current.website !== site.url)) { latest.current = null; setProfile(null) }   // never show, or fall back to, another business's profile
    seq.current += 1
    const token = makeRequestToken(key, seq.current)
    current.current = token
    last.current = { website: site.url, scope }
    const stale = () => isStaleRequest(token, current.current)
    setRequested(scope); gotPartial.current = false
    const budget = modeLimits(scope).maxPages
    setProgress({ pagesDone: null, pagesBudget: budget, assets: null, sharedCrawl: false }); setRestartingRaw(false)
    setResult(null); setJobId(resumeJob)

    const entry: { key: string; promise: Promise<void> } = { key, promise: Promise.resolve() }
    running.current = entry
    const release = () => { if (running.current === entry) running.current = null }
    entry.promise = (async () => {
      setPhase('checking_cache')
      const cached = resumeJob ? undefined : cache.get(key)
      const lowerKey = (s: DiscoveryScope) => ownerKey(owner.current, profileCacheKey({ website: site.url, scope: s } as any))
      const lower = ORDER.filter((s) => ORDER.indexOf(s) < ORDER.indexOf(scope)).reverse().map((s) => cache.get(lowerKey(s))).find((c) => c && isFresh(c))
      if (!force && !resumeJob) {
        // a deeper cached read answers a shallower request too (scopeSatisfies)
        const deeper = ORDER.filter((s) => ORDER.indexOf(s) >= ORDER.indexOf(scope)).map((s) => cache.get(lowerKey(s))).find((c) => c && isFresh(c) && scopeSatisfies(c.scope, scope))
        const hit = cached && isFresh(cached) && scopeSatisfies(cached.scope, scope) ? cached : deeper
        if (hit) {
          release()
          setShown({ ...hit }); setResult({ kind: 'complete', scope: hit.scope, requested: scope, fromCache: true, jobId: hit.jobId || '', note: 'Reused your earlier read of this website. Nothing was crawled again.' })
          setNotice('Reused your earlier read of this website. Use "Read again" to refresh it.'); setPhase('completed'); return
        }
      }
      const ctl = new AbortController(); abort.current = ctl
      activeJob.current = resumeJob
      const previousRevision = cached?.revision || 0
      const build = (raw: any, extra: any = {}) => normalizeDiscovery(raw, { websiteUrl: site.url, scope, previousRevision, ...extra })
      // A read that did not finish never claims to be complete: what it found is kept and labelled with the scope it can honestly claim.
      const keepPartial = (raw: any, id: string, why: string) => {
        const found = Array.isArray(raw?.result?.discoveredAssets) ? raw.result.discoveredAssets : Array.isArray(raw?.partialAssets) ? raw.partialAssets : []
        const label = (what: string) => `${why} ${what} It is not the full ${modeLabel(scope)} read.`
        if (found.length) {
          setShown(normalizeDiscovery({ ...raw, discoveredAssets: found }, { websiteUrl: site.url, scope: 'quick', jobId: id }))
          gotPartial.current = true; setResult({ kind: 'partial', scope: 'quick', requested: scope, fromCache: false, jobId: id, note: label('Showing what was found so far (Quick, partial).') }); return true
        }
        if (lower) { gotPartial.current = true; setShown({ ...lower }); setResult({ kind: 'partial', scope: lower.scope, requested: scope, fromCache: false, jobId: id, note: label(`Showing your ${modeLabel(lower.scope)} read.`) }); return true }
        if (latest.current) { gotPartial.current = true; setResult({ kind: 'partial', scope: 'quick', requested: scope, fromCache: false, jobId: id, note: label('Showing what was found so far (Quick, partial).') }); return true }
        return false
      }
      try {
        let id = resumeJob
        if (!resumeJob) {
          setPhase('starting')
          const res = await fetch('/api/personalization/discover-assets', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(discoveryRequestBody(site.url, scope)), credentials: 'same-origin', signal: ctl.signal,
          })
          if (stale()) return
          if (!res.ok) { const body = await readJson(res); if (stale()) return; throw new Error(friendly(res.status, body)) }
          const data = await readJson(res)
          if (stale()) return
          id = typeof data?.jobId === 'string' ? data.jobId : ''
          const st = typeof data?.status === 'string' ? data.status : res.status === 202 ? 'processing' : 'complete'
          const first = build(data, { jobId: id })
          const pending = !!id && (st === 'processing' || st === 'pending' || !!data?.browserQueued)
          setJobId(id)
          if (!pending) {
            activeJob.current = ''; release()
            const fromCache = data?.cached === true
            cache.set(key, first); setShown(first)
            setResult({ kind: 'complete', scope, requested: scope, fromCache, jobId: id, note: fromCache ? 'The server had a recent copy of this read, so nothing was crawled again.' : '' })
            if (fromCache) setNotice('The server had a recent copy of this read, so nothing was crawled again.')
            setPhase('completed'); void settleRecovery(owner.current); return
          }
          activeJob.current = id
          void saveRecovery(owner.current, { website: site.url, mode: scope, jobId: id, startedAt: new Date().toISOString() })
          if (first.assets.length) { setShown(first); setPhase('partial') } else setPhase('discovering')
        } else setPhase('discovering')

        for (let i = 0; i < maxPolls; i += 1) {
          await wait(pollMs, ctl.signal)
          if (stale()) return
          const sres = await fetch(`/api/personalization/discover-assets/status?jobId=${encodeURIComponent(id)}`, { credentials: 'same-origin', signal: ctl.signal })
          if (stale()) return
          if (!sres.ok) { const body = await readJson(sres); if (stale()) return; throw new Error(friendly(sres.status, body)) }
          const sdata = await readJson(sres)
          if (stale()) return
          const js = typeof sdata?.status === 'string' ? sdata.status : 'unknown'
          const pr = progressOf(sdata)
          setRestartingRaw(js !== 'complete' && js !== 'error' && sdata?.restarting === true)
          setProgress((g) => ({ ...g, pagesDone: pr.pagesDone ?? g.pagesDone, assets: pr.assets ?? g.assets, sharedCrawl: pr.sharedCrawl || g.sharedCrawl }))
          if (js === 'complete') {
            activeJob.current = ''; release()
            const fin = build(sdata, { jobId: id }); cache.set(key, fin)
            setShown(fin); setResult({ kind: 'complete', scope, requested: scope, fromCache: false, jobId: id, note: '' })
            setPhase('completed'); void settleRecovery(owner.current); return
          }
          if (js === 'error') {
            activeJob.current = ''; release()
            void settleRecovery(owner.current)
            if (isCancelledJob(sdata)) {   // stopped from somewhere else (another tab): show what it found, as stopped
              keepPartial(sdata, id, 'This read was stopped.'); setNotice('This read was stopped from another window.'); setPhase('canceled'); return
            }
            const kept = keepPartial(sdata, id, 'The read could not finish.')
            setError(kept ? 'The read could not finish. What was found so far is kept, but it is not complete.' : failureMessage(sdata))
            setPhase('failed'); return
          }
          if (Array.isArray(sdata?.partialAssets) && sdata.partialAssets.length) { setShown(build({ ...sdata, discoveredAssets: sdata.partialAssets }, { jobId: id })); setPhase('partial') }
        }
        // Too slow: stop it on the server too, so it does not keep running unseen, and keep what was found.
        const slow = activeJob.current; activeJob.current = ''; release()
        if (slow) void askServerToCancel(slow)
        void settleRecovery(owner.current)
        keepPartial({}, id, 'Reading the website took too long, so it was stopped.')
        throw new Error('Reading the website is taking too long. Try again in a moment.')
      } catch (err) {
        if (stale() || (err as any)?.name === 'AbortError') return
        activeJob.current = ''; release()
        setError(err instanceof Error ? err.message : 'We could not read that website.')
        if (!gotPartial.current && lower) { setShown({ ...lower }); setResult({ kind: 'partial', scope: lower.scope, requested: scope, fromCache: false, jobId: '', note: `The ${modeLabel(scope)} read failed. Showing your ${modeLabel(lower.scope)} read. It is not the full ${modeLabel(scope)} read.` }) }
        else if (!gotPartial.current && latest.current) setResult({ kind: 'partial', scope: 'quick', requested: scope, fromCache: false, jobId: '', note: `The ${modeLabel(scope)} read failed. This is only what was found before it stopped.` })
        setPhase('failed')
      }
    })()
    return entry.promise
  }, [pollMs, maxPolls, askServerToCancel])

  const start = useCallback((website: string, scope: DiscoveryScope = 'quick') => execute(website, scope, false), [execute])
  /** Read again, skipping the cache. Works from the last read of this session or, after a reload, from a saved profile's own address. */
  const refresh = useCallback((saved?: { website?: string; scope?: string } | null) => {
    const site = saved?.website || last.current?.website
    if (!site) return Promise.resolve()
    const scope = (ORDER.includes((saved?.scope || '') as DiscoveryScope) ? saved?.scope : last.current?.scope) as DiscoveryScope | undefined
    return execute(site, scope || 'quick', true)
  }, [execute])
  /** Try the last read again (after a failure or a stop), skipping the cache. */
  const retry = useCallback(() => (last.current ? execute(last.current.website, last.current.scope, true) : Promise.resolve()), [execute])

  /** Keep the owner's unsaved edits of the reviewed profile so a reload does not lose them (IndexedDB, this user only). Debounced. */
  const remember = useCallback((p: any) => {
    if (!owner.current || !p) return
    if (draftTimer.current) clearTimeout(draftTimer.current)
    const who = owner.current
    draftTimer.current = setTimeout(() => { void saveRecovery(who, { website: p.website || last.current?.website || '', mode: p.scope || last.current?.scope || 'quick', draft: p }) }, 400)
  }, [])
  /** Forget the recovery record (the profile was saved to a page, or the owner chose to start over). */
  const forget = useCallback(() => { if (draftTimer.current) clearTimeout(draftTimer.current); setRecovered(null); void clearRecovery(owner.current) }, [])
  /** Continue a read that was running when the page closed: the server job decides what it is now. */
  const resume = useCallback(() => {
    const r = recovered; setRecovered(null)
    if (!r) return Promise.resolve()
    const scope = (ORDER.includes(r.mode as DiscoveryScope) ? r.mode : 'quick') as DiscoveryScope
    if (r.draft) { setShown(r.draft); last.current = { website: r.website, scope } }
    if (r.jobId) return execute(r.website, scope, true, r.jobId)
    if (r.draft) { setResult({ kind: 'complete', scope: r.draft.scope || scope, requested: scope, fromCache: false, jobId: r.draft.jobId || '', note: 'Restored your unsaved edits.' }); setPhase('completed'); setNotice('Restored your unsaved edits.') }
    return Promise.resolve()
  }, [recovered, execute])

  useEffect(() => () => { abort.current?.abort(); abort.current = null; seq.current += 1; current.current = makeRequestToken('', seq.current); running.current = null; if (draftTimer.current) clearTimeout(draftTimer.current) }, [])

  const busy = (ACTIVE_PHASES as readonly string[]).includes(phase)
  const status: DiscoveryStatus = busy ? 'discovering'
    : phase === 'completed' ? 'reviewing'
      : (phase === 'failed' || phase === 'canceled') ? (profile ? 'reviewing' : phase === 'failed' ? 'error' : 'idle')
        : 'idle'
  const partial = phase === 'partial' || ((phase === 'discovering' || phase === 'starting') && !!profile)

  const restarting = busy && restartingRaw

  return { status, phase, busy, restarting, profile, error, notice, partial, result, progress, requested, jobId, recovered, start, cancel, retry, refresh, remember, forget, resume, dismissRecovery: forget }
}
