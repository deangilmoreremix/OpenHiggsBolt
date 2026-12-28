/* eslint-disable @typescript-eslint/no-explicit-any */
'use client'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { History, RotateCcw, Trash2 } from 'lucide-react'
import { MAX_VERSIONS, isNewVersion, makeVersion, pruneVersions } from '@/src/lib/landingPages/enhance/drafts.js'
import { ui } from './ui'

export type PageVersion = { id?: string; title: string; label: string; puck?: any; at: string }
export type VersionStore = { load: () => PageVersion[]; save: (versions: PageVersion[]) => void }

/** Per-user, per-page localStorage store (there is no server table yet). Bounded by MAX_VERSIONS. */
export function localVersionStore(userId: string, pageId: string, storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof window !== 'undefined' ? window.localStorage : null): VersionStore {
  const key = `vp-versions:${String(userId).slice(0, 80)}:${String(pageId).slice(0, 40)}`
  return {
    load: () => { try { const v = JSON.parse(storage?.getItem(key) || '[]'); return Array.isArray(v) ? pruneVersions(v, MAX_VERSIONS) : [] } catch { return [] } },
    save: (versions) => { try { storage?.setItem(key, JSON.stringify(pruneVersions(versions, MAX_VERSIONS))) } catch { /* storage full: keep working without history */ } },
  }
}

/** Add a version to a list (skips an identical newest one, prunes to the limit). */
export function addVersion(versions: PageVersion[], input: { puck: any; title: string; label?: string; now?: number }): PageVersion[] {
  const v = makeVersion(input)
  if (!v || !isNewVersion(pruneVersions(versions), input.puck)) return versions
  return pruneVersions([v, ...versions], MAX_VERSIONS)
}

type Props = {
  versions?: PageVersion[]
  onRestore: (version: PageVersion) => void
  /** When given, each version gets a Delete button (one confirmation click). */
  onDelete?: (version: PageVersion) => void
  onSaveNow?: () => void
  /** Optional adapter; with `userId`/`pageId` the default localStorage store is used. */
  store?: VersionStore
  userId?: string
  pageId?: string
}

const when = (iso: string) => { const d = new Date(iso); return Number.isNaN(+d) ? iso : d.toLocaleString() }

export default function VersionHistory({ versions, onRestore, onDelete, onSaveNow, store, userId, pageId }: Props) {
  const adapter = useMemo(() => store || (userId && pageId ? localVersionStore(userId, pageId) : null), [store, userId, pageId])
  const [own, setOwn] = useState<PageVersion[]>([])
  useEffect(() => { if (!versions && adapter) setOwn(adapter.load()) }, [versions, adapter])
  const list = useMemo(() => pruneVersions(versions ?? own, MAX_VERSIONS) as PageVersion[], [versions, own])
  const [confirming, setConfirming] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  const restore = useCallback((v: PageVersion) => { onRestore(v); setConfirming(null) }, [onRestore])

  return (
    <section className="space-y-3" aria-label="Version history">
      <div className="flex items-center justify-between">
        <h3 className={`${ui.label} flex items-center gap-1.5`}><History size={13} aria-hidden />Versions ({list.length}/{MAX_VERSIONS})</h3>
        {onSaveNow && <button type="button" className={ui.ghost} onClick={onSaveNow}>Save a version now</button>}
      </div>
      {!list.length && <p className="text-xs text-white/50">No saved versions yet. Restoring one never changes your live page until you publish.</p>}
      <ul className="space-y-2">
        {list.map((v) => (
          <li key={v.at} className={`${ui.panel} flex items-center justify-between gap-2`}>
            <div className="min-w-0"><p className="text-[13px] text-white/90 truncate">{v.label || v.title || 'Untitled'}</p><p className="text-[11px] text-white/40">{when(v.at)}</p></div>
            {confirming === v.at ? (
              <div className="flex items-center gap-2" role="group" aria-label="Confirm restore">
                <button type="button" className={ui.primary} onClick={() => restore(v)}>Yes, restore</button>
                <button type="button" className={ui.ghost} onClick={() => setConfirming(null)}>Cancel</button>
              </div>
            ) : deleting === v.at ? (
              <div className="flex items-center gap-2" role="group" aria-label="Confirm delete">
                <button type="button" className={ui.danger} onClick={() => { onDelete?.(v); setDeleting(null) }}>Yes, delete</button>
                <button type="button" className={ui.ghost} onClick={() => setDeleting(null)}>Cancel</button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button type="button" className={ui.ghost} onClick={() => setConfirming(v.at)} aria-label={`Restore version from ${when(v.at)}`}><RotateCcw size={14} aria-hidden />Restore</button>
                {onDelete ? <button type="button" className={ui.ghost} onClick={() => setDeleting(v.at)} aria-label={`Delete version from ${when(v.at)}`}><Trash2 size={14} aria-hidden />Delete</button> : null}
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
