'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Render } from '@puckeditor/core'
import '@puckeditor/core/no-external.css'
import '@/src/lib/landingPages/puck/designCss.js'
import { puckConfig } from '@/src/lib/landingPages/puck/config.jsx'
import { PageContext } from '@/src/lib/landingPages/puck/context.js'
import { tokensFromQuery } from '@/src/lib/landingPages/templates.js'
import { fetchExperimentArm, recordPageEvent as sendPageEvent, recordPageHeat as sendPageHeat, recordPageInteractions as sendPageInteractions, submitPageLead as sendPageLead, submitVideoReply as sendVideoReply } from '@/src/lib/landingPages/api.js'
import { createTracker, linkKind, trackingEnabled } from '@/src/lib/landingPages/tracker.js'
import { createHeatCollector } from '@/src/lib/landingPages/heat.js'
import { applyVariantToPuck } from '@/src/lib/landingPages/enhance/variants.js'
import { faqJsonLd } from '@/src/lib/landingPages/enhance/extraSections.js'
import { applyOfferWindows, hasOfferWindows, nextOfferBoundary } from '@/src/lib/landingPages/enhance/offerWindow.js'
import { sanitizePuck } from '@/src/lib/landingPages/templates.js'
import { makeSubmissionId, leadMeta } from '@/src/lib/landingPages/puck/leadMeta.js'

type PublicPageProps = {
  page: { id: string; title: string; video_url: string; poster_url: string | null; duration: number | null; qualification?: { fields: unknown[] }; consent?: { notice: string } }
  data: any
  /** LocalBusiness structured data for the contact section, worked out by the route from the approved details the page shows ('' when none). */
  contactLd?: string
  contactId: string | null
  tokens: Record<string, string>
  /** A running A/B test: arm ids and weights only (the words of an arm are fetched for the visitor who gets it). */
  ab?: { id: string; arms: { id: string; weight: number }[] } | null
  /** The server's clock when it drew the page (ms). The first client render uses it, so the HTML and the first paint agree; the browser's own clock takes over right after. */
  serverNow?: number
  /** The signed-in owner of this page is looking at it: nothing is recorded (no visit, no play, no click, no heat). */
  isOwner?: boolean
  /** The page's signed-in OWNER is looking at a prospect's link (decided on the server, never from the address alone): no visit, click, scroll, heat or form event is recorded or sent. */
  previewing?: boolean
}

/**
 * The public landing page: the same responsive components the studio edits, rendered with the page's
 * video, the viewer's personalisation tokens and tracking. No sign-in, no app shell.
 */
