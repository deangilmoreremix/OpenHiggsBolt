'use client'
/**
 * Storyboard Studio: the remix-new-editor studio (apps/video-outreach/src/components/StoryboardStudio.js), built by
 * `npm run build:video-outreach` into public/video-outreach-app/storyboard.html and shown in a same-origin iframe, so its
 * Tailwind 4 reset stays away from this page and it reads the Clerk session from this window.
 */
import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider'
import { SocialPublishContext } from '@/components/SocialPublishProvider'
import { useLandingPagePicker } from '../video-pages/LandingPagePicker'
import { useDemoPersonalize } from '@/shared/personalization/DemoPersonalizeProvider'
import { buildStudioPersonalizeSource, type StudioPersonalizeOptions } from '@/shared/personalization/studioEntry'
import type { PersonalizationSource } from '@/shared/personalization/types'
import { emitSendTo, writeHandoff, type HandoffShot, type StudioHandoff, type StudioTarget } from '@/shared/crossStudio'

export const STORYBOARD_APP_URL = '/video-outreach-app/storyboard.html'
const PREFILL_KEY = 'sv_studio_prefill'

/** What the studio hands over for the two remix actions that have no route here (see storyboard-entry.js). */
export type StoryboardSendData =
  | { kind: 'frame'; imageUrl: string; prompt?: string; duration?: number; aspectRatio?: string }
  | { kind: 'plan'; plan: { projectName?: string; aspectRatio?: string; duration?: number; frames?: { prompt?: string; duration?: number; imageUrl?: string | null; sceneNumber?: number | string }[] } }

/** The host's own cross-studio hand-off for them: "animate" goes to Video Studio, the plan goes to Cinema Studio. */
/** A shot or episode length from the studio: finite, positive, and no longer than ten minutes. */
const safeSeconds = (v: unknown, fallback: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, 600) : fallback }

export const buildStoryboardHandoff = (target: StudioTarget, data: StoryboardSendData): StudioHandoff => {
  const isHttp = (u?: string | null) => (typeof u === 'string' && /^(https?:|blob:)/.test(u) ? u : undefined)
  const frames = data.kind === 'frame'
    ? [{ prompt: data.prompt, duration: data.duration, imageUrl: data.imageUrl }]
    : (Array.isArray(data.plan?.frames) ? data.plan.frames : [])
  const shots: HandoffShot[] = frames.map((f, i) => ({
    scene: String(('sceneNumber' in f && f.sceneNumber) || i + 1),
    prompt: String(f.prompt ?? ''),
    duration: safeSeconds(f.duration, 5),
    frameUrl: isHttp(f.imageUrl),
    characterNames: [],
  }))
  const plan = data.kind === 'plan' ? data.plan : null
  const ar = data.kind === 'frame' ? data.aspectRatio : plan?.aspectRatio
  const first = shots.find((x) => x.frameUrl)?.frameUrl ?? null
  return {
    version: 1,
    target,
    from: 'storyboard',
    projectName: plan?.projectName || 'Storyboard',
    // 4:5 is a storyboard ratio only Cinema Studio can use; the other targets would not know what to do with it.
    aspectRatio: ar === '16:9' || ar === '9:16' || ar === '1:1' || (ar === '4:5' && target === 'cinema') ? ar : null,
    episodeDuration: safeSeconds(plan?.duration, Math.min(600, shots.reduce((n, x) => n + x.duration, 0))),
    videoUrl: null,
    referenceImageUrl: first,
    characterNames: [],
    shots,
    combinedPrompt: shots.map((x) => x.prompt).filter(Boolean).join('\n\n'),
    firstFrameUrl: first,
    createdAt: new Date().toISOString(),
  }
}

type TemplateData = { prompt?: string; [key: string]: unknown }

/** What the studio's Personalize button hands over (see readContext in personalizePopover.js). */
export type StudioPersonalizeContext = {
  mediaUrl?: string
  mediaType?: 'image' | 'video'
  prompt?: string
  model?: string
  aspectRatio?: string
  title?: string
  onComplete?: StudioPersonalizeOptions['onComplete']
}

/**
 * The studio opens Personalize without a picture or video of its own, so by default this is the prompt-only mode the
 * shared modal already supports. With media it is the same source every other studio hands over.
 */
export const buildStoryboardPersonalizeSource = (ctx: StudioPersonalizeContext = {}): PersonalizationSource => {
  const url = typeof ctx.mediaUrl === 'string' ? ctx.mediaUrl.trim() : ''
  const text = ctx.prompt ?? ''
  if (url) {
    return buildStudioPersonalizeSource({
      originStudio: 'storyboard',
      title: ctx.title,
      media: { mediaType: ctx.mediaType === 'video' ? 'video' : 'image', url, aspectRatio: ctx.aspectRatio },
      prompt: { text, model: ctx.model },
    })
  }
  return {
    sourceType: 'studio-project',
    id: 'storyboard:adhoc',
    title: ctx.title?.trim() || 'Storyboard',
    mediaType: 'prompt-only',
    sourceMedia: null,
    poster: null,
    shortPrompt: text,
    fullPrompt: text,
    originalPrompt: text,
    model: ctx.model,
    aspectRatio: ctx.aspectRatio,
    sourceMetadata: { originStudio: 'storyboard', studioProjectId: null },
  }
}

