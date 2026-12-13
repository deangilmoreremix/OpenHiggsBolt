'use client';
import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import Reveal from './Reveal';
import { useReducedMotion } from './useReducedMotion';
import {
  STUDIO_DEMOS,
  STUDIO_DEMO_CATEGORIES,
  STUDIO_TOUR,
  formatDemoLength,
  type StudioDemo,
} from '@/data/studioDemos';
import { DEMO_TO_DEEP_DIVE, STUDIO_DEEP_DIVES } from '@/data/studioDeepDives';
import { upgradeProductFor, type UpgradeProduct } from '@/data/upgradePricing';
import UpgradePricingModal from './UpgradePricingModal';
import OfferExitPopup from './OfferExitPopup';
import { formatUpgradePrice } from '@/data/upgradePricing';


type Tour = typeof STUDIO_TOUR;

/**
 * The full tour: one video with a highlight of every studio, plus chapter buttons that jump straight
 * to a category. The video loads nothing until play (preload="none"); a chapter button loads it,
 * seeks and plays.
 */
function TourBlock({ tour }: { tour: Tour }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(0);

  const chapterAt = useCallback(
    (t: number) => {
      let idx = 0;
      tour.chapters.forEach((c, i) => {
        if (t >= c.startSec - 0.25) idx = i;
      });
      return idx;
    },
    [tour.chapters],
  );

  const seek = useCallback((index: number) => {
    const v = videoRef.current;
    if (!v) return;
    const start = tour.chapters[index].startSec;
    const go = () => {
      v.currentTime = start;
      void v.play().catch(() => {});
    };
    setActive(index);
    if (v.readyState >= 1) go();
    else {
      v.addEventListener('loadedmetadata', go, { once: true });
      v.load();
    }
  }, [tour.chapters]);

  const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

  return (
    <Reveal className="mt-12">
      <div className="landing-card grid gap-8 rounded-3xl p-5 md:p-7 lg:grid-cols-[1.35fr_1fr] lg:items-center">
        <div className="landing-frame bg-black">
          <video
            ref={videoRef as RefObject<HTMLVideoElement>}
            className="aspect-video w-full bg-black"
            controls
            playsInline
            preload="none"
            poster={tour.posterSrc}
            aria-label="Full tour: every studio in one video"
            onTimeUpdate={(e) => {
              const idx = chapterAt(e.currentTarget.currentTime);
              setActive((prev) => (prev === idx ? prev : idx));
            }}
          >
            <source src={tour.videoSrc} type="video/mp4" />
          </video>
        </div>

        <div>
          <span className="glass-panel inline-block rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/90">
            Full tour · {fmt(tour.seconds)}
          </span>
          <h3 className="mt-4 text-3xl font-black tracking-tight text-white">Every studio, in under three minutes.</h3>
          <p className="mt-3 text-base leading-7 text-white/60">
            A fast walk through all {tour.studios} studios: what each one does and the moment it delivers a result.
            Jump to a chapter, or scroll down to watch a single studio in full.
          </p>

          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.3em] text-white/40">Chapters</p>
          <ol className="mt-3">
            {tour.chapters.map((chapter, i) => {
              const isActive = i === active;
              return (
                <li key={chapter.title} className="border-b border-white/10 last:border-0">
                  <button
                    type="button"
                    onClick={() => seek(i)}
                    aria-current={isActive ? 'true' : undefined}
                    className="group flex w-full items-center gap-3 py-3 text-left"
                  >
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-black ${
                        isActive ? 'bg-gradient-to-br from-cyan-400 to-purple-500 text-black' : 'bg-white/10 text-white/70 group-hover:bg-white/15'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className={`flex-1 text-sm font-semibold ${isActive ? 'text-white' : 'text-white/75 group-hover:text-white'}`}>
                      {chapter.title}
                      <span className="ml-2 font-normal text-white/40">{chapter.count} studios</span>
                    </span>
                    <span className="text-xs tabular-nums text-white/40">{fmt(chapter.startSec)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </Reveal>
  );
}

const ALL = 'All';

/**
 * "Studio demos": a short screen-recorded walkthrough for each studio, with a plain-language
 * explanation of what it does and the steps you take in it.
 *
 * Same visual language as the rest of the landing page (kicker + headline, filter chips with the
 * sliding highlight, `landing-card` surfaces, `Reveal`). Posters are lazy and videos use
 * preload="none", so the 30+ clips cost nothing until someone presses play.
 */
export default function StudioDemosSection({
  demos = STUDIO_DEMOS,
  sectionId = 'studio-demos',
  tour = STUDIO_TOUR,
  showIntro = true,
}: {
  demos?: readonly StudioDemo[];
  sectionId?: string;
  /** The combined tour video; pass null to hide it. */
  tour?: Tour | null;
  /** The "Studio demos / Watch every studio in action" heading and intro; pass false to start at "Pick a studio". */
  showIntro?: boolean;
}) {
  const reduced = useReducedMotion();
  const [category, setCategory] = useState<string>(ALL);
  const [selectedId, setSelectedId] = useState<string>(demos[0]?.id ?? '');
  const playerRef = useRef<HTMLDivElement>(null);
  const [pricing, setPricing] = useState<UpgradeProduct | null>(null);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    demos.forEach((d) => counts.set(d.category, (counts.get(d.category) ?? 0) + 1));
    return [
      { name: ALL, count: demos.length },
      ...STUDIO_DEMO_CATEGORIES.filter((c) => counts.has(c)).map((c) => ({ name: c as string, count: counts.get(c)! })),
    ];
  }, [demos]);

  const filtered = useMemo(
    () => (category === ALL ? demos : demos.filter((d) => d.category === category)),
    [category, demos],
  );

  // Keep the featured video inside the current filter.
  const selected = filtered.find((d) => d.id === selectedId) ?? filtered[0];

  const choose = useCallback(
    (id: string) => {
      setSelectedId(id);
      // Bring the player into view when picking a card below it.
      const el = playerRef.current;
      if (el && el.getBoundingClientRect().top < 0) {
        el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      }
    },
    [reduced],
  );

  if (!demos.length || !selected) return null;

  return (
    <section id={sectionId} className="border-y border-white/10 bg-[#030303] py-24">
      <div className="mx-auto max-w-7xl px-6">
        {showIntro && (
          <div className="mx-auto max-w-3xl text-center">
            <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">Studio demos</p>
            <h2 className="mt-4 text-4xl font-black tracking-tight md:text-5xl">Watch every studio in action.</h2>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
              Short walkthroughs of {demos.length} studios. Each one shows a real session from first click to finished result.
            </p>
            <p className="mx-auto mt-3 max-w-2xl text-lg leading-8 text-white/60">
              You also get a quick explanation of what the studio does and how to use it.
            </p>
          </div>
        )}

        {/* The whole platform in one video */}
        {tour && <TourBlock tour={tour} />}

        {/* One studio at a time */}
        <div className={`mx-auto max-w-3xl text-center ${showIntro ? 'mt-16' : ''}`}>
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">One studio at a time</p>
          {showIntro ? (
            <h3 className="mt-3 text-2xl font-black tracking-tight md:text-3xl">Pick a studio to watch it in full.</h3>
          ) : (
            <h2 className="mt-3 text-3xl font-black tracking-tight md:text-4xl">Pick a studio to watch it in full.</h2>
          )}
        </div>

        {/* Category filter */}
        <div className="mt-8 flex flex-wrap justify-center gap-2" role="group" aria-label="Filter studio demos by category">
          {categories.map(({ name, count }) => {
            const active = name === category;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setCategory(name)}
                aria-pressed={active}
                className={`relative rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                  active
                    ? 'border-transparent text-black'
                    : 'border-white/15 bg-white/[0.04] text-white/70 hover:bg-white/[0.08]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`${sectionId}-filter`}
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-cyan-400 to-purple-500"
                    transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 34 }}
                  />
                )}
                <span className="relative">
                  {name} <span className={active ? 'text-black/60' : 'text-white/40'}>{count}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Featured walkthrough */}
        <Reveal className="mt-10">
          <div ref={playerRef} className="landing-card grid gap-8 rounded-3xl p-5 md:p-7 lg:grid-cols-[1.35fr_1fr] lg:items-center">
            <div className="landing-frame bg-black">
              <video
                key={selected.id}
                className="aspect-video w-full bg-black"
                controls
                playsInline
                preload="none"
                poster={selected.posterSrc}
                aria-label={`${selected.name} walkthrough video`}
              >
                <source src={selected.videoSrc} type="video/mp4" />
              </video>
            </div>

            <div>
              <span className="glass-panel inline-block rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/90">
                {selected.category}
              </span>
              <h3 className="mt-4 text-3xl font-black tracking-tight text-white">{selected.name}</h3>
              <p className="mt-1 text-base font-semibold text-cyan-200">{selected.tagline}</p>
              <p className="mt-4 text-base leading-7 text-white/60">{selected.summary}</p>

              <p className="mt-6 text-xs font-semibold uppercase tracking-[0.3em] text-white/40">How it works</p>
              <ol className="mt-3">
                {selected.steps.map((step, i) => (
                  <li key={step} className="flex items-start gap-3 border-b border-white/10 py-3 last:border-0">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-cyan-400 to-purple-500 text-xs font-black text-black">
                      {i + 1}
                    </span>
                    <span className="pt-0.5 text-sm leading-6 text-white/75">{step}</span>
                  </li>
                ))}
              </ol>

              {(() => {
                const upgrade = upgradeProductFor(selected.id);
                if (!upgrade) return null;
                return (
                  <div data-testid="upgrade-cta" className="mt-6 rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-cyan-400/10 to-purple-500/10 p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-cyan-200">Upgrade</p>
                    <p className="mt-1 text-lg font-black text-white">{upgrade.name}</p>
                    <p className="mt-1 text-sm text-white/60">
                      {upgrade.options.map((o) => `${formatUpgradePrice(o.price)}${o.period ? ` ${o.period}` : ''}`).join(' or ')}
                    </p>
                    <button
                      type="button"
                      onClick={() => setPricing(upgrade)}
                      className="mt-4 inline-flex rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-6 py-3 text-sm font-bold text-black transition hover:opacity-90"
                    >
                      See every feature and buy
                    </button>
                  </div>
                );
              })()}

              <div className="mt-6">
                <Link
                  href={selected.href}
                  className="fx-shine inline-flex rounded-full bg-white px-6 py-3 text-sm font-bold text-black transition hover:bg-white/90"
                >
                  Open {selected.name}
                </Link>
                {(() => {
                  const dive = STUDIO_DEEP_DIVES.find((d) => d.id === (DEMO_TO_DEEP_DIVE[selected.id] ?? selected.id));
                  return dive ? (
                    <a
                      href={`#deep-dive-${dive.id}`}
                      className="ml-3 inline-flex rounded-full border border-white/20 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/10"
                    >
                      Watch the full deep dive{dive.seconds > 0 ? ` (${formatDemoLength(dive.seconds)})` : ''}
                    </a>
                  ) : null;
                })()}
              </div>
            </div>
          </div>
        </Reveal>

        {/* All walkthroughs */}
        <ul className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {filtered.map((demo, index) => {
            const isSelected = demo.id === selected.id;
            return (
              <Reveal as="li" key={demo.id} delay={Math.min(index, 8) * 60}>
                <button
                  type="button"
                  onClick={() => choose(demo.id)}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`fx-card-glow group flex h-full w-full flex-col overflow-hidden rounded-3xl border text-left transition duration-300 ${
                    isSelected
                      ? 'border-cyan-300/60 bg-white/[0.05]'
                      : 'border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="relative block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={demo.posterSrc}
                      alt={`${demo.name} walkthrough preview`}
                      loading="lazy"
                      decoding="async"
                      className="aspect-video w-full object-cover"
                    />
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/50 to-transparent" />
                    <span aria-hidden="true" className="absolute left-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur">
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current"><path d="M8 5v14l11-7z" /></svg>
                    </span>
                    {demo.seconds > 0 && (
                      <span className="glass-panel absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white/90">
                        {formatDemoLength(demo.seconds)}
                      </span>
                    )}
                  </span>
                  <span className="flex flex-1 flex-col p-4">
                    <span className="text-base font-bold leading-snug text-white">
                      {demo.name}
                      {upgradeProductFor(demo.id) && (
                        <span className="ml-2 rounded-full bg-cyan-400/15 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wider text-cyan-200">Upgrade</span>
                      )}
                    </span>
                    <span className="mt-1 line-clamp-2 text-sm leading-6 text-white/55">{demo.tagline}</span>
                  </span>
                </button>
              </Reveal>
            );
          })}
        </ul>

        <p className="mt-8 text-center text-xs text-white/40">
          Walkthroughs use sample prompts, names and data (agents, templates, brands and prompt libraries) and placeholder results.
          What you get depends on your own prompt, templates and the model you choose.
          Narration is an AI-generated voice.
        </p>
      </div>
      {upgradeProductFor(selected.id) && !pricing && <OfferExitPopup key={selected.id} product={upgradeProductFor(selected.id)!} />}
      {pricing && <UpgradePricingModal product={pricing} onClose={() => setPricing(null)} />}
    </section>
  );
}
