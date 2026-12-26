'use client'

import { useState } from 'react'

/**
 * The locked preview of Social for people who are signed out or have not bought full access (the server answers signed_out /
 * not_entitled before it ever checks or wakes the Postmill service). Real screenshots of the workspace (public/social-preview);
 * nothing here does anything but open the upgrade modal. No Postmill account is created for these visitors and the sleeping
 * service stays asleep.
 */
export const SOCIAL_PREVIEW_SLIDES = [
  { id: 'calendar', title: 'Calendar', caption: 'Plan every post on one calendar: drafts, approvals and publishing history.' },
  { id: 'composer', title: 'Composer', caption: 'Write once, tailor it per channel, preview it, save it as a draft.' },
  { id: 'designer', title: 'Designer', caption: 'Layers, type and brand assets for posts, ads and thumbnails.' },
  { id: 'video-editor', title: 'Video editor', caption: 'A timeline editor for short videos, with captions, music and export.' },
  { id: 'media', title: 'Creative Suite', caption: 'Free stock media and your own AI studios in one media hub.' },
  { id: 'bulk-create', title: 'Bulk Create', caption: 'Turn a spreadsheet into hundreds of personalized designs or videos.' },
] as const

export const SOCIAL_PREVIEW_LINE = 'Preview: upgrade to SmartVideo GO AI full access to use Social'
export const socialPreviewImage = (id: string) => `/social-preview/${id}.webp`

/** Server answers that mean "has not bought it (or is not signed in)": show the locked preview. */
export const SOCIAL_LOCKED_ERRORS = new Set(['signed_out', 'not_signed_in', 'not_entitled'])

export function SocialPreview({ onUnlock, onCheckAgain }: { onUnlock: () => void; onCheckAgain?: () => void }) {
  const [active, setActive] = useState<string>(SOCIAL_PREVIEW_SLIDES[0].id)
  const slide = SOCIAL_PREVIEW_SLIDES.find((s) => s.id === active) ?? SOCIAL_PREVIEW_SLIDES[0]
  return (
    <div data-social-preview="" style={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 12, padding: 16, color: '#e4e4e7' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '10px 14px', border: '1px solid #27272a', borderRadius: 12, background: '#111113' }}>
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', padding: '3px 8px', borderRadius: 999, background: '#f59e0b', color: '#111' }}>Preview</span>
        <span style={{ flex: 1, minWidth: 200, fontSize: 14 }}>{SOCIAL_PREVIEW_LINE}</span>
        {onCheckAgain ? (
          <button type="button" data-social-check-again="" onClick={onCheckAgain} style={{ fontSize: 13, padding: '8px 12px', borderRadius: 10, border: '1px solid #3f3f46', background: 'transparent', color: '#d4d4d8', cursor: 'pointer' }}>
            I have upgraded: open Social
          </button>
        ) : null}
        <button type="button" data-social-unlock="" onClick={onUnlock} style={{ fontSize: 14, fontWeight: 700, padding: '8px 16px', borderRadius: 10, border: 0, background: '#2563eb', color: '#fff', cursor: 'pointer' }}>
          Unlock Social
        </button>
      </div>
      <button type="button" data-social-shot="" aria-label="Unlock Social to use this" onClick={onUnlock} style={{ display: 'block', width: '100%', maxWidth: 1100, margin: '0 auto', padding: 0, border: '1px solid #27272a', borderRadius: 12, overflow: 'hidden', background: '#09090b', cursor: 'pointer' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={socialPreviewImage(slide.id)} alt={`${slide.title} in the Social workspace (preview)`} decoding="async" style={{ display: 'block', width: '100%', height: 'auto' }} />
      </button>
      <p data-social-caption="" style={{ margin: '0 auto', maxWidth: 1100, width: '100%', fontSize: 14, color: '#a1a1aa' }}>{`${slide.title}: ${slide.caption}`}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {SOCIAL_PREVIEW_SLIDES.map((s) => (
          <button key={s.id} type="button" data-social-tab={s.id} aria-pressed={s.id === slide.id} onClick={() => setActive(s.id)}
            style={{ fontSize: 13, padding: '6px 12px', borderRadius: 999, border: '1px solid #3f3f46', background: s.id === slide.id ? '#27272a' : 'transparent', color: '#d4d4d8', cursor: 'pointer' }}>
            {s.title}
          </button>
        ))}
      </div>
    </div>
  )
}
