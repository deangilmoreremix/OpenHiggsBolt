'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Render } from '@puckeditor/core'
import '@puckeditor/core/no-external.css'
import '@/src/lib/landingPages/puck/designCss.js'
import { puckConfig } from '@/src/lib/landingPages/puck/config.jsx'
import { PageContext } from '@/src/lib/landingPages/puck/context.js'
import { tokensFromQuery } from '@/src/lib/landingPages/templates.js'
import { fetchExperimentArm, recordPageEvent, recordPageHeat, recordPageInteractions, submitPageLead } from '@/src/lib/landingPages/api.js'
import { createTracker, trackingEnabled } from '@/src/lib/landingPages/tracker.js'
import { createHeatCollector } from '@/src/lib/landingPages/heat.js'
import { applyVariantToPuck } from '@/src/lib/landingPages/enhance/variants.js'
import { sanitizePuck } from '@/src/lib/landingPages/templates.js'
import { makeSubmissionId, leadMeta } from '@/src/lib/landingPages/puck/leadMeta.js'

type PublicPageProps = {
  page: { id: string; title: string; video_url: string; poster_url: string | null; duration: number | null; qualification?: { fields: unknown[] } }
  data: any
  contactId: string | null
  tokens: Record<string, string>
  /** A running A/B test: arm ids and weights only (the words of an arm are fetched for the visitor who gets it). */
  ab?: { id: string; arms: { id: string; weight: number }[] } | null
}

/**
 * The public landing page: the same responsive components the studio edits, rendered with the page's
 * video, the viewer's personalisation tokens and tracking. No sign-in, no app shell.
 */
