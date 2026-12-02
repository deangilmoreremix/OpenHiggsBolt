'use client';
import { ReelCard, reelsForNiche, showPersonalizedNiche } from './PersonalizedReelsGallery';

/** Cards shown in an industry section; the rest open in the gallery. */
const MAX_CARDS = 3;

/**
 * "Personalized for businesses like yours": an industry section's own before/after reels, from the same data as the
 * personalized gallery. Renders nothing for an industry without reels.
 */
export default function PersonalizedForNiche({ nicheId, label }: { nicheId: string; label: string }) {
  const reels = reelsForNiche(nicheId);
  if (reels.length === 0) return null;
  return (
    <div className="mt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="text-lg font-bold text-white">Personalized for businesses like yours</h3>
        {reels.length > MAX_CARDS && (
          <button
            type="button"
            onClick={() => showPersonalizedNiche(nicheId)}
            className="text-sm font-semibold text-cyan-300 transition hover:text-cyan-200"
          >
            See all {reels.length} {label} videos →
          </button>
        )}
      </div>
      <div className="mt-5 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {reels.slice(0, MAX_CARDS).map((reel) => (
          <ReelCard key={reel.id} reel={reel} compact />
        ))}
      </div>
    </div>
  );
}
