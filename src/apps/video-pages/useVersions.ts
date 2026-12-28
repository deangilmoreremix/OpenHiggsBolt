/* eslint-disable @typescript-eslint/no-explicit-any */
'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_VERSIONS, pruneVersions } from '@/src/lib/landingPages/enhance/drafts.js'
import { addVersion, type PageVersion, type VersionStore } from './VersionHistory'

/** Server calls for version history; all optional so the panel still works signed out or without the migration. */
export type RemoteVersions = {
  list: () => Promise<Array<{ id: string; label?: string; title?: string; at: string }>>
  add: (input: { puck: any; title: string; label: string }) => Promise<any>
  get: (versionId: string) => Promise<{ puck: any; title?: string }>
  /** Delete one saved version (DELETE /api/landing-pages/<id>/versions/<versionId>). */
  remove?: (versionId: string) => Promise<any>
}

/** 401/403/404/501/503: the routes or tables are not there for this person. Stop asking and use this device. */
const unavailable = (e: any) => [401, 403, 404, 501, 503].includes(e?.status)

/**
 * Version history: the server list is the source of truth when it answers (it follows the owner across devices);
 * the per-device store is the offline fallback and still receives every version. Never throws into the editor.
 */
export function useVersions({ local, remote, enabled = true }: { local: VersionStore; remote?: RemoteVersions; enabled?: boolean }) {
  const [localList, setLocalList] = useState<PageVersion[]>([])
  const [remoteList, setRemoteList] = useState<PageVersion[] | null>(null)
  const off = useRef(false)
  const remoteRef = useRef(remote); remoteRef.current = remote

  const refresh = useCallback(async () => {
    const r = remoteRef.current
    if (!r || off.current) return
    try {
      const rows = await r.list()
      setRemoteList(pruneVersions((rows || []).map((v) => ({ id: v.id, label: v.label || '', title: v.title || '', at: v.at })), MAX_VERSIONS) as PageVersion[])
    } catch (e) { if (unavailable(e)) { off.current = true; setRemoteList(null) } /* offline: keep the last list */ }
  }, [])

  useEffect(() => { setLocalList(local.load()) }, [local])
  useEffect(() => { off.current = false; setRemoteList(null); if (enabled) void refresh() }, [enabled, refresh, remote ? 1 : 0])

  /** Record a version after a real save/publish. */
  const record = useCallback((input: { puck: any; title: string; label: string }) => {
    const next = addVersion(local.load(), input)
    local.save(next); setLocalList(next)
    const r = remoteRef.current
    if (r && enabled && !off.current) {
      r.add(input).then(() => refresh()).catch((e) => { if (unavailable(e)) { off.current = true; setRemoteList(null) } })
    }
  }, [local, enabled, refresh])

  /** The version's page data (server versions are listed without it). */
  const resolve = useCallback(async (v: PageVersion): Promise<{ puck: any; title?: string }> => {
    if (v.puck) return { puck: v.puck, title: v.title }
    const r = remoteRef.current
    if (!r || !v.id) throw new Error('This version is not available')
    const full = await r.get(v.id)
    return { puck: full.puck, title: full.title || v.title }
  }, [])

  /** Delete one saved version. A server version goes through the route; a device-only version is dropped from this device. Never throws. */
  const remove = useCallback(async (v: PageVersion): Promise<boolean> => {
    const r = remoteRef.current
    try {
      if (v.id) {
        if (!r?.remove) return false
        await r.remove(v.id)
        await refresh()
        return true
      }
      const next = local.load().filter((x) => x.at !== v.at)
      local.save(next); setLocalList(next)
      return true
    } catch { return false }
  }, [local, refresh])

  return { versions: remoteList ?? localList, source: remoteList ? ('server' as const) : ('device' as const), record, resolve, remove, refresh }
}
