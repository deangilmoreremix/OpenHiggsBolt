'use client';
import { useState } from 'react';
import LazyVideo from './LazyVideo';
import reels from '@/data/personalizedReels.json';

type Reel = (typeof reels)[number];
type Shape = '16x9' | '9x16' | '1x1' | '4x5';

const SHAPE_LABEL: Record<Shape, string> = { '16x9': '16:9 · YouTube', '9x16': '9:16 · Reels & TikTok', '1x1': '1:1 · Feed post', '4x5': '4:5 · Feed portrait' };
const SHAPE_ASPECT: Record<Shape, string> = { '16x9': 'aspect-video', '9x16': 'aspect-[9/16]', '1x1': 'aspect-square', '4x5': 'aspect-[4/5]' };
// A data file from before shapes or industries existed has no `shapes` (16:9 only) or `niche` (a sample business).
const shapesOf = (r: Reel): string[] => ((r as { shapes?: string[] }).shapes ?? ['16x9']);
const nicheOf = (r: Reel): string | null => ((r as { niche?: string | null }).niche ?? null);
// Only the shapes every reel in the group has, so switching never leaves a card on a different shape
const shapesFor = (list: Reel[]) => (['16x9', '9x16', '1x1', '4x5'] as Shape[]).filter((sh) => list.every((r) => shapesOf(r).includes(sh)));

type Group = 'business' | 'industry';
const GROUP_LABEL: Record<Group, string> = { business: 'Sample businesses', industry: 'By industry' };
const NICHE_LABEL: Record<string, string> = {
  'beauty': 'Beauty', 'restaurants-food': 'Restaurants & food', 'real-estate': 'Real estate', 'education': 'Education', 'technology': 'Technology',
  'finance': 'Finance', 'entertainment-media': 'Entertainment & media', 'automotive': 'Automotive', 'travel-hospitality': 'Travel & hospitality',
  'sports-outdoors': 'Sports & outdoors', 'general-business': 'General business', 'viral-trending': 'Viral & trending', 'wellness-fitness': 'Wellness & fitness', 'ecommerce': 'Ecommerce',
};
const mediaPath = (reel: Reel, shape: Shape, ext: 'mp4' | 'jpg') =>
  shape === '16x9' ? (ext === 'mp4' ? reel.video : reel.poster) : `/landing/personalized/${shape}/${reel.id}.${ext}`;

const INITIAL = 9;

function ReelCard({ reel, shape }: { reel: Reel; shape: Shape }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
      <LazyVideo
        personalize={false}
        key={shape}
        src={mediaPath(reel, shape, 'mp4')}
        poster={mediaPath(reel, shape, 'jpg')}
        label={`Demo clip "${reel.demoClip}", then the same clip personalized for ${reel.business}`}
        className={`${SHAPE_ASPECT[shape]} w-full`}
        hoverPlay
        toggleOnClick
        keyboardToggle
        sound
      />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-base font-bold text-white">{reel.business}</h3>
          <span className="shrink-0 text-xs text-white/65">{nicheOf(reel) ? NICHE_LABEL[nicheOf(reel)!] ?? nicheOf(reel) : 'AI demo'}</span>
        </div>
        <p className="mt-1 text-sm text-white/70">{reel.headline}</p>
        <details className="group/features mt-4" data-reel-features>
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-semibold text-white/70 transition hover:bg-white/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300 [&::-webkit-details-marker]:hidden">
            <span>What made this video ({reel.features.length} features)</span>
            <svg className="h-4 w-4 shrink-0 transition-transform group-[[open]]/features:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Personalization features in this video">
            {reel.features.map((f) => (
              <li key={f} className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/70">
                {f}
              </li>
            ))}
          </ul>
        </details>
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
  const hasIndustry = reels.some((r) => nicheOf(r));
  const [group, setGroup] = useState<Group>('business');
  const groupReels = reels.filter((r) => (group === 'industry' ? nicheOf(r) : !nicheOf(r)));
  const SHAPES = shapesFor(groupReels);
  const [picked, setShape] = useState<Shape>('16x9');
  const shape: Shape = SHAPES.includes(picked) ? picked : '16x9';
  const tall = shape === '9x16' || shape === '4x5';
  const shown = showAll ? groupReels : groupReels.slice(0, INITIAL);
  return (
    <section id="personalized-for-every-business" className="border-y border-white/10 bg-[#030303] py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">Personalized for every business</p>
          <h2 className="mt-4 text-4xl font-black tracking-tight md:text-5xl">One demo. Every business made the star.</h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
            Each clip starts as a demo from our template library. SmartVideo GO then rebuilds it around one business — their logo,
            photos, colours, offer and contact details — with animated designs, opening and closing scenes, colour looks
            and captions that follow a voiceover over a music bed. Watch the comparison, then the full personalized video, and tap the speaker for sound.
          </p>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-white/40">
            Behind the scenes: website discovery finds a business&apos;s logo, photos and colours, the AI image editor cleans
            them up, and Full Body Recast can even swap the person on screen. Businesses shown are samples.
          </p>
        </div>

        {hasIndustry && (
          <div className="mt-10 flex flex-wrap justify-center gap-2" role="group" aria-label="Which videos">
            {(['business', 'industry'] as Group[]).map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={group === g}
                onClick={() => {
                  setGroup(g);
                  setShowAll(false);
                }}
                className={`rounded-full border px-5 py-2 text-sm font-bold transition ${
                  group === g ? 'border-white bg-white text-black' : 'border-white/15 bg-white/[0.04] text-white/80 hover:bg-white/[0.08]'
                }`}
              >
                {GROUP_LABEL[g]}
              </button>
            ))}
          </div>
        )}

        {SHAPES.length > 1 && (
          <div className="mt-10 flex flex-wrap justify-center gap-2" role="group" aria-label="Video shape">
            {SHAPES.map((sh) => (
              <button
                key={sh}
                type="button"
                aria-pressed={shape === sh}
                onClick={() => setShape(sh)}
                className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
                  shape === sh ? 'border-cyan-300 bg-cyan-300/15 text-white' : 'border-white/15 bg-white/[0.04] text-white/70 hover:bg-white/[0.08]'
                }`}
              >
                {SHAPE_LABEL[sh]}
              </button>
            ))}
          </div>
        )}

        <div className={`mt-8 grid items-start gap-6 ${tall ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
          {shown.map((reel) => (
            <ReelCard key={reel.id} reel={reel} shape={shape} />
          ))}
        </div>

        {!showAll && groupReels.length > INITIAL && (
          <div className="mt-10 text-center">
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="rounded-full border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-bold text-white transition hover:bg-white/[0.08]"
            >
              Show all {groupReels.length} personalized videos
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
