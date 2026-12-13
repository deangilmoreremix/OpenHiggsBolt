'use client'
import { useEffect } from 'react'

/**
 * Starts the (idempotent) per-card sidebar controller once any eligible card is on the page.
 * Loaded lazily so the landing bundle does not carry it until a card mounts.
 */
export function usePersonalizeRails(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void import('./personalizeRails.js')
      .then((m) => { if (!cancelled) m.startPersonalizeRails() })
      .catch(() => {})
    return () => { cancelled = true }
  }, [enabled])
}