export default function PublicPage({ page, data: serverData, contactId, tokens: serverTokens, ab = null }: PublicPageProps) {
  // With a test running the page stays hidden until this visitor's arm is applied (so the wrong arm is never painted); a visitor
  // who cannot be tested (Do Not Track, opt-out, personal link) or any failure shows the original straight away.
  const testing = !!ab && !contactId
  const [armReady, setArmReady] = useState(!testing)
  // The arm this visitor was given (empty for the original, for visitors who cannot be tested, and for any failure). It is in the
  // rendered page (data-ab-arm) BEFORE the first 'view' beacon is sent: the view goes out from an effect that runs after this
  // state has been committed, so the first view already names the arm.
  const [armId, setArmId] = useState('')
  const viewPending = useRef(false)
  const [data, setData] = useState<any>(serverData)
  useEffect(() => { setData(serverData) }, [serverData])
  // URL tokens (?firstname=Ann) are read after mount so the server and first client render match.
  const [urlTokens, setUrlTokens] = useState<Record<string, string>>({})
  const trackerRef = useRef<ReturnType<typeof createTracker> | null>(null)
  useEffect(() => {
    setUrlTokens(tokensFromQuery(window.location.search))
    if (new URLSearchParams(window.location.search).get('embed') === '1') document.documentElement.classList.add('vp-embed')
    // Do Not Track / Global Privacy Control / opt-out: nothing is collected or sent (the page itself works the same).
    if (!trackingEnabled(window)) { setArmReady(true); return }
    // With a test running the first view waits for the arm (see the effect below); otherwise it goes out at once, as always.
    const deferView = testing && !!ab
    viewPending.current = deferView
    if (!deferView) void recordPageEvent(page.id, { kind: 'view', contactId })
    // Anonymous detail events (scroll, buttons, watched seconds, form start ...) for the Insights panel; failures are silent.
    const tracker = createTracker({ pageId: page.id, contactId, deferView, send: (body: any, opts: any) => recordPageInteractions(page.id, body, opts) })
    trackerRef.current = tracker
    let live = true
    let failsafe: ReturnType<typeof setTimeout> | undefined
    if (testing && ab) {
      const arm = tracker.assign(ab)
      const control = ab.arms[0]?.id
      const show = (id: string) => { if (!live) return; live = false; if (id) { tracker.exposure(ab.id, id); setArmId(id) } setArmReady(true) }
      failsafe = setTimeout(() => { if (live) { live = false; setArmReady(true) } }, 2500)   // too slow: the original, and no exposure
      if (!arm || arm === control) show(arm)
      else {
        void fetchExperimentArm(page.id, ab.id, arm).then((changes) => {
          if (!live) return
          if (!changes) { live = false; setArmReady(true); return }   // could not get the arm: the original is shown and no exposure is recorded
          let next: any = null
          try { next = sanitizePuck(applyVariantToPuck(serverData, changes).data) } catch { next = null }
          if (!next) { live = false; setArmReady(true); return }   // the arm could not be applied: the original, no exposure
          setData(next); show(arm)
        })
      }
    } else setArmReady(true)
    // Heat samples (clicks, scroll depth, watched seconds) for the owner's heat maps. Embeds are skipped.
    const stopArm = () => { live = false; if (failsafe) clearTimeout(failsafe) }
    // (the next lines start the heat samples)
    if (new URLSearchParams(window.location.search).get('embed') === '1') return () => { stopArm(); tracker.stop(); trackerRef.current = null }
    const session = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`.slice(0, 24).padEnd(8, '0')
    const heat = createHeatCollector({ send: (events: unknown[]) => void recordPageHeat(page.id, { session, events, contactId }) })
    return () => { stopArm(); heat.stop(); tracker.stop(); trackerRef.current = null }
  }, [page.id, contactId])   // eslint-disable-line react-hooks/exhaustive-deps

  // The first view of a tested page: sent once the visitor's arm (or the original) is rendered, with the arm named on the event.
  useEffect(() => {
    if (!armReady || !viewPending.current) return
    viewPending.current = false
    const tr = trackerRef.current
    if (!tr?.enabled) return
    void recordPageEvent(page.id, { kind: 'view', contactId })
    tr.view()
  }, [armReady, armId])   // eslint-disable-line react-hooks/exhaustive-deps

  // A click on one of the page's own buttons counts as a button click in the page totals (the same ones the video button
  // already counts), not only in the per-button heat data. Video buttons are excluded: onCta counts those.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a.pk-btn')
      if (!a || a.matches('.pk-video-cta, .pk-cuebox-cta') || !trackingEnabled(window)) return
      void recordPageEvent(page.id, { kind: 'cta_click', contactId })
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [page.id, contactId])

  // One id per distinct submission in this visit, so a double click or a retry after a timeout is stored once.
  const submissionIds = useRef<Map<string, string>>(new Map())

  const ctx = useMemo(() => {
    const tr = () => trackerRef.current
    const track = (kind: string, componentId?: string) => {
      if (!trackingEnabled(window)) return
      void recordPageEvent(page.id, { kind, contactId })
      tr()?.track(kind, componentId ? { componentId } : {})
    }
    return {
      page,
      tokens: { ...urlTokens, ...serverTokens },
      preview: false,
      // Lets a section be shown only on a personal link (section visibility). Device rules are CSS, so no device is needed here.
      personalLink: !!contactId,
      handlers: {
        onPlay: () => track('play'),
        onProgress: (kind: string) => track(kind),
        onComplete: () => track('complete'),
        onCta: () => track('cta_click', 'video-button'),
        onLike: () => track('like'),
        // Interactive video (chapters, hotspots, questions, branches, forms): kind + id only, never an answer or value.
        onInteraction: (kind: string, detail?: Record<string, unknown>) => tr()?.interaction(kind, detail),
        onLead: async (fields: Record<string, string>, meta?: { kind?: string; submissionId?: string; attribution?: Record<string, string> }) => {
          try {
            const sig = JSON.stringify([meta?.kind || '', fields])
            const submissionId = meta?.submissionId || submissionIds.current.get(sig) || makeSubmissionId()
            submissionIds.current.set(sig, submissionId)
            // First-touch source of this visit (campaign tags, referring host, landing path, variant); none when tracking is off.
            const t = tr()
            const attribution = t?.enabled ? { ...(meta?.attribution || leadMeta(meta?.kind || 'lead-form', submissionId).attribution || {}), ...t.attribution } : undefined
            await submitPageLead({ pageId: page.id, contactId, data: fields, kind: meta?.kind, submissionId, attribution, session: t?.enabled ? t.session : '' })
            return { ok: true }
          } catch (err) {
            return { error: err instanceof Error ? err.message : 'Could not send. Please try again.' }
          }
        },
      },
    }
  }, [page, contactId, urlTokens, serverTokens])

  return (
    <PageContext.Provider value={ctx}>
      <a className="pk-skip" href="#pk-main" onClick={(e) => { const el = document.getElementById('pk-main'); if (el) { e.preventDefault(); el.focus(); el.scrollIntoView() } }}>Skip to content</a>
      {testing ? <noscript><style>{'[data-pk-main]{visibility:visible!important}'}</style></noscript> : null}
      <main id="pk-main" tabIndex={-1} data-pk-main data-ab={testing ? (armReady ? 'ready' : 'pending') : undefined} data-ab-arm={testing && armReady && armId ? armId : undefined} style={testing && !armReady ? { visibility: 'hidden' } : undefined}>
        <Render config={puckConfig as any} data={data} />
      </main>
    </PageContext.Provider>
  )
}
