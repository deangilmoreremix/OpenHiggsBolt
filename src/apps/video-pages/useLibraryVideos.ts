'use client'

import { useEffect, useState } from 'react'
import { normalizeVideo } from '@/src/lib/landingPages/handoff.js'

export type CampaignVideo = { id: string; url: string; businessKey: string; label?: string }

/**
 * The owner's own library videos (https only), offered to the Personal links tab as manual-only choices: they carry no
 * business key, so none is matched to a company on its own; the owner picks one for each contact.
 * Loads once, and only while `enabled`; a failed or empty library gives an empty list.
 */
export function useLibraryVideos(enabled: boolean): CampaignVideo[] {
  const [videos, setVideos] = useState<CampaignVideo[]>([])
  useEffect(() => {
    if (!enabled) return
    let live = true
    import('studio/src/lib/assetStore.js')
      .then((m) => (m.listAssets as (o: { kind?: string; limit?: number }) => Promise<any[]>)({ kind: 'video', limit: 60 }))
      .then((rows) => {
        if (!live) return
        const seen = new Set<string>()
        const list: CampaignVideo[] = []
        for (const a of rows || []) {
          const v = normalizeVideo({ ...a, kind: 'video' })
          if (!v || seen.has(v.url)) continue
          seen.add(v.url)
          list.push({ id: `lib-${list.length}-${String(a?.id ?? '').slice(0, 40)}`, url: v.url, businessKey: '', label: v.title })
        }
        setVideos(list)
      })
      .catch(() => { if (live) setVideos([]) })
    return () => { live = false }
  }, [enabled])
  return videos
}