export default function PublicPage({ page, data: serverData, contactLd = '', contactId, tokens: serverTokens, ab = null, serverNow, isOwner = false, previewing = false }: PublicPageProps) {
  // An owner's preview of a prospect's link must not count as that prospect's visit: every recording and every submission is switched off here.
  // (looked up when called, so a missing export is only a problem when it is used)
  const recordPageEvent = (...a: Parameters<typeof sendPageEvent>) => (previewing ? Promise.resolve(undefined) : sendPageEvent(...a))
  const recordPageHeat = (...a: Parameters<typeof sendPageHeat>) => (previewing ? Promise.resolve(undefined) : sendPageHeat(...a))
  const recordPageInteractions = (...a: Parameters<typeof sendPageInteractions>) => (previewing ? undefined : sendPageInteractions(...a))
  const previewRefusal = () => Promise.reject(new Error('This is a preview: nothing was submitted.'))
  const submitPageLead = (...a: Parameters<typeof sendPageLead>) => (previewing ? previewRefusal() : sendPageLead(...a))
  const submitVideoReply = (...a: Parameters<typeof sendVideoReply>) => (previewing ? previewRefusal() : sendVideoReply(...a))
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
  // Offers have a published validity window. The server removed what had ended or not started when it drew the page; a page that was cached, left open
  // or restored from the back button is checked again here, right after it is shown and then at the next start or end of an offer (and on a slow tick,
  // because a sleeping tab's timers do not fire on time). An offer that has ended is removed; the rest of the page stays as it is.
  const [now, setNow] = useState<number>(typeof serverNow === 'number' ? serverNow : 0)
  const windowed = useMemo(() => hasOfferWindows(data), [data])
  useEffect(() => {
    if (!windowed) return undefined
    const tick = () => setNow(Date.now())
    tick()
    let timer: ReturnType<typeof setTimeout> | undefined
    const arm = () => {
      const next = nextOfferBoundary(data, Date.now())
      if (timer) clearTimeout(timer)
      if (Number.isFinite(next)) timer = setTimeout(() => { tick(); arm() }, Math.min(Math.max(next - Date.now() + 50, 50), 2 ** 31 - 1))
    }
    arm()
    const slow = setInterval(() => { tick(); arm() }, 30000)
    const onShow = () => { tick(); arm() }
    document.addEventListener('visibilitychange', onShow)
    window.addEventListener('pageshow', onShow)
    window.addEventListener('focus', onShow)
    return () => { if (timer) clearTimeout(timer); clearInterval(slow); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('pageshow', onShow); window.removeEventListener('focus', onShow) }
  }, [windowed, data])
  const shown = useMemo(() => (windowed && now ? applyOfferWindows(data, now) : data), [data, windowed, now])
  // URL tokens (?firstname=Ann) are read after mount so the server and first client render match.
  const [urlTokens, setUrlTokens] = useState<Record<string, string>>({})
  const trackerRef = useRef<ReturnType<typeof createTracker> | null>(null)
  useEffect(() => {
    setUrlTokens(tokensFromQuery(window.location.search))
    if (new URLSearchParams(window.location.search).get('embed') === '1') document.documentElement.classList.add('vp-embed')
    // Do Not Track / Global Privacy Control / opt-out: nothing is collected or sent (the page itself works the same).
    if (isOwner || !trackingEnabled(window)) { setArmReady(true); return }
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
  }, [page.id, contactId, isOwner])   // eslint-disable-line react-hooks/exhaustive-deps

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
      if (!a || a.matches('.pk-video-cta, .pk-cuebox-cta') || isOwner || !trackingEnabled(window)) return
      if (linkKind(a.getAttribute('href') || '', window.location.href)) return   // a booking or checkout link is counted on its own (booking / purchase clicks), not as a button click
      void recordPageEvent(page.id, { kind: 'cta_click', contactId })
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [page.id, contactId, isOwner])

  // One id per distinct submission in this visit, so a double click or a retry after a timeout is stored once.
  const submissionIds = useRef<Map<string, string>>(new Map())

  const ctx = useMemo(() => {
    const tr = () => trackerRef.current
    const track = (kind: string, componentId?: string, extra?: Record<string, unknown>) => {
      if (isOwner || !trackingEnabled(window)) return
      void recordPageEvent(page.id, { kind, contactId })
      tr()?.track(kind, { ...(componentId ? { componentId } : {}), ...(extra || {}) })
    }
    // An embedded video (YouTube, Vimeo, Wistia) reports through the same events as a video file, plus which provider it was.
    const via = (d?: { provider?: string }): [string | undefined, Record<string, unknown> | undefined] => (d?.provider ? [`embed-${d.provider}`, { provider: d.provider }] : [undefined, undefined])
    return {
      page,
      tokens: { ...urlTokens, ...serverTokens },
      preview: false,
      // Lets a section be shown only on a personal link (section visibility). Device rules are CSS, so no device is needed here.
      personalLink: !!contactId,
      now: windowed && now ? now : undefined,
      handlers: {
        onPlay: (d?: { provider?: string }) => track('play', ...via(d)),
        onProgress: (kind: string, d?: { provider?: string }) => track(kind, ...via(d)),
        onComplete: (d?: { provider?: string }) => track('complete', ...via(d)),
        onCta: () => track('cta_click', 'video-button'),
        onLike: () => track('like'),
        // Interactive video (chapters, hotspots, questions, branches, forms): kind + id only, never an answer or value.
        onInteraction: (kind: string, detail?: Record<string, unknown>) => tr()?.interaction(kind, detail),
        // A visitor's recorded video answer: stored privately and shown in the owner's Leads tab (never played to other visitors).
        onVideoReply: async (blob: Blob, who: { name?: string; email?: string; submissionId?: string; consentText?: string; durationS?: number }, hooks?: { onProgress?: (n: number) => void }) => {
          try {
            const t = tr()
            const attribution = t?.enabled ? { ...(leadMeta('lead-form', who.submissionId || '').attribution || {}), ...t.attribution } : undefined
            await submitVideoReply({ pageId: page.id, blob, contactId, name: who.name, email: who.email, message: 'Video reply', submissionId: who.submissionId, consent: who.consentText, duration: who.durationS, attribution, session: t?.enabled ? t.session : '' }, { onProgress: hooks?.onProgress })
            return { ok: true }
          } catch (err) {
            return { error: err instanceof Error ? err.message : 'Could not send. Please try again.' }
          }
        },
        onLead: async (fields: Record<string, string>, meta?: { kind?: string; submissionId?: string; attribution?: Record<string, string>; honeypot?: string; consent?: boolean }) => {
          try {
            const sig = JSON.stringify([meta?.kind || '', fields])
            const submissionId = meta?.submissionId || submissionIds.current.get(sig) || makeSubmissionId()
            submissionIds.current.set(sig, submissionId)
            // First-touch source of this visit (campaign tags, referring host, landing path, variant); none when tracking is off.
            const t = tr()
            const attribution = t?.enabled ? { ...(meta?.attribution || leadMeta(meta?.kind || 'lead-form', submissionId).attribution || {}), ...t.attribution } : undefined
            await submitPageLead({ pageId: page.id, contactId, data: fields, kind: meta?.kind, submissionId, attribution, session: t?.enabled ? t.session : '', website: meta?.honeypot, consent: meta?.consent })
            return { ok: true }
          } catch (err) {
            const e = err as { message?: string; status?: number; code?: string }
            return { error: e?.message || 'Could not send. Please try again.', code: e?.status ? e.code : 'NETWORK', status: e?.status }
          }
        },
      },
    }
  }, [page, contactId, urlTokens, serverTokens, now, windowed, isOwner])

  // FAQPage structured data: only the approved questions this page shows word for word (a design's sample questions and hand-edited ones are never in it), computed from
  // the data as drawn for this visitor, so a hidden section's questions are not in it. A data block is not executed, so the page's CSP is unaffected.
  const faqLd = useMemo(() => faqJsonLd(shown), [shown])
  return (
    <PageContext.Provider value={ctx}>
      {faqLd ? <script type="application/ld+json" data-faq-jsonld dangerouslySetInnerHTML={{ __html: faqLd }} /> : null}
      {contactLd ? <script type="application/ld+json" data-contact-jsonld dangerouslySetInnerHTML={{ __html: contactLd }} /> : null}
      <a className="pk-skip" href="#pk-main" onClick={(e) => { const el = document.getElementById('pk-main'); if (el) { e.preventDefault(); el.focus(); el.scrollIntoView() } }}>Skip to content</a>
      {testing ? <noscript><style>{'[data-pk-main]{visibility:visible!important}'}</style></noscript> : null}
      <main id="pk-main" tabIndex={-1} data-pk-main data-ab={testing ? (armReady ? 'ready' : 'pending') : undefined} data-ab-arm={testing && armReady && armId ? armId : undefined} style={testing && !armReady ? { visibility: 'hidden' } : undefined}>
        <Render config={puckConfig as any} data={shown} />
      </main>
    </PageContext.Provider>
  )
}
