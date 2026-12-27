/* eslint-disable @typescript-eslint/no-explicit-any */
'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createLibraryStore } from '@/src/lib/landingPages/enhance/library.js'
import { createKitStore } from '@/src/lib/landingPages/enhance/brandKits.js'
import { createLibrarySync } from '@/src/lib/landingPages/enhance/librarySync.js'

/** 'checking' until the first pass ends; 'synced' = the account copy is in step; 'unavailable' = signed out or the server table is not set up; 'offline' = a request failed. */
export type LibrarySyncState = 'idle' | 'checking' | 'synced' | 'unavailable' | 'offline'

/**
 * The owner's saved sections, templates and brand kits kept in step with the account copy (VP-038/039/031). The browser store stays
 * the working copy: with no owner nothing happens, and any server problem just leaves "this browser only". `version` goes up whenever
 * a pass changed what is stored here, so a list that reads the store can read it again.
 */
export function useLibrarySync(ownerId: string | null | undefined) {
  const [state, setState] = useState<LibrarySyncState>('idle')
  const [version, setVersion] = useState(0)
  const sync = useMemo(() => {
    if (!ownerId || typeof window === 'undefined') return null
    return createLibrarySync({ ownerId, storage: window.localStorage, stores: { library: createLibraryStore(window.localStorage, ownerId), kits: createKitStore(window.localStorage, ownerId) } })
  }, [ownerId])
  const live = useRef(true)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  useEffect(() => {
    if (!sync) { setState('idle'); return }
    setState('checking')
    sync.pull().then((r: any) => { if (!live.current) return; setState(r.state); if (r.changed) setVersion((n) => n + 1) }).catch(() => { if (live.current) setState('offline') })
  }, [sync])
  const track = useCallback((p: Promise<{ state: string }> | undefined) => { p?.then((r) => { if (live.current) setState(r.state as LibrarySyncState) }).catch(() => { if (live.current) setState('offline') }) }, [])
  const push = useCallback((kind: string, item: any) => { if (sync && item) track(sync.push(kind, item)) }, [sync, track])
  const remove = useCallback((kind: string, id: string) => { if (sync) track(sync.remove(kind, id)) }, [sync, track])
  return { state, version, push, remove }
}

export const syncNote = (s: LibrarySyncState) =>
  s === 'synced' ? 'Saved to your account too, so it follows you to another device.'
    : s === 'checking' ? 'Checking your account copy...'
      : s === 'idle' ? 'Kept in this browser.'
        : 'Kept in this browser for now. It will be saved to your account once that is available.'
