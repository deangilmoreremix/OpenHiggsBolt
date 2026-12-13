'use client'
/**
 * Storyboard Studio: the remix-new-editor studio (apps/video-outreach/src/components/StoryboardStudio.js), built by
 * `npm run build:video-outreach` into public/video-outreach-app/storyboard.html and shown in a same-origin iframe, so its
 * Tailwind 4 reset stays away from this page and it reads the Clerk session from this window.
 */
import { useEffect, useMemo } from 'react'

export const STORYBOARD_APP_URL = '/video-outreach-app/storyboard.html'
const PREFILL_KEY = 'sv_studio_prefill'

type TemplateData = { prompt?: string; [key: string]: unknown }

export default function StoryboardFrame({ apiKey, templateData, onRequestApiKey }: { apiKey?: string; templateData?: TemplateData | null; onRequestApiKey?: () => void }) {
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
