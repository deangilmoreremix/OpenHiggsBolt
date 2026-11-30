'use client';
import { useState } from 'react';
import LazyVideo from './LazyVideo';
import reels from '@/data/personalizedReels.json';

type Reel = (typeof reels)[number];

const INITIAL = 9;

const SOURCE_LABEL: Record<string, string> = {
  OpenHiggsBolt: 'SmartVideo GO demo',
  'remix-new-editor': 'SmartVideo demo',
};

function ReelCard({ reel }: { reel: Reel }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
      <LazyVideo
        src={reel.video}
        poster={reel.poster}
        label={`${SOURCE_LABEL[reel.sourceRepo] ?? 'Demo'} clip, then the same clip personalized for ${reel.business}`}
        className="aspect-video w-full"
        hoverPlay
        toggleOnClick
      />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-base font-bold text-white">{reel.business}</h3>
          <span className="shrink-0 text-xs text-white/40">{SOURCE_LABEL[reel.sourceRepo] ?? 'Demo'}</span>
        </div>
        <p className="mt-1 text-sm text-white/55">{reel.headline}</p>
        <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Personalization features in this video">
          {reel.features.map((f) => (
            <li key={f} className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/70">
              {f}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

/**
 * Before/after reels: each landing-page demo clip, then the same clip personalized for a sample business by the
 * app's own personalization renderer (rendered from video/personalized-gallery). The first cards show at once; the
 * rest on request. Videos load only near the viewport and LazyVideo caps how many play together.
 */
export default function PersonalizedReelsGallery() {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? reels : reels.slice(0, INITIAL);
  return (
    <section id="personalized-for-every-business" className="border-y border-white/10 bg-[#030303] py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">Personalized for every business</p>
          <h2 className="mt-4 text-4xl font-black tracking-tight md:text-5xl">One demo. Every business made the star.</h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
            Each clip starts as a demo from this page. SmartVideo GO then rebuilds it around one business — their logo,
            photos, colours, offer and contact details — with animated designs, opening and closing scenes, colour looks
            and captions. Slide to compare, then watch the full personalized video.
          </p>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-white/40">
            Behind the scenes: website discovery finds a business&apos;s logo, photos and colours, the AI image editor cleans
            them up, and Full Body Recast can even swap the person on screen. Businesses shown are samples.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((reel) => (
            <ReelCard key={reel.id} reel={reel} />
          ))}
        </div>

        {!showAll && reels.length > INITIAL && (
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
