'use client';
import { useRef, useState } from 'react';
import SHOWCASE from '@/data/personalizationShowcase.json';
import Reveal from './Reveal';

// The hero film, one film per group of features, and a short recording of every feature in the Personalize window.
// Data and files come from scripts/personalization-showcase. Only the selected video is on the page, and it
// downloads when its play button is pressed.
const BASE = '/landing/personalization-showcase';
const COUNT = SHOWCASE.groups.reduce((n, g) => n + g.features.length, 0);
type Item = { title: string; summary: string; seconds: number; file: string };
const HERO: Item = {
  ...SHOWCASE.hero,
  summary: 'Find the business, bring in its brand, add voice and captions, edit on the video and export.',
  file: 'films/hero',
};
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function PersonalizationShowcaseSection() {
  const [group, setGroup] = useState(SHOWCASE.groups[0]);
  const [item, setItem] = useState(HERO);
  const stage = useRef<HTMLDivElement>(null);
  const picked = item !== HERO;
  const items: Item[] = [
    { title: `${group.title}: the film`, summary: group.summary, seconds: group.seconds, file: `films/${group.key}` },
    ...group.features.map((f) => ({ title: f.title, summary: f.summary, seconds: f.seconds, file: `clips/${f.key}` })),
  ];
  const pick = (next: Item) => {
    setItem(next);
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    stage.current?.scrollIntoView?.({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  };

  return (
    <section id="personalization-showcase" aria-labelledby="personalization-showcase-heading" className="relative px-4 py-24">
      <div className="mx-auto max-w-6xl">
        <Reveal className="mx-auto mb-12 max-w-3xl text-center">
          <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-cyan-300">The Personalize window</p>
          <h2 id="personalization-showcase-heading" className="text-3xl font-black text-white md:text-5xl">
            Any video, made for one business
          </h2>
          <p className="mt-5 text-lg text-white/70">
            Watch the film, then see {COUNT} features at work. Every feature clip is a real recording of the app, using a sample business.
          </p>
        </Reveal>

        <div ref={stage} className="mx-auto max-w-4xl">
          {/* eslint-disable-next-line jsx-a11y/media-has-caption -- the wording is on screen; there is no speech */}
          <video
            key={item.file}
            src={`${BASE}/${item.file}.mp4`}
            poster={`${BASE}/${item.file}.webp`}
            controls
            playsInline
            autoPlay={picked}
            preload="none"
            aria-label={item.title}
            className="aspect-video w-full rounded-2xl border border-white/10 bg-black shadow-2xl shadow-cyan-400/10"
          />
          <div className="mt-4" aria-live="polite">
            <h3 className="text-xl font-bold text-white">{item.title}</h3>
            <p className="mt-1 text-sm text-white/65">{item.summary}</p>
          </div>
        </div>

        <div role="group" aria-label="Feature groups" className="mt-10 flex flex-wrap justify-center gap-2">
          {SHOWCASE.groups.map((g) => (
            <button
              key={g.key}
              type="button"
              aria-pressed={g.key === group.key}
              onClick={() => setGroup(g)}
              className="min-h-[44px] rounded-full border border-white/15 px-4 text-sm font-semibold text-white/85 hover:border-cyan-300/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 aria-pressed:border-cyan-300 aria-pressed:bg-cyan-300/10 aria-pressed:text-white"
            >
              {g.title}
            </button>
          ))}
        </div>

        <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((v) => (
            <li key={v.file}>
              <button
                type="button"
                onClick={() => pick(v)}
                className="group h-full w-full overflow-hidden rounded-xl border border-white/10 bg-white/5 text-left transition-colors hover:border-cyan-300/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              >
                <span className="relative block aspect-video bg-black">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${BASE}/${v.file}.webp`} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
                  <span className="absolute bottom-1.5 right-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold text-white">{clock(v.seconds)}</span>
                </span>
                <span className="block px-3 pt-2 text-sm font-semibold text-white/90">{v.title}</span>
                <span className="block px-3 pb-3 pt-1 text-xs leading-relaxed text-white/60">{v.summary}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
