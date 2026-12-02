'use client';
import { useState } from 'react';
import { ReelCard, reelsForNiche } from './PersonalizedReelsGallery';

/** Cards shown before "Show N more". */
const INITIAL_CARDS = 3;

/**
 * An industry's own before/after section: only that industry's personalized reels (from the same data as the
 * personalized gallery), kept apart from the industry's template demos, which follow in their own section.
 * Renders nothing for an industry without reels.
 */
export default function PersonalizedForNiche({ nicheId, label }: { nicheId: string; label: string }) {
  const [showAll, setShowAll] = useState(false);
  const reels = reelsForNiche(nicheId);
  if (reels.length === 0) return null;
  const shown = showAll ? reels : reels.slice(0, INITIAL_CARDS);
  return (
    <section id={`personalized-${nicheId}`} className="border-y border-white/10 bg-[#050608] py-20" aria-label={`${label}: before and after`}>
      <div className="mx-auto max-w-7xl px-6">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">{label} · Before &amp; after</p>
          <h2 className="mt-4 text-3xl font-black tracking-tight md:text-4xl">Personalized for businesses like yours</h2>
          <p className="mt-4 text-base leading-7 text-white/60">
            Each video starts as a template demo, then the slider reveals the same clip rebuilt around a sample business,
            followed by the full personalized video.
          </p>
        </div>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((reel) => (
            <ReelCard key={reel.id} reel={reel} compact />
          ))}
        </div>
        {!showAll && reels.length > INITIAL_CARDS && (
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="rounded-full border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-bold text-white transition hover:bg-white/[0.08]"
            >
              Show {reels.length - INITIAL_CARDS} more {label} videos
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
