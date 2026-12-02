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
 * - <LazyPersonalizationModal onClose />: renders the modal straight away once
 *   it is loaded; until then a full-screen spinner, then the modal. Escape
 *   closes it while loading, and a Close button appears if loading takes a
 *   moment; if the download fails, the overlay offers Try again and Close,
 *   since the modal's own controls never loaded.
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

export function LazyPersonalizationModal({ onClose }: { onClose?: () => void }) {
  const [Modal, setModal] = useState<ComponentType | null>(() => loaded)
  const [failed, setFailed] = useState(false)
  // Bumped by "Try again" to start a fresh download.
  const [attempt, setAttempt] = useState(0)
  // Offer Close while loading too, after a moment (so it doesn't flash on a
  // fast load): a stalled download must not trap a touch visitor.
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (Modal) return
    const timer = window.setTimeout(() => setSlow(true), 1500)
    return () => window.clearTimeout(timer)
  }, [Modal])

  useEffect(() => {
    if (Modal) return
    let alive = true
    setFailed(false)
    loadPersonalizationModal()
      .then((component) => alive && setModal(() => component))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [Modal, attempt])

  // Escape closes the overlay while the modal (and its own Escape handling) isn't there.
  useEffect(() => {
    if (Modal || !onClose) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [Modal, onClose])

  if (Modal) return <Modal />
  return (
    <div
      // A failed load offers buttons, so it is announced as a dialog; loading is a status.
      role={failed ? 'alertdialog' : 'status'}
      aria-modal={failed || undefined}
      aria-label={failed ? 'Personalization could not load' : 'Loading personalization'}
      className="fixed inset-0 z-[100] grid place-items-center bg-black/70 backdrop-blur-sm"
    >
      {failed ? (
        <div className="max-w-sm rounded-2xl border border-white/10 bg-black/85 px-6 py-5 text-center text-sm text-white">
          <p>Personalization could not load. Check your connection and try again.</p>
          <div className="mt-4 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="rounded-full bg-white px-4 py-2 text-xs font-bold text-black hover:bg-white/90"
            >
              Try again
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-white/20 px-4 py-2 text-xs font-bold text-white hover:bg-white/10"
              >
                Close
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4">
          <span className="h-8 w-8 animate-spin motion-reduce:animate-none rounded-full border-2 border-white/20 border-t-cyan-400" />
          {slow && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/20 px-4 py-2 text-xs font-bold text-white hover:bg-white/10"
            >
              Close
            </button>
          )}
        </div>
      )}
    </div>
  )
}
