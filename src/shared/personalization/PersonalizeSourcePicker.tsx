'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import MediaChooser, { type Video } from '../../apps/video-pages/MediaChooser'

/**
 * "Choose what to personalize": the library picker the Personalize button opens when the studio has no
 * result of its own yet. It reuses the Video Pages chooser (saved library, upload, pasted link), so the
 * button is never a dead end.
 */
export default function PersonalizeSourcePicker({
  onPick,
  onClose,
}: {
  onPick: (video: Video) => void
  onClose: () => void
}) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    root.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (typeof document === 'undefined') return null
  return createPortal(
    <div
      data-personalize-source-picker
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        ref={root}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Choose what to personalize"
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#101014] p-5 focus:outline-none"
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-white">Choose what to personalize</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="text-white/60 hover:text-white text-lg leading-none">×</button>
        </div>
        <MediaChooser onPick={onPick} />
      </div>
    </div>,
    document.body,
  )
}
