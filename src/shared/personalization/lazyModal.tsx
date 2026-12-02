'use client'

/**
 * Loads the Personalization Modal on first use instead of with every page
 * that offers "Personalize". The modal (preview player, editors, AI tools) is
 * most of a ~950 KB chunk that the landing page used to download and parse
 * during its first load, before anyone clicked anything.
 *
 * - loadPersonalizationModal(): starts (or reuses) the one import and caches
 *   the component. Call it on intent (hover/focus of a Personalize button) so
 *   the click usually opens instantly.
 * - <LazyPersonalizationModal />: renders the modal straight away once it is
 *   loaded; until then a full-screen spinner, then the modal.
 */
import { useEffect, useState, type ComponentType } from 'react'

let loaded: ComponentType | null = null
let pending: Promise<ComponentType> | null = null

export function loadPersonalizationModal(): Promise<ComponentType> {
  if (loaded) return Promise.resolve(loaded)
  if (!pending) {
    pending = import('./PersonalizationModal')
      .then((mod) => {
        loaded = mod.default as ComponentType
        return loaded
      })
      .catch((error) => {
        // Let a later open try again (a dropped connection, a deploy mid-visit).
        pending = null
        throw error
      })
  }
  return pending
}

export function LazyPersonalizationModal() {
  const [Modal, setModal] = useState<ComponentType | null>(() => loaded)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (Modal) return
    let alive = true
    loadPersonalizationModal()
      .then((component) => alive && setModal(() => component))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [Modal])

  if (Modal) return <Modal />
  return (
    <div
      role="status"
      aria-label={failed ? 'Personalization could not load' : 'Loading personalization'}
      className="fixed inset-0 z-[100] grid place-items-center bg-black/70 backdrop-blur-sm"
    >
      {failed ? (
        <p className="rounded-xl bg-black/80 px-5 py-3 text-sm text-white">
          Personalization could not load. Check your connection and try again.
        </p>
      ) : (
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-cyan-400" />
      )}
    </div>
  )
}
