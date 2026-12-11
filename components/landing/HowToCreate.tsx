'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { deepDivesByFamily, STUDIO_DEEP_DIVES, type StudioDeepDive } from '@/data/studioDeepDives';
import { formatDemoLength, STUDIO_DEMOS, STUDIO_DEMO_CATEGORIES, STUDIO_TOUR } from '@/data/studioDemos';
import { VSL } from '@/data/vsl';

const GROUPS = deepDivesByFamily();
const slug = (family: string) => family.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

/**
 * One deep dive: a poster that turns into the video when pressed, so every card cost only their (lazy) posters
 * until someone plays one. `autoPlay` is set only after a press, so the video starts straight away.
 */
type CardVideo = { id: string; name: string; tagline: string; href: string; cta: string; videoSrc: string; posterSrc: string; seconds: number; noun: string };

function VideoCard({ dive, openByDefault }: { dive: CardVideo; openByDefault: boolean }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (openByDefault) setPlaying(true);
  }, [openByDefault]);

  return (
    <li id={dive.id} className="scroll-mt-28">
      <article className="landing-card flex h-full flex-col rounded-3xl p-4">
        <div className="landing-frame relative bg-black">
          {playing ? (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <video
              className="block aspect-video w-full bg-black"
              controls
              autoPlay
              playsInline
              poster={dive.posterSrc}
              aria-label={`${dive.name} ${dive.noun} video`}
            >
              <source src={dive.videoSrc} type="video/mp4" />
            </video>
          ) : (
            <button
              type="button"
              onClick={() => setPlaying(true)}
              aria-label={`Play the ${dive.name} ${dive.noun} video`}
              className="group relative block w-full"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={dive.posterSrc}
                alt={`${dive.name} ${dive.noun} video preview`}
                loading="lazy"
                decoding="async"
                className="aspect-video w-full object-cover"
              />
              <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-black/25 transition group-hover:bg-black/10">
                <span className="grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-cyan-400 to-purple-500 shadow-xl shadow-purple-500/30 transition group-hover:scale-110">
                  <svg viewBox="0 0 24 24" className="ml-0.5 h-6 w-6 fill-black"><path d="M8 5v14l11-7z" /></svg>
                </span>
              </span>
              {dive.seconds > 0 && (
                <span className="glass-panel absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white/90">
                  {formatDemoLength(dive.seconds)}
                </span>
              )}
            </button>
          )}
        </div>
        <h3 className="mt-4 text-lg font-bold leading-snug text-white">{dive.name}</h3>
        <p className="mt-1 flex-1 text-sm leading-6 text-white/60">{dive.tagline}</p>
        <Link
          href={dive.href}
          className="mt-4 inline-flex w-fit rounded-full bg-white px-5 py-2 text-sm font-bold text-black transition hover:bg-white/90"
        >
          {dive.cta}
        </Link>
      </article>
    </li>
  );
}

const asCard = (d: StudioDeepDive): CardVideo => ({ ...d, cta: `Open ${d.name}`, noun: 'how-to' });
const START_HERE: CardVideo[] = [
  { id: 'tour', name: 'Studio tour', tagline: `Every studio in one video, with ${STUDIO_TOUR.studios} highlights in four chapters.`, href: '/studio', cta: 'Open studio', videoSrc: STUDIO_TOUR.videoSrc, posterSrc: STUDIO_TOUR.posterSrc, seconds: STUDIO_TOUR.seconds, noun: 'tour' },
  { id: 'overview', name: 'SmartVideo GO overview', tagline: 'The full walkthrough of what SmartVideo GO does and how the studios fit together.', href: '/studio', cta: 'Open studio', videoSrc: VSL.videoSrc, posterSrc: VSL.posterSrc, seconds: VSL.seconds, noun: 'overview' },
];
const QUICK_DEMOS = STUDIO_DEMO_CATEGORIES.map((category) => ({
  category,
  demos: STUDIO_DEMOS.filter((d) => d.category === category).map((d): CardVideo => ({ ...d, id: `demo-${d.id}`, cta: `Open ${d.name}`, noun: 'quick demo' })),
})).filter((g) => g.demos.length > 0);

/**
 * "How to create"
: every studio's full deep dive video, grouped by what you want to do. Linking to
 * /how-to-create#<studio id> scrolls to that studio's video and starts it.
 */
