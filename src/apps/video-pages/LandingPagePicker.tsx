'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { normalizeVideo } from '@/src/lib/landingPages/handoff.js'
import type { AuditPageSeed } from '@/src/lib/smartreports/auditPage'

export type PickedPage = { id: string; url: string; published: boolean; page: any; contacts?: any[]; contactError?: string }
export type PickerRequest = {
  /** The video to attach: anything normalizeVideo accepts (url + optional name/thumbnail_url/studio). */
  video?: Record<string, unknown> | null
  /** People you already have (e.g. imported contacts); listed first as customers. */
  customers?: any[]
  preselect?: 'active' | 'all'
  /** A business website (https) to start "Create from website" with. It only fills the box: nothing is read until the person presses the button. */
  website?: string
  /** Text copy from a SmartReports audit; see LandingPagePickerModal. */
  auditSeed?: AuditPageSeed | null
  /** Called once the user saved a page from a design. */
  onPick?: (picked: PickedPage) => void
  onClose?: () => void
}

/** An event from any script on the page can carry anything, so the seed is checked again here: known keys only, text only, https addresses only. Anything else is ignored. */
const isHttps = (v: unknown): boolean => typeof v === 'string' && v.length <= 2048 && /^https:\/\/[^\s"'<>]+$/i.test(v)
const isAuditSeed = (v: unknown): v is AuditPageSeed => {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  const str = (x: unknown, n: number) => typeof x === 'string' && x.length <= n
  if (!str(o.eyebrow, 120) || !str(o.headline, 200) || !str(o.subhead, 500) || !str(o.accent, 20)) return false
  if (!Array.isArray(o.bullets) || o.bullets.length > 6 || !o.bullets.every((b) => str(b, 200))) return false
  if (o.button !== null && !(o.button && typeof o.button === 'object' && str((o.button as { label?: unknown }).label, 60) && isHttps((o.button as { url?: unknown }).url))) return false
  return Array.isArray(o.sections) && o.sections.length <= 6 && o.sections.every((x) => x && typeof x === 'object' && str((x as { eyebrow?: unknown }).eyebrow, 120) && str((x as { title?: unknown }).title, 200) && str((x as { text?: unknown }).text, 1500))
}

const Modal = dynamic(() => import('./LandingPagePickerModal'), { ssr: false })
const MyPagesModal = dynamic(() => import('./MyPagesModal'), { ssr: false })

/** Any button anywhere can open these windows with window.dispatchEvent(new CustomEvent(OPEN_VIDEO_PAGES_EVENT, { detail: { my: true } })). */
export const OPEN_VIDEO_PAGES_EVENT = 'video-pages:open'

type Ctx = { open: (req: PickerRequest) => void; openMyPages: () => void }
const PickerContext = createContext<Ctx>({ open: () => {}, openMyPages: () => {} })

/** Mount once near the app root. Video Pages is two windows, not a studio: the page picker + editor, and "My pages". */
export function LandingPagePickerProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<PickerRequest | null>(null)
  const [myPages, setMyPages] = useState(false)
  const [session, setSession] = useState(0)   // a new picker request gets a fresh picker (its own video, not the previous request's)
  const reqRef = useRef<PickerRequest | null>(null)
  const open = useCallback((r: PickerRequest) => { reqRef.current = r; setSession((n) => n + 1); setReq(r) }, [])
  const close = useCallback(() => { reqRef.current?.onClose?.(); reqRef.current = null; setReq(null) }, [])
  const openMyPages = useCallback(() => setMyPages(true), [])
  const closeMyPages = useCallback(() => setMyPages(false), [])
  const value = useMemo(() => ({ open, openMyPages }), [open, openMyPages])
  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent).detail
      if (detail?.my) setMyPages(true)
      else open({
        ...(typeof detail?.website === 'string' && /^https:\/\/\S{1,2000}$/i.test(detail.website) ? { website: detail.website } : {}),
        // text copy from a SmartReports audit; it is checked again here because any script on the page can dispatch this event
        ...(isAuditSeed(detail?.auditSeed) ? { auditSeed: detail.auditSeed } : {}),
      })
    }
    window.addEventListener(OPEN_VIDEO_PAGES_EVENT, onOpen)
    // an old /studio/video-pages link or bookmark: land on the studio the page sits in and open My pages
    if (window.location.pathname.replace(/\/+$/, '').endsWith('/studio/video-pages')) { window.history.replaceState(null, '', '/studio/image'); setMyPages(true) }
    return () => window.removeEventListener(OPEN_VIDEO_PAGES_EVENT, onOpen)
  }, [open])
  // the picker closed while My pages stays open: its focused element is gone, so hand focus back to the My pages dialog
  useEffect(() => { if (!req && myPages) document.querySelector<HTMLElement>('[data-my-pages] [role="dialog"]')?.focus() }, [req, myPages])
  return (
    <PickerContext.Provider value={value}>
      {children}
      {req ? <Modal key={session} video={normalizeVideo({ kind: (req.video as { source?: { kind?: string } } | null | undefined)?.source?.kind === 'image' ? 'image' : 'video', ...(req.video || {}) }, { allowImage: true })} customers={req.customers} preselect={req.preselect} website={req.website} auditSeed={req.auditSeed} onPick={req.onPick} onClose={close} openStudio={() => setMyPages(true)} /> : null}
      {myPages ? <MyPagesModal onClose={closeMyPages} /> : null}
    </PickerContext.Provider>
  )
}

export const useLandingPagePicker = () => useContext(PickerContext)

/** Button for any studio's finished video. Renders nothing when there is no https video to attach. */
export function LandingPageAction({ video, className, children }: { video: Record<string, unknown>; className?: string; children?: ReactNode }) {
  const { open } = useLandingPagePicker()
  if (!normalizeVideo({ kind: 'video', ...video }, { allowImage: true })) return null
  return (
    <button type="button" className={className} onClick={() => open({ video })}>
      {children ?? 'Landing page'}
    </button>
  )
}
