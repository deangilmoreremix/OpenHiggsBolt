'use client';
import { useCallback, useRef, useState, type PointerEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import LazyVideo from './LazyVideo';
import Reveal from './Reveal';
import { useDemoPrompt } from './DemoPromptModal';
// Direct paths, not the barrel: the barrel also re-exports the modal itself.
import { useDemoPersonalize } from '@/shared/personalization/DemoPersonalizeProvider';
import { loadPersonalizationModal } from '@/shared/personalization/lazyModal';
import type { VideoDemo } from '@/data/types';
import { DemoTemplateActions } from '@/shared/demo-actions';
import { VideoCreateTargetPicker } from './VideoCreateTargetPicker';
import { usePersonalizableDemo } from '@/shared/personalization/rail/usePersonalizableDemo';
import { isLogoClip } from '@/data/landingBranding';

type DemoMediaCardProps = {
  demo: VideoDemo;
  badge?: string;
  aspectClassName?: string;
  objectFit?: 'cover' | 'contain';
  /** Stagger the reveal animation. */
  index?: number;
  /** Flag a logo-bearing clip and offer "Personalize this clip" (UGC and Made-with sections only). */
  showLogoRemoval?: boolean;
};

export default function DemoMediaCard({
  demo,
  badge,
  aspectClassName = 'aspect-video',
  objectFit = 'cover',
  index = 0,
  showLogoRemoval = false,
}: DemoMediaCardProps) {
  const hasLogo = showLogoRemoval && isLogoClip(demo);
  const router = useRouter();
  const { openPrompt } = useDemoPrompt();
  const { openPersonalize } = useDemoPersonalize();
  const [showCreatePicker, setShowCreatePicker] = useState(false)
  // Left-edge personalize sidebar inside the video; comparison demos opt out.
  const frameProps = usePersonalizableDemo(demo, openPersonalize)
  const createStyleTriggerRef = useRef<HTMLElement | null>(null)
  const handleCreatePickerClose = useCallback(() => {
    setShowCreatePicker(false)
  }, [])

  const openDetail = useCallback(() => {
    router.push(`/demo/${demo.slug}`)
  }, [demo.slug, router])

  // Feeds the cursor position to the hover spotlight (CSS vars, no re-render).
  const trackSpotlight = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return
    const el = event.currentTarget
    const r = el.getBoundingClientRect()
    el.style.setProperty('--fx-x', `${event.clientX - r.left}px`)
    el.style.setProperty('--fx-y', `${event.clientY - r.top}px`)
  }, [])

  return (
    <Reveal
      as="article"
      delay={Math.min(index, 8) * 60}
      className="fx-card-glow group flex cursor-pointer flex-col overflow-hidden rounded-3xl border border-white/10 bg-white/[0.02] transition duration-300 hover:border-white/20 hover:bg-white/[0.04]"
      onClick={openDetail}
    >
      <div className="fx-card flex flex-1 flex-col" onPointerMove={trackSpotlight}>
      {/* Media */}
      <div className="fx-card-media relative" {...frameProps}>
        <LazyVideo
          src={demo.videoSrc}
          poster={demo.posterSrc}
          label={`${demo.title} — video preview`}
          personalize
          hoverPlay
          toggleOnClick
          className={`${aspectClassName} w-full`}
          objectFit={objectFit}
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" />
        <span className="glass-panel absolute left-3 top-3 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/90">
          {badge ?? demo.category}
        </span>
        {hasLogo && (
          <span className="absolute right-3 top-3 rounded-full bg-amber-400/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-black">
            Has logo
          </span>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold leading-snug text-white">
          {/* A real link so keyboard, middle-click and "open in new tab" work;
              the rest of the card opens the same page on click. */}
          <Link
            href={`/demo/${demo.slug}`}
            onClick={(event) => event.stopPropagation()}
            className="rounded-sm hover:text-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            {demo.title}
          </Link>
        </h3>
        <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-white/55">{demo.useCase}</p>

        <div
          className="mt-auto pt-5"
          onClick={(event) => event.stopPropagation()}
          // Start loading the Personalization Modal when a visitor reaches for
          // these buttons, so "Personalize This Demo" usually opens instantly.
          onPointerEnter={() => void loadPersonalizationModal().catch(() => {})}
          onFocusCapture={() => void loadPersonalizationModal().catch(() => {})}
        >
          {hasLogo && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                event.preventDefault();
                openPersonalize({ source: demo, trigger: event.currentTarget });
              }}
              className="mb-3 w-full rounded-xl border border-amber-300/40 bg-amber-300/10 px-3 py-2 text-sm font-semibold text-amber-100 transition hover:bg-amber-300/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
            >
              Personalize this clip
            </button>
          )}
          <DemoTemplateActions
            onViewPrompt={(event) => {
              event.stopPropagation();
              openPrompt(demo, event.currentTarget)
            }}
            onPersonalize={(event) => {
              event.stopPropagation();
              event.preventDefault();
              openPersonalize({ source: demo, trigger: event.currentTarget });
            }}
            onCreateStyle={(event) => {
              event.stopPropagation();
              event.preventDefault();
              createStyleTriggerRef.current = event.currentTarget
              setShowCreatePicker(true);
            }}
          />
          {showCreatePicker && (
            <VideoCreateTargetPicker
              demo={demo}
              triggerElement={createStyleTriggerRef.current}
              onClose={handleCreatePickerClose}
            />
          )}
        </div>
      </div>
      </div>
    </Reveal>
  );
}
