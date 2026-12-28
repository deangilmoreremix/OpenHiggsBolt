'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import Reveal from './Reveal';
import { useReducedMotion } from './useReducedMotion';
import {
  DEEP_DIVE_FAMILIES,
  STUDIO_DEEP_DIVES,
  type StudioDeepDive,
} from '@/data/studioDeepDives';
import { formatDemoLength } from '@/data/studioDemos';
import { upgradeProductForDeepDive, type UpgradeProduct } from '@/data/upgradePricing';
import UpgradeCta from './UpgradeCta';
import UpgradePricingModal from './UpgradePricingModal';
import OfferExitPopup from './OfferExitPopup';

const ALL = 'All';
const HASH_PREFIX = '#deep-dive-';

const totalLabel = (items: readonly StudioDeepDive[]) => {
  const minutes = Math.round(items.reduce((sum, d) => sum + d.seconds, 0) / 60);
  return minutes > 0 ? `${minutes} minutes` : '';
};

/**
 * "Deep dives": for every studio, a full-length screen session that uses every control and explains it as it goes.
 * Same visual language as "Studio demos" (filter chips with the sliding highlight, landing-card player, poster grid).
 * Posters are lazy and the video uses preload="none", so nothing downloads until someone presses play.
 */
export default function StudioDeepDivesSection({
  dives = STUDIO_DEEP_DIVES,
  sectionId = 'deep-dives',
}: {
  dives?: readonly StudioDeepDive[];
  sectionId?: string;
}) {
  const reduced = useReducedMotion();
  const [family, setFamily] = useState<string>(ALL);
  const [selectedId, setSelectedId] = useState<string>(dives[0]?.id ?? '');
  const [pricing, setPricing] = useState<UpgradeProduct | null>(null);
  const playerRef = useRef<HTMLDivElement>(null);

  const families = useMemo(() => {
    const counts = new Map<string, number>();
    dives.forEach((d) => counts.set(d.family, (counts.get(d.family) ?? 0) + 1));
    return [
      { name: ALL, count: dives.length },
      ...DEEP_DIVE_FAMILIES.filter((f) => counts.has(f)).map((f) => ({ name: f as string, count: counts.get(f)! })),
    ];
  }, [dives]);

  const filtered = useMemo(
    () => (family === ALL ? dives : dives.filter((d) => d.family === family)),
    [family, dives],
  );
  const selected = filtered.find((d) => d.id === selectedId) ?? filtered[0];

  const choose = useCallback(
    (id: string) => {
      setSelectedId(id);
      const el = playerRef.current;
      if (el && el.getBoundingClientRect().top < 0) {
        el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      }
    },
    [reduced],
  );

  // A link like /#deep-dive-image (from a studio demo card) opens that studio's deep dive.
  useEffect(() => {
    const apply = () => {
      const hash = window.location.hash;
      if (!hash.startsWith(HASH_PREFIX)) return;
      const id = hash.slice(HASH_PREFIX.length);
      const target = dives.find((d) => d.id === id);
      if (!target) return;
      setFamily(ALL);
      setSelectedId(target.id);
      document.getElementById(sectionId)?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, [dives, reduced, sectionId]);

  if (!dives.length || !selected) return null;
  const total = totalLabel(dives);

  return (
    <section id={sectionId} className="border-b border-white/10 bg-[#050505] py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">Deep dives</p>
          <h2 className="mt-4 text-4xl font-black tracking-tight md:text-5xl">Every studio, start to finish.</h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
            {dives.length} full-length sessions{total ? `, about ${total} in all` : ''}. Each one is a real run through the studio: click, type, and open every menu.
          </p>
          <p className="mx-auto mt-3 max-w-2xl text-lg leading-8 text-white/60">
            You hear exactly what each control does, so you know what to expect before you start.
          </p>
          <Link
            href="/how-to-create"
            className="mt-6 inline-flex rounded-full border border-purple-400/60 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-purple-500/20"
          >
            Browse all how-to videos
          </Link>
        </div>

        {/* Family filter */}
        <div className="mt-8 flex flex-wrap justify-center gap-2" role="group" aria-label="Filter deep dives by group">
          {families.map(({ name, count }) => {
            const active = name === family;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setFamily(name)}
                aria-pressed={active}
                className={`relative rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                  active ? 'border-transparent text-black' : 'border-white/15 bg-white/[0.04] text-white/70 hover:bg-white/[0.08]'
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

        {/* Featured deep dive */}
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
                aria-label={`${selected.name} deep dive video`}
              >
                <source src={selected.videoSrc} type="video/mp4" />
              </video>
            </div>
            <div>
              <span className="glass-panel inline-block rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/90">
                {selected.family} · Studio {selected.index} of {dives.length}
              </span>
              <h3 className="mt-4 text-3xl font-black tracking-tight text-white">{selected.name}</h3>
              <p className="mt-1 text-base font-semibold text-cyan-200">{selected.tagline}</p>
              {selected.seconds > 0 && (
                <p className="mt-4 text-sm text-white/50">Deep dive · {formatDemoLength(selected.seconds)}</p>
              )}
              {(() => {
                const upgrade = upgradeProductForDeepDive(selected.id);
                return upgrade ? <UpgradeCta product={upgrade} onOpen={() => setPricing(upgrade)} /> : null;
              })()}

              <div className="mt-6">
                <Link
                  href={selected.href}
                  className="fx-shine inline-flex rounded-full bg-white px-6 py-3 text-sm font-bold text-black transition hover:bg-white/90"
                >
                  Open {selected.name}
                </Link>
              </div>
            </div>
          </div>
        </Reveal>

        {/* All deep dives */}
        <ul className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {filtered.map((dive, index) => {
            const isSelected = dive.id === selected.id;
            return (
              <Reveal as="li" key={dive.id} delay={Math.min(index, 8) * 60}>
                <button
                  type="button"
                  onClick={() => choose(dive.id)}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`fx-card-glow group flex h-full w-full flex-col overflow-hidden rounded-3xl border text-left transition duration-300 ${
                    isSelected ? 'border-cyan-300/60 bg-white/[0.05]' : 'border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="relative block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={dive.posterSrc}
                      alt={`${dive.name} deep dive preview`}
                      loading="lazy"
                      decoding="async"
                      className="aspect-video w-full object-cover"
                    />
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/50 to-transparent" />
                    <span aria-hidden="true" className="absolute left-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white backdrop-blur">
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current"><path d="M8 5v14l11-7z" /></svg>
                    </span>
                    {dive.seconds > 0 && (
                      <span className="glass-panel absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white/90">
                        {formatDemoLength(dive.seconds)}
                      </span>
                    )}
                  </span>
                  <span className="flex flex-1 flex-col p-4">
                    <span className="text-base font-bold leading-snug text-white">{dive.name}</span>
                    <span className="mt-1 line-clamp-2 text-sm leading-6 text-white/55">{dive.tagline}</span>
                  </span>
                </button>
              </Reveal>
            );
          })}
        </ul>

        <p className="mt-8 text-center text-xs text-white/40">
          Deep dives are recorded with sample prompts, names and data and placeholder results. Nothing is generated during the recording.
          Generating in the app uses your own MuAPI key. What you get depends on your own prompts and the model you pick.
        </p>
      </div>
      {(() => {
        const upgrade = upgradeProductForDeepDive(selected.id);
        return upgrade && !pricing ? <OfferExitPopup key={upgrade.id} product={upgrade} /> : null;
      })()}
      {pricing && <UpgradePricingModal product={pricing} onClose={() => setPricing(null)} />}
    </section>
  );
}
