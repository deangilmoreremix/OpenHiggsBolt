'use client';
import { useState } from 'react';
import Link from 'next/link';
import { formatDemoLength } from '@/data/studioDemos';
import {
  WHITE_LABEL_BUY_URL,
  WHITE_LABEL_COST_NOTE,
  WHITE_LABEL_COMPARE,
  WHITE_LABEL_CTA,
  WHITE_LABEL_EARNINGS_NOTE,
  WHITE_LABEL_EXAMPLES,
  WHITE_LABEL_EXAMPLES_FOOTNOTE,
  WHITE_LABEL_FAQ,
  WHITE_LABEL_FILM,
  WHITE_LABEL_INCLUDES,
  WHITE_LABEL_MONEY_STEPS,
  WHITE_LABEL_NICHES,
  WHITE_LABEL_REEL,
  WHITE_LABEL_STUDIO_COUNT,
  WHITE_LABEL_STUDIO_GROUPS,
  WHITE_LABEL_NAME,
  WHITE_LABEL_PRICE_LABEL,
  WHITE_LABEL_ROADMAP,
  WHITE_LABEL_VIDEOS,
  WHITE_LABEL_WAYS,
  type WhiteLabelVideo,
} from '@/data/whiteLabel';

/** A poster that turns into the video when pressed, so nothing downloads until someone plays it. */
function VideoCard({ video, large = false, compact = false, badge }: { video: WhiteLabelVideo; large?: boolean; compact?: boolean; badge?: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <article className={`landing-card flex h-full flex-col rounded-3xl p-4 ${large ? 'md:p-5' : ''}`}>
      <div className="landing-frame relative bg-black">
        {playing ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video
            className={`block w-full bg-black ${video.square ? 'aspect-square' : 'aspect-video'}`}
            controls
            autoPlay
            playsInline
            poster={video.posterSrc}
            aria-label={`${video.name} video`}
          >
            <source src={video.videoSrc} type="video/mp4" />
          </video>
        ) : (
          <button type="button" onClick={() => setPlaying(true)} aria-label={`Play the ${video.name} video`} className="group relative block w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={video.posterSrc}
              alt={`${video.name} video preview`}
              loading={large ? 'eager' : 'lazy'}
              decoding="async"
              className={`w-full object-cover ${video.square ? 'aspect-square' : 'aspect-video'}`}
            />
            <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-black/25 transition group-hover:bg-black/10">
              <span className={`grid place-items-center rounded-full bg-gradient-to-br from-cyan-400 to-purple-500 shadow-xl shadow-purple-500/30 transition group-hover:scale-110 ${large ? 'h-20 w-20' : 'h-14 w-14'}`}>
                <svg viewBox="0 0 24 24" className={`ml-0.5 fill-black ${large ? 'h-9 w-9' : 'h-6 w-6'}`}><path d="M8 5v14l11-7z" /></svg>
              </span>
            </span>
            {video.seconds > 0 && (
              <span className="glass-panel absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white/90">
                {formatDemoLength(video.seconds)}
              </span>
            )}
          </button>
        )}
      </div>
      <h3 className={`mt-4 font-bold leading-snug text-white ${large ? 'text-xl md:text-2xl' : compact ? 'text-base' : 'text-lg'}`}>{video.name}{badge && <span className="ml-2 rounded-full border border-purple-300/40 px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-purple-200">{badge}</span>}</h3>
      {!compact && <p className="mt-1 flex-1 text-sm leading-6 text-white/60">{video.tagline}</p>}
    </article>
  );
}

function BuyButton({ label = `${WHITE_LABEL_CTA} — ${WHITE_LABEL_PRICE_LABEL}`, id }: { label?: string; id?: string }) {
  return (
    <a
      id={id}
      href={WHITE_LABEL_BUY_URL}
      className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-7 py-3 text-base font-black text-black shadow-xl shadow-purple-500/20 transition hover:brightness-110"
    >
      {label}
    </a>
  );
}

const SECTION = 'mx-auto max-w-7xl scroll-mt-20 px-6 py-12';
const H2 = 'text-2xl font-black tracking-tight md:text-3xl';

/**
 * The public White Label page: the film, what is included, how it earns, the proof videos, the roadmap and
 * the purchase link. Every figure and claim comes from `src/data/whiteLabel.ts`.
 */