export default function HowToCreate() {
  const [target, setTarget] = useState<string | null>(null);

  const applyHash = useCallback(() => {
    const id = window.location.hash.replace(/^#/, '');
    if (!id || !(STUDIO_DEEP_DIVES.some((d) => d.id === id) || id === 'tour' || id === 'overview' || id.startsWith('demo-'))) return;
    setTarget(id);
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'center' }));
  }, []);
  useEffect(() => {
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, [applyHash]);

  const total = Math.round(STUDIO_DEEP_DIVES.reduce((sum, d) => sum + d.seconds, 0) / 60);

  return (
    <main className="relative min-h-screen overflow-x-clip bg-black text-white">
      <div
        className="absolute inset-0 -z-10"
        style={{ background: 'radial-gradient(circle at top,rgba(34,211,238,0.12),transparent 28%),radial-gradient(circle at 80% 10%,rgba(168,85,247,0.10),transparent 30%),#050505' }}
      />
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3">
          <Link href="/" className="text-sm font-bold text-white">SmartVideo GO</Link>
          <nav className="flex items-center gap-5 text-sm text-white/60" aria-label="How to create navigation">
            <Link href="/" className="transition hover:text-white">Home</Link>
            <Link href="/studio" className="rounded-full bg-white px-4 py-1.5 font-semibold text-black transition hover:bg-white/90">Open studio</Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 pb-8 pt-16 text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">How to create</p>
        <h1 className="mx-auto mt-4 max-w-3xl text-4xl font-black tracking-tight md:text-6xl">Learn every studio, start to finish.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
          {STUDIO_DEEP_DIVES.length} full-length how-to videos{total ? `, about ${total} minutes in all` : ''}. Each one is a real run through a studio.
          It uses every control and explains it, so you know what to expect before you start.
        </p>
        <p className="mx-auto mt-3 max-w-2xl text-lg leading-8 text-white/60">Results shown are sample content.</p>
        <nav aria-label="Jump to a group" className="mt-8 flex flex-wrap justify-center gap-2">
          <a href="#start-here" className="rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white/75 transition hover:bg-white/[0.08] hover:text-white">
            Start here <span className="text-white/40">{START_HERE.length}</span>
          </a>
          {GROUPS.map(({ family, dives }) => (
            <a
              key={family}
              href={`#${slug(family)}`}
              className="rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white/75 transition hover:bg-white/[0.08] hover:text-white"
            >
              {family} <span className="text-white/40">{dives.length}</span>
            </a>
          ))}
          <a href="#quick-demos" className="rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-sm font-semibold text-white/75 transition hover:bg-white/[0.08] hover:text-white">
            Quick demos <span className="text-white/40">{STUDIO_DEMOS.length}</span>
          </a>
        </nav>
      </section>

      <section id="start-here" aria-labelledby="start-here-title" className="mx-auto max-w-7xl scroll-mt-20 px-6 py-10">
        <h2 id="start-here-title" className="text-2xl font-black tracking-tight md:text-3xl">
          Start here <span className="text-base font-semibold text-white/40">{START_HERE.length} videos</span>
        </h2>
        <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {START_HERE.map((v) => <VideoCard key={v.id} dive={v} openByDefault={target === v.id} />)}
        </ul>
      </section>

      {GROUPS.map(({ family, dives }) => (
        <section key={family} id={slug(family)} aria-labelledby={`${slug(family)}-title`} className="mx-auto max-w-7xl scroll-mt-20 px-6 py-10">
          <h2 id={`${slug(family)}-title`} className="text-2xl font-black tracking-tight md:text-3xl">
            {family} <span className="text-base font-semibold text-white/40">{dives.length} videos</span>
          </h2>
          <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {dives.map((dive) => (
              <VideoCard key={dive.id} dive={asCard(dive)} openByDefault={target === dive.id} />
            ))}
          </ul>
        </section>
      ))}

      <section id="quick-demos" aria-labelledby="quick-demos-title" className="mx-auto max-w-7xl scroll-mt-20 px-6 py-10">
        <h2 id="quick-demos-title" className="text-2xl font-black tracking-tight md:text-3xl">
          Quick demos <span className="text-base font-semibold text-white/40">{STUDIO_DEMOS.length} videos, under a minute each</span>
        </h2>
        {QUICK_DEMOS.map(({ category, demos }) => (
          <div key={category}>
            <h3 className="mt-8 text-lg font-bold text-white/80">{category}</h3>
            <ul className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {demos.map((d) => <VideoCard key={d.id} dive={d} openByDefault={target === d.id} />)}
            </ul>
          </div>
        ))}
      </section>

      <footer className="mx-auto max-w-7xl px-6 py-12 text-center text-xs text-white/40">
        Videos use sample prompts and placeholder results. What you get depends on your own prompt and the model you choose.
      </footer>
    </main>
  );
}
