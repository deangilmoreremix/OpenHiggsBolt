'use client';
import Reveal from './Reveal';

// Nine sourced figures, each with its own clip in public/landing/personalized-stats/.
// Figures and sources match the stat clips; stat 10 (2025 vs 2026 comparison) is held back until its wording is settled.
const STATS = [
  { figure: '+6.5 pts', label: 'click-through lift: AI-personalized video ads vs generic video', source: 'MIT IDE / Harvard field study · 2025' },
  { figure: '+9.4 pts', label: 'click-through lift: personalized video ads vs personalized image ads', source: 'MIT IDE / Harvard field study · 2025' },
  { figure: '93%', label: 'of revenue leaders using video report positive results', source: 'Vidyard, Future of Revenue Report · April 2025' },
  { figure: '86%', label: 'of consumers are interested in personalized video', source: 'Idomoo, State of Video Technology · 2025' },
  { figure: '74%', label: 'of companies measure video ROI with engagement metrics', source: 'Wyzowl, State of Video Marketing (via HubSpot) · 2025' },
  { figure: '84%', label: 'of marketers admit running generic campaigns', source: 'Salesforce, State of Marketing · 2026 edition' },
  { figure: '78%', label: 'need more personalized content than they can produce', source: 'Salesforce, State of Marketing · 2026 edition' },
  { figure: '2.8×', label: 'more likely high performers use customer data for relevant experiences', source: 'Salesforce, State of Marketing · 2026 edition' },
  { figure: '67%', label: 'of non-users plan to start using video in 2026', source: 'Wyzowl, State of Video Marketing · 2026' },
];

export default function PersonalizedStatsSection() {
  return (
    <section aria-labelledby="personalized-stats-heading" className="relative px-4 py-24">
      <div className="mx-auto max-w-6xl">
        <Reveal className="mx-auto mb-14 max-w-3xl text-center">
          <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-purple-300">Why personalized video</p>
          <h2 id="personalized-stats-heading" className="text-3xl font-black text-white md:text-5xl">
            The numbers behind personalized video
          </h2>
          <p className="mt-5 text-lg text-white/70">
            Each clip shows one figure from a published survey or study. The source is printed under every clip.
          </p>
        </Reveal>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
          {STATS.map((stat, i) => (
            <Reveal key={stat.source + i} delay={(i % 3) * 80}>
              <figure className="overflow-hidden rounded-2xl border border-purple-400/20 bg-white/[0.03]">
                <video
                  src={`/landing/personalized-stats/${String(i + 1).padStart(2, '0')}.mp4`}
                  controls
                  playsInline
                  preload="metadata"
                  poster={`/landing/personalized-stats/${String(i + 1).padStart(2, '0')}.jpg`}
                  aria-label={`${stat.figure} ${stat.label}`}
                  className="aspect-video w-full bg-black"
                />
                <figcaption className="p-5">
                  <p className="text-3xl font-black text-purple-300">{stat.figure}</p>
                  <p className="mt-2 text-base text-white/85">{stat.label}</p>
                  <p className="mt-3 text-xs text-white/45">Source: {stat.source}</p>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
