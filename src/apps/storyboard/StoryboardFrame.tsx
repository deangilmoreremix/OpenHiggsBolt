'use client'
/**
 * Storyboard Studio: the remix-new-editor studio (apps/video-outreach/src/components/StoryboardStudio.js), built by
 * `npm run build:video-outreach` into public/video-outreach-app/storyboard.html and shown in a same-origin iframe, so its
 * Tailwind 4 reset stays away from this page and it reads the Clerk session from this window.
 */
import { useEffect, useMemo } from 'react'
import { useSmartVideoAccess } from '@/access/SmartVideoAccessProvider'
import { useDemoPersonalize } from '@/shared/personalization/DemoPersonalizeProvider'
import { buildStudioPersonalizeSource, type StudioPersonalizeOptions } from '@/shared/personalization/studioEntry'
import type { PersonalizationSource } from '@/shared/personalization/types'

export const STORYBOARD_APP_URL = '/video-outreach-app/storyboard.html'
const PREFILL_KEY = 'sv_studio_prefill'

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
    if (apiKey && typeof window !== 'undefined') (window as unknown as { __MUAPI_KEY__?: string }).__MUAPI_KEY__ = apiKey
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

  // Wait for the access answer so the iframe never loads with a stale "no access".
  if (isLoading) return <div className="h-full w-full bg-[#050505]" aria-busy="true" data-testid="storyboard-loading" />

  return (
    <div className="h-full w-full bg-[#050505]" data-testid="storyboard-studio">
      <iframe
        title="Storyboard Studio"
        src={STORYBOARD_APP_URL}
        className="h-full w-full border-0"
        allow="clipboard-write; autoplay; fullscreen"
      />
    </div>
  )
}
