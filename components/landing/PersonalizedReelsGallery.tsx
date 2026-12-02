'use client';
import { useEffect, useRef, useState } from 'react';
import LazyVideo from './LazyVideo';
import { scrollToTarget, useLenis } from './fx/SmoothScroll';
import reels from '@/data/personalizedReels.json';
import { NICHE_CONTENT } from '@/data/nicheContent';

export type PersonalizedReel = (typeof reels)[number];

export const PERSONALIZED_GALLERY_ID = 'personalized-for-every-business';
/** Window event an industry section sends to open the gallery filtered to its industry (detail: niche id). */
export const PERSONALIZED_FILTER_EVENT = 'personalized-gallery:filter';

const INITIAL = 9;
/** Feature chips shown on a compact card before "+N more". */
const COMPACT_FEATURES = 4;

/** Industries that have at least one personalized reel, in the page's industry order. */
export const PERSONALIZED_NICHES = NICHE_CONTENT.filter((n) => reels.some((r) => r.niche === n.id));

export const reelsForNiche = (nicheId: string): PersonalizedReel[] => reels.filter((r) => r.niche === nicheId);

export function showPersonalizedNiche(nicheId: string) {
  window.dispatchEvent(new CustomEvent(PERSONALIZED_FILTER_EVENT, { detail: nicheId }));
}

export function ReelCard({ reel, compact = false }: { reel: PersonalizedReel; compact?: boolean }) {
  const features = compact ? reel.features.slice(0, COMPACT_FEATURES) : reel.features;
  const more = reel.features.length - features.length;
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
      <LazyVideo
        src={reel.video}
        poster={reel.poster}
        label={`Demo clip "${reel.demoClip}", then the same clip personalized for ${reel.business}`}
        className="aspect-video w-full"
        hoverPlay
        toggleOnClick
        keyboardToggle
      />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-base font-bold text-white">{reel.business}</h3>
          <span className="shrink-0 text-xs text-white/40">AI demo</span>
        </div>
        <p className="mt-1 text-sm text-white/55">{reel.headline}</p>
        <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Personalization features in this video">
          {features.map((f) => (
            <li key={f} className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/70">
              {f}
            </li>
          ))}
          {more > 0 && <li className="px-1 py-1 text-[11px] font-medium text-white/45">+{more} more</li>}
        </ul>
      </div>
    </article>
  );
}

const chipClass = (active: boolean) =>
  `rounded-full border px-4 py-2 text-sm font-semibold transition ${
    active ? 'border-cyan-300 bg-cyan-300 text-black' : 'border-white/15 bg-white/[0.04] text-white/75 hover:bg-white/[0.08]'
  }`;

/**
 * Before/after reels: each logo-free demo clip, then the same clip personalized for a sample business by the app's own
 * personalization renderer (rendered from video/personalized-gallery). Industry chips filter the reels; with "All" the
 * first cards show at once and the rest on request. Industry sections open it filtered through PERSONALIZED_FILTER_EVENT.
 * Videos load only near the viewport and LazyVideo caps how many play together.
 */
export default function PersonalizedReelsGallery() {
  const [niche, setNiche] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const lenis = useLenis();

  useEffect(() => {
    const onFilter = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      setNiche(PERSONALIZED_NICHES.some((n) => n.id === id) ? id : null);
      // The page's smooth scroller (Lenis) owns scrolling; scrollToTarget falls back to native scrolling without it.
      if (sectionRef.current) scrollToTarget(lenis, sectionRef.current);
    };
    window.addEventListener(PERSONALIZED_FILTER_EVENT, onFilter);
    return () => window.removeEventListener(PERSONALIZED_FILTER_EVENT, onFilter);
  }, [lenis]);

  const filtered = niche ? reelsForNiche(niche) : reels;
  const shown = niche || showAll ? filtered : filtered.slice(0, INITIAL);

  return (
    <section ref={sectionRef} id={PERSONALIZED_GALLERY_ID} className="scroll-mt-24 border-y border-white/10 bg-[#030303] py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">Personalized for every business</p>
          <h2 className="mt-4 text-4xl font-black tracking-tight md:text-5xl">One demo. Every business made the star.</h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
            Each clip starts as a demo from our template library. SmartVideo GO then rebuilds it around one business — their logo,
            photos, colours, offer and contact details — with animated designs, opening and closing scenes, colour looks
            and captions. Watch the comparison, then the full personalized video.
          </p>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-white/40">
            Behind the scenes: website discovery finds a business&apos;s logo, photos and colours, the AI image editor cleans
            them up, and Full Body Recast can even swap the person on screen. Businesses shown are samples.
          </p>
        </div>

        <div role="group" aria-label="Filter personalized videos by industry" className="mt-10 flex flex-wrap justify-center gap-2">
          <button type="button" aria-pressed={niche === null} onClick={() => setNiche(null)} className={chipClass(niche === null)}>
            All <span className="opacity-60">{reels.length}</span>
          </button>
          {PERSONALIZED_NICHES.map((n) => (
            <button key={n.id} type="button" aria-pressed={niche === n.id} onClick={() => setNiche(n.id)} className={chipClass(niche === n.id)}>
              {n.label} <span className="opacity-60">{reelsForNiche(n.id).length}</span>
            </button>
          ))}
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((reel) => (
            <ReelCard key={reel.id} reel={reel} />
          ))}
        </div>

        {!niche && !showAll && reels.length > INITIAL && (
          <div className="mt-10 text-center">
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="rounded-full border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-bold text-white transition hover:bg-white/[0.08]"
            >
              Show all {reels.length} personalized videos
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
