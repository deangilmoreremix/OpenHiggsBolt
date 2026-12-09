/* eslint-disable @typescript-eslint/no-explicit-any */
'use client'
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import { AUTOSAVE_MS, compareRevisions, nextAutosaveState, retryDelay, statusText as baseStatusText, saveRecovery, loadRecovery, clearRecovery, clearAllRecovery } from '@/src/lib/landingPages/enhance/drafts.js'

export type AutosaveOptions = {
  userId: string
  pageId: string
  getData: () => any
  getTitle: () => string
  baseUpdatedAt?: string
  serverUpdatedAt?: string
  serverPuck?: any
  /** Optional remote private draft save. Absent means the copy stays on this device only. */
  saveDraft?: (payload: { puck: any; title: string; baseUpdatedAt: string }) => Promise<any>
  /** Test seam; defaults to window.localStorage. */
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
}

const defaultStorage = () => { try { return typeof window !== 'undefined' ? window.localStorage : null } catch { return null } }

export function useAutosave(opts: AutosaveOptions) {
  const o = useRef(opts); o.current = opts
  const [state, dispatch] = useReducer(nextAutosaveState as (s: any, e: any) => any, { status: 'idle' })
  const stateRef = useRef<any>(state); stateRef.current = state
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inflight = useRef(false)
  const storage = () => o.current.storage === undefined ? defaultStorage() : o.current.storage

  const send = useCallback((e: any) => { stateRef.current = nextAutosaveState(stateRef.current, e); dispatch(e) }, [])
  const clearTimer = () => { if (timer.current) { clearTimeout(timer.current); timer.current = null } }

  const [tick, bump] = useReducer((n: number) => n + 1, 0)
  const recoveryRef = useRef<any>(undefined)
  const recovery = useMemo(() => {
    const s = storage()
    const r = s ? loadRecovery(s, { userId: opts.userId, pageId: opts.pageId, serverUpdatedAt: opts.serverUpdatedAt, serverPuck: opts.serverPuck }) : null
    recoveryRef.current = r
    return r
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.userId, opts.pageId, opts.serverUpdatedAt, opts.serverPuck, tick])

  const flushNow = useCallback(async () => {
    clearTimer()
    if (inflight.current) return
    const c = o.current
    const puck = c.getData(); const title = c.getTitle()
    const s = storage()
    if (s) saveRecovery(s, { userId: c.userId, pageId: c.pageId, puck, title, baseUpdatedAt: c.baseUpdatedAt })
    if (compareRevisions({ baseUpdatedAt: c.baseUpdatedAt, serverUpdatedAt: c.serverUpdatedAt }) === 'conflict') { send({ type: 'conflict' }); return }
    if (!c.saveDraft) { send({ type: 'saved', at: Date.now() }); return }
    inflight.current = true
    send({ type: 'start' })
    try {
      await c.saveDraft({ puck, title, baseUpdatedAt: c.baseUpdatedAt || '' })
      send({ type: 'saved', at: Date.now() })
    } catch (e: any) {
      send({ type: 'failed', error: e?.message || 'failed' })
      clearTimer()
      timer.current = setTimeout(() => { void flushNow() }, retryDelay(stateRef.current.attempts || 1))
    } finally { inflight.current = false }
  }, [send])

  const markEdited = useCallback(() => {
    send({ type: 'edit', at: Date.now() })
    clearTimer()
    timer.current = setTimeout(() => { void flushNow() }, AUTOSAVE_MS)
  }, [send, flushNow])

  const discard = useCallback(() => {
    clearTimer()
    const s = storage(); if (s) clearRecovery(s, o.current.userId, o.current.pageId)
    send({ type: 'discard' }); bump()
  }, [send])

  /** Returns the recovered draft so the caller can load it into the editor, then removes the local copy. */
  const restore = useCallback(() => {
    const r = recoveryRef.current
    const s = storage(); if (s) clearRecovery(s, o.current.userId, o.current.pageId)
    bump()
    return r || null
  }, [])

  /** Call after a real Save/Publish succeeded: the live page now holds the content, so the recovery copy is stale. */
  const markSaved = useCallback(() => {
    clearTimer()
    const s = storage(); if (s) clearRecovery(s, o.current.userId, o.current.pageId)
    send({ type: 'saved', at: Date.now() }); bump()
  }, [send])

  useEffect(() => () => clearTimer(), [])

  // Signing out (a user id that becomes empty) must not leave that person's private drafts in a shared browser.
  const prevUserId = useRef(opts.userId)
  useEffect(() => {
    const prev = prevUserId.current; prevUserId.current = opts.userId
    if (!prev || opts.userId) return
    clearTimer()
    const s = storage(); if (s) clearAllRecovery(s, prev)
    bump()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.userId])

  const localOnly = !opts.saveDraft
  const text = state.status === 'saved' && localOnly ? 'Saved on this device only' : state.status === 'pending' && localOnly ? 'Unsaved changes (kept on this device)' : baseStatusText(state)
  return { state, statusText: text as string, recovery, restore, discard, markEdited, flushNow, markSaved }
}