export default function StoryboardFrame({ apiKey, templateData, onRequestApiKey }: { apiKey?: string; templateData?: TemplateData | null; onRequestApiKey?: () => void }) {
  // Same rule as every other studio here: paid access or the super user. The studio (iframe) asks this window through
  // __ovHostAccess; the server routes enforce the purchase too, so this flag is not the security boundary.
  const { isPaid, isSuperUser, isLoading } = useSmartVideoAccess()
  const allowed = isPaid || isSuperUser
  useMemo(() => {
    if (typeof window !== 'undefined') (window as unknown as { __ovHasStoryboard?: boolean }).__ovHasStoryboard = allowed
  }, [allowed])

  // The studio reads the key from this window (see storyboard-entry.js); set it before the iframe loads.
  useMemo(() => {
    if (typeof window === 'undefined') return
    const w = window as unknown as { __MUAPI_KEY__?: string }
    // A key the user removed must not linger here: the studio and the host's own resolvers both read this.
    if (apiKey) w.__MUAPI_KEY__ = apiKey
    else delete w.__MUAPI_KEY__
  }, [apiKey])

  // A template's prompt becomes the brief: the studio picks up staged prefill when it mounts.
  const prompt = templateData?.prompt
  useMemo(() => {
    if (!prompt || typeof window === 'undefined') return
    try { localStorage.setItem(PREFILL_KEY, JSON.stringify({ route: 'storyboard', prompt: String(prompt), params: {}, at: Date.now() })) } catch { /* storage unavailable */ }
  }, [prompt])

  // The studio asks the host for its API key popup (see AuthModal.js in the iframe build).
  useEffect(() => {
    const host = window as unknown as { __ovOpenApiKey?: () => void }
    host.__ovOpenApiKey = () => onRequestApiKey?.()
    return () => { delete host.__ovOpenApiKey }
  }, [onRequestApiKey])

  // The studio's Personalize button opens this app's shared Personalization modal (the iframe cannot carry it).
  const { openPersonalize } = useDemoPersonalize()
  useEffect(() => {
    const host = window as unknown as { __ovOpenPersonalize?: (ctx?: StudioPersonalizeContext) => void }
    host.__ovOpenPersonalize = (ctx) => {
      openPersonalize({ source: buildStoryboardPersonalizeSource(ctx), trigger: null, access: 'authenticated', originStudio: 'storyboard', onComplete: ctx?.onComplete })
    }
    return () => { delete host.__ovOpenPersonalize }
  }, [openPersonalize])

  // "Animate" on a frame and "Use in a Cinema template" have no route in this app: the studio calls this instead
  // (storyboard-entry.js), and the hand-off is the same one the other studios read on mount.
  useEffect(() => {
    const host = window as unknown as { __ovSendToStudio?: (target: StudioTarget, data: StoryboardSendData) => void }
    host.__ovSendToStudio = (target, data) => {
      writeHandoff(buildStoryboardHandoff(target, data))
      emitSendTo(target)
    }
    return () => { delete host.__ovSendToStudio }
  }, [])

  // A frame's "Publish" opens the app's social publisher; the studio (storyboard-entry.js) calls this with a web URL.
  const social = useContext(SocialPublishContext)
  useEffect(() => {
    if (!social) return
    const host = window as unknown as { __ovOpenPublish?: (opts: { mediaUrl?: string; mediaType?: string; title?: string }) => void }
    host.__ovOpenPublish = (opts) => {
      if (typeof opts?.mediaUrl !== 'string' || !/^(https?:|blob:)/.test(opts.mediaUrl)) return
      social.openPublish({ mediaUrl: opts.mediaUrl, mediaType: opts.mediaType === 'video' ? 'video' : 'image', title: opts.title })
    }
    return () => { delete host.__ovOpenPublish }
  }, [social])

  // A frame's "Add to Video Page" opens the app's Video Pages picker with that picture attached.
  const { open: openVideoPages } = useLandingPagePicker()
  useEffect(() => {
    const host = window as unknown as { __ovOpenVideoPage?: (opts: { mediaUrl?: string; mediaType?: string; title?: string }) => void }
    host.__ovOpenVideoPage = (opts) => {
      if (typeof opts?.mediaUrl !== 'string' || !/^https:\/\//i.test(opts.mediaUrl)) { console.warn('[storyboard] Video Pages needs an https link to the frame'); return }
      openVideoPages({ video: { url: opts.mediaUrl, kind: opts.mediaType === 'video' ? 'video' : 'image', name: opts.title, studio: 'storyboard' } })
    }
    return () => { delete host.__ovOpenVideoPage }
  }, [openVideoPages])

  const frameRef = useRef<HTMLIFrameElement | null>(null)

  // A key added or replaced in the host's popup after the studio loaded: tell the studio to pick it up.
  useEffect(() => {
    frameRef.current?.contentWindow?.postMessage({ type: 'ov:keys-changed' }, window.location.origin)
  }, [apiKey])

  // Leaving the tab within the autosave delay must not lose the last edits: run the studio's cleanup (it saves what is
  // pending) before the frame is removed. A layout effect so the frame's window is still there.
  useLayoutEffect(() => {
    const frame = frameRef.current
    return () => {
      try { (frame?.contentWindow as unknown as { __ovCleanup?: () => void } | null)?.__ovCleanup?.() } catch { /* cross-origin or already gone */ }
    }
  }, [isLoading])

  // Wait for the access answer so the iframe never loads with a stale "no access".
  if (isLoading) return <div className="h-full w-full bg-[#050505]" aria-busy="true" data-testid="storyboard-loading" />

  return (
    <div className="h-full w-full bg-[#050505]" data-testid="storyboard-studio">
      <iframe
        ref={frameRef}
        title="Storyboard Studio"
        src={STORYBOARD_APP_URL}
        className="h-full w-full border-0"
        allow="clipboard-write; autoplay; fullscreen"
      />
    </div>
  )
}
