'use client'

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Info } from 'lucide-react'
import { VP_TIPS, type VpTipId } from './tooltipCopy'

/**
 * Small "i" help button for one Video Pages control. Opens on hover, keyboard focus and tap; closes on Escape, blur,
 * leaving, or a tap elsewhere. The bubble is fixed to the viewport and clamped inside it, so it never widens the page
 * (no horizontal scroll at 390 px). The button is a 44 x 44 px target with negative margins, so it takes no extra room.
 * No animation is used, so reduced-motion needs nothing extra.
 */
export default function VpTip({ id }: { id: VpTipId }): React.JSX.Element {
  const tip = VP_TIPS[id]
  const uid = useId()
  const btn = useRef<HTMLButtonElement>(null)
  const bubble = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null)

  const place = useCallback(() => {
    const b = btn.current; if (!b) return
    const r = b.getBoundingClientRect()
    const vw = document.documentElement.clientWidth || window.innerWidth
    const width = Math.min(288, vw - 16)
    const left = Math.max(8, Math.min(r.left + r.width / 2 - width / 2, vw - width - 8))
    const h = bubble.current?.offsetHeight || 0
    const below = r.bottom + 4
    const top = below + h > window.innerHeight - 8 && r.top - h - 4 > 8 ? r.top - h - 4 : below
    setPos({ left, top, width })
  }, [])
  useLayoutEffect(() => { if (open) place() }, [open, place])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    const onDown = (e: Event) => { const t = e.target as Node; if (!btn.current?.contains(t) && !bubble.current?.contains(t)) setOpen(false) }
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onDown, true)
    window.addEventListener('scroll', place, true); window.addEventListener('resize', place)
    return () => { document.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerdown', onDown, true); window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place) }
  }, [open, place])

  return (
    <span className="relative inline-flex align-middle" data-vp-tip={id} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(true) }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setOpen(false) }}>
      <button
        ref={btn}
        type="button"
        aria-label={`Help: ${tip.label}`}
        aria-describedby={open ? uid : undefined}
        aria-expanded={open}
        className="inline-flex h-11 w-11 -m-[14px] items-center justify-center rounded-full text-white/50 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true) }}
      >
        <Info size={14} aria-hidden />
      </button>
      {open && typeof document !== 'undefined' ? createPortal(
        <span ref={bubble} role="tooltip" id={uid} data-testid="vp-tip" style={{ position: 'fixed', zIndex: 400, left: pos?.left ?? 0, top: pos?.top ?? 0, width: pos?.width ?? 288, visibility: pos ? 'visible' : 'hidden' }}
          className="pointer-events-none rounded-lg border border-white/15 bg-[#12151c] px-3 py-2 text-[12px] font-normal normal-case leading-snug tracking-normal text-white/90 shadow-xl">
          {tip.text}
        </span>, document.body) : null}
    </span>
  )
}
