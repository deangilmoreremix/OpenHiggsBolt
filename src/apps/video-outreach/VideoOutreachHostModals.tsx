'use client'
/**
 * Video Outreach, the host's finished windows for the studio iframe. Renders nothing until one is asked for. It reuses, and never copies:
 *   - the Video Pages window (LandingPagePickerProvider: every design, search, the Puck editor, save / publish, personal links, My pages),
 *   - the Personalization window (DemoPersonalizeProvider + PersonalizationModal, via useStudioPersonalize),
 *   - the Thumbnail Designer (30 personalized templates, Canvas renderer, GIF encoder, quality checks).
 * All three providers already wrap every studio tab (components/StandaloneShell.js), so the iframe's requests land on the same windows,
 * the same sign-in and the same per-user storage as everywhere else in the app. Hooks: src/lib/outreach/hostModalHooks.ts.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useLandingPagePicker, OPEN_VIDEO_PAGES_EVENT } from '@/src/apps/video-pages/LandingPagePicker'
import { useStudioPersonalize } from '@/shared/personalization/studioEntry'
import { installHostModalHooks, type HostDesign, type HostModalOpeners, type HostPickedPage } from '@/src/lib/outreach/hostModalHooks'
import type { DesignerResult } from '@/components/social-publishing/thumbnail/designer/ThumbnailDesigner'

const ThumbnailDesigner = dynamic(() => import('@/components/social-publishing/thumbnail/designer/ThumbnailDesigner'), { ssr: false })

type ThumbRequest = Parameters<HostModalOpeners['thumbnailDesigner']>[0]

export default function VideoOutreachHostModals() {
  const pages = useLandingPagePicker()
  const personalize = useStudioPersonalize()
  const [thumb, setThumb] = useState<{ req: ThumbRequest; session: number } | null>(null)
  const thumbDone = useRef<((d: HostDesign | null) => void) | null>(null)
  const personalizeDone = useRef<((c: unknown | null) => void) | null>(null)
  const sawOpen = useRef(false)
  const latest = useRef({ pages, personalize })
  latest.current = { pages, personalize }

  // The Personalization window closed without a finished result: settle the pending request with null.
  useEffect(() => {
    if (personalize.isOpen) { sawOpen.current = true; return }
    if (sawOpen.current && personalizeDone.current) { const d = personalizeDone.current; personalizeDone.current = null; sawOpen.current = false; d(null) }
  }, [personalize.isOpen])

  const closeThumb = useCallback((d: HostDesign | null) => { const done = thumbDone.current; thumbDone.current = null; setThumb(null); done?.(d) }, [])

  useEffect(() => installHostModalHooks(window as never, {
    videoPages: (req, done) => {
      let picked = false
      latest.current.pages.open({
        video: req.video, customers: req.customers, preselect: req.preselect,
        onPick: (p: HostPickedPage) => { picked = true; done({ id: p.id, url: p.url, published: !!p.published, page: p.page, contacts: p.contacts, contactError: p.contactError }) },
        onClose: () => { if (!picked) done(null) },
      })
    },
    myPages: () => window.dispatchEvent(new CustomEvent(OPEN_VIDEO_PAGES_EVENT, { detail: { my: true } })),
    personalization: (options, done) => {
      personalizeDone.current = done
      sawOpen.current = false
      void latest.current.personalize.open({
        ...(options as unknown as Parameters<typeof personalize.open>[0]),
        onComplete: (completion) => { personalizeDone.current = null; sawOpen.current = false; done(completion) },
      }).then(() => {
        // Refused before it opened (no purchase, bad source): do not leave the studio waiting.
        window.setTimeout(() => { if (personalizeDone.current === done && !sawOpen.current) { personalizeDone.current = null; done(null) } }, 4000)
      })
    },
    thumbnailDesigner: (req, done) => { thumbDone.current = done; setThumb((cur) => ({ req, session: (cur?.session || 0) + 1 })) },
  }), [])

  useEffect(() => {
    if (!thumb) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeThumb(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [thumb, closeThumb])

  if (!thumb) return null
  const { req } = thumb
  return (
    <div role="dialog" aria-modal="true" aria-label="Personalized thumbnail designer" data-testid="outreach-thumbnail-designer"
      className="fixed inset-0 z-[1000] flex items-start justify-center overflow-y-auto bg-black/80 p-2 sm:p-6">
      <div className="relative my-auto w-full max-w-[1280px] rounded-2xl border border-white/10 bg-[#0b0c10] p-3 text-white shadow-2xl sm:p-5">
        <button type="button" aria-label="Close thumbnail designer" onClick={() => closeThumb(null)}
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full text-xl leading-none text-white/70 hover:bg-white/10 hover:text-white">×</button>
        <ThumbnailDesigner
          key={thumb.session}
          personalization={req.personalization as never}
          videoUrl={req.videoUrl}
          aspectRatio={req.aspectRatio || '16:9'}
          headline={req.headline || ''}
          initialProject={(req.initialProject as never) || null}
          onDone={(r: DesignerResult) => closeThumb({ dataUrl: r.dataUrl, type: r.type, width: r.width, height: r.height, project: r.project, file: r.file, gif: r.gif })}
          onCancel={() => closeThumb(null)}
        />
      </div>
    </div>
  )
}