export default function WhiteLabelPage() {
  return (
    <main className="relative min-h-screen overflow-x-clip bg-black text-white">
      <div
        className="absolute inset-0 -z-10"
        style={{ background: 'radial-gradient(circle at top,rgba(34,211,238,0.12),transparent 28%),radial-gradient(circle at 80% 10%,rgba(168,85,247,0.10),transparent 30%),#050505' }}
      />
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-3">
          <Link href="/" className="text-sm font-bold text-white">SmartVideo GO</Link>
          <nav className="flex items-center gap-5 text-sm text-white/60" aria-label="White label navigation">
            <Link href="/" className="hidden transition hover:text-white sm:inline">Home</Link>
            <a href="#studios" className="hidden transition hover:text-white sm:inline">Studios</a>
            <a href="#see-it-work" className="hidden transition hover:text-white sm:inline">Videos</a>
            <a href="#faq" className="hidden transition hover:text-white sm:inline">FAQ</a>
            <a href={WHITE_LABEL_BUY_URL} className="rounded-full bg-white px-4 py-1.5 font-semibold text-black transition hover:bg-white/90">Buy {WHITE_LABEL_PRICE_LABEL}</a>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 pb-8 pt-14 text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">White Label Business Edition</p>
        <h1 className="mx-auto mt-4 max-w-4xl text-4xl font-black tracking-tight md:text-6xl">Your name on it. Your own AI video business.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
          Put your brand on SmartVideo GO and sell it: software access, video services for local businesses, or both.
        </p>
        <div className="mt-8 flex flex-col items-center gap-3">
          <p className="text-6xl font-black text-cyan-300 md:text-7xl">{WHITE_LABEL_PRICE_LABEL}</p>
          <BuyButton id="buy-hero" />
          <p className="text-xs text-white/40">{WHITE_LABEL_COST_NOTE}</p>
        </div>
      </section>

      <section aria-label="The White Label film" className="mx-auto max-w-5xl px-6 pb-6">
        <VideoCard video={WHITE_LABEL_FILM} large />
      </section>

      <section id="included" aria-labelledby="included-title" className={SECTION}>
        <h2 id="included-title" className={H2}>What you get</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {WHITE_LABEL_INCLUDES.map((item) => (
            <li key={item.title} className="landing-card flex gap-4 rounded-3xl p-5">
              <span aria-hidden="true" className="mt-0.5 grid h-8 w-8 flex-shrink-0 place-items-center rounded-full bg-cyan-400/15 text-cyan-300">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 12l5 5 9-10" /></svg>
              </span>
              <span>
                <span className="block text-lg font-bold text-white">{item.title}</span>
                <span className="mt-1 block text-sm leading-6 text-white/60">{item.body}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-white/40">{WHITE_LABEL_COST_NOTE}</p>
      </section>

      <section id="earn" aria-labelledby="earn-title" className={SECTION}>
        <h2 id="earn-title" className={H2}>Three ways to earn</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {WHITE_LABEL_WAYS.map((w, i) => (
            <li key={w.title} className="landing-card rounded-3xl p-5">
              <span className="text-4xl font-black text-cyan-300">{i + 1}</span>
              <span className="mt-2 block text-lg font-bold text-white">{w.title}</span>
              <span className="mt-1 block text-sm leading-6 text-white/60">{w.body}</span>
            </li>
          ))}
        </ol>

        <h3 className="mt-10 text-lg font-bold text-white/80">What it could look like</h3>
        <ul className="mt-4 grid gap-4 md:grid-cols-3">
          {WHITE_LABEL_EXAMPLES.map((e) => (
            <li key={e.tag} className="landing-card rounded-3xl p-5 text-center">
              <span className="block text-xs font-semibold uppercase tracking-widest text-cyan-300">{e.tag}</span>
              <span className="mt-2 block text-5xl font-black text-white">{e.amount}</span>
              <span className="mt-1 block text-sm font-semibold text-white/60">gross revenue per year</span>
              <span className="mt-3 block text-sm leading-6 text-white/60">{e.math}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm font-semibold text-amber-300">{WHITE_LABEL_EARNINGS_NOTE}</p>
        <p className="mt-1 text-sm leading-6 text-white/50">{WHITE_LABEL_EXAMPLES_FOOTNOTE}</p>

        <h3 className="mt-10 text-lg font-bold text-white/80">How you make money</h3>
        <ol className="mt-4 grid gap-4 md:grid-cols-4">
          {WHITE_LABEL_MONEY_STEPS.map((m, i) => (
            <li key={m.title} className="landing-card rounded-3xl p-5">
              <span className="text-3xl font-black text-cyan-300">{i + 1}</span>
              <span className="mt-2 block text-base font-bold text-white">{m.title}</span>
              <span className="mt-1 block text-sm leading-6 text-white/60">{m.body}</span>
            </li>
          ))}
        </ol>

        <h3 className="mt-10 text-lg font-bold text-white/80">Build it yourself, or start with the platform</h3>
        <div className="mt-4 overflow-x-auto rounded-3xl border border-white/10">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-white/5 text-xs uppercase tracking-widest text-white/50">
              <tr><th className="px-4 py-3">What you need</th><th className="px-4 py-3">Building it yourself</th><th className="px-4 py-3 text-cyan-300">White Label {WHITE_LABEL_PRICE_LABEL}</th></tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {WHITE_LABEL_COMPARE.map((r) => (
                <tr key={r.need}><td className="px-4 py-3 font-semibold text-white">{r.need}</td><td className="px-4 py-3 text-white/60">{r.diy}</td><td className="px-4 py-3 text-white">{r.wl}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-sm text-white/50">{WHITE_LABEL_COST_NOTE}</p>
      </section>

      <section id="studios" aria-labelledby="studios-title" className={SECTION}>
        <h2 id="studios-title" className={H2}>
          Every studio you get <span className="text-base font-semibold text-white/40">{WHITE_LABEL_STUDIO_COUNT} studios</span>
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">Listed in the order you make a video. Press a preview to watch that studio's walkthrough. Results shown in the walkthroughs are sample content.</p>
        {WHITE_LABEL_STUDIO_GROUPS.map((g) => (
          <div key={g.id} className="mt-8">
            <h3 className="text-lg font-bold text-cyan-300">{g.label} <span className="text-sm font-normal text-white/40">{g.hint}</span></h3>
            <ul className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {g.studios.map((st) => (
                <li key={st.id} id={`studio-${st.id}`} className="scroll-mt-28">
                  {st.video ? (
                    <VideoCard video={st.video} badge={st.badge} />
                  ) : (
                    <article className="landing-card flex h-full flex-col rounded-3xl p-5">
                      <h3 className="text-lg font-bold text-white">{st.label}{st.badge && <span className="ml-2 rounded-full border border-purple-300/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-purple-200">{st.badge}</span>}</h3>
                      <p className="mt-1 text-sm leading-6 text-white/60">{st.description}</p>
                    </article>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p className="mt-6 text-sm text-white/50">Every studio and tool above is included in the {WHITE_LABEL_PRICE_LABEL}, including GO-Viral, Video Outreach, SmartWarmupAI and SmartAgentSDR.</p>
      </section>

      <section id="made-in-go-ai-studio" aria-labelledby="made-title" className={SECTION}>
        <h2 id="made-title" className={H2}>Made in GO AI Studio</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">Clips generated in GO AI Studio, from a text prompt or a single image.</p>
        <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {WHITE_LABEL_REEL.map((v) => (<li key={v.id}><VideoCard video={v} /></li>))}
        </ul>
        <h2 id="niches-title" className={`${H2} mt-14`}>One platform, every kind of business</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">The same process gives each client a different result.</p>
        <ul className="mt-6 grid grid-cols-2 gap-5 md:grid-cols-4">
          {WHITE_LABEL_NICHES.map((v) => (<li key={v.id}><VideoCard video={v} compact /></li>))}
        </ul>
      </section>

      <section id="see-it-work" aria-labelledby="see-it-work-title" className={SECTION}>
        <h2 id="see-it-work-title" className={H2}>
          See it work <span className="text-base font-semibold text-white/40">{WHITE_LABEL_VIDEOS.length} videos</span>
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">Recorded from the app. Results shown in the studio walkthroughs are sample content.</p>
        <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {WHITE_LABEL_VIDEOS.map((v) => (
            <li key={v.id} id={v.id} className="scroll-mt-28"><VideoCard video={v} /></li>
          ))}
        </ul>
        <p className="mt-8 text-sm text-white/60">
          Want every studio in detail? See the <Link href="/how-to-create" className="font-semibold text-cyan-300 underline underline-offset-2">how-to videos</Link> and
          the <Link href="/studios" className="font-semibold text-cyan-300 underline underline-offset-2">studio guides</Link>.
        </p>
      </section>

      <section id="roadmap" aria-labelledby="roadmap-title" className={SECTION}>
        <h2 id="roadmap-title" className={H2}>Your launch roadmap</h2>
        <ol className="mt-6 grid gap-3 md:grid-cols-2">
          {WHITE_LABEL_ROADMAP.map((step, i) => (
            <li key={step} className="landing-card flex items-center gap-4 rounded-2xl px-5 py-4">
              <span className="text-2xl font-black text-cyan-300">{i + 1}</span>
              <span className="text-base font-semibold text-white">{step}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm font-semibold text-cyan-300">One niche. One offer. One customer at a time.</p>
      </section>

      <section id="faq" aria-labelledby="faq-title" className={SECTION}>
        <h2 id="faq-title" className={H2}>Questions</h2>
        <div className="mt-6 divide-y divide-white/10 rounded-3xl border border-white/10">
          {WHITE_LABEL_FAQ.map((item) => (
            <details key={item.q} className="group px-5 py-4">
              <summary className="cursor-pointer list-none text-base font-bold text-white">{item.q}</summary>
              <p className="mt-2 text-sm leading-6 text-white/60">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="buy-title" className="mx-auto max-w-3xl px-6 pb-20 pt-8 text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">{WHITE_LABEL_NAME}</p>
        <h2 id="buy-title" className="mt-3 text-3xl font-black md:text-5xl">Your brand. Your AI platform. Your business.</h2>
        <p className="mt-4 text-5xl font-black text-cyan-300">{WHITE_LABEL_PRICE_LABEL}</p>
        <div className="mt-6"><BuyButton id="buy-footer" /></div>
        <p className="mt-3 text-xs text-white/40">{WHITE_LABEL_COST_NOTE}</p>
      </section>
    </main>
  );
}
