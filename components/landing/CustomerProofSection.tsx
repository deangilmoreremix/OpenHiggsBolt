'use client';
import Reveal from './Reveal';
import data from '@/data/customerProof.json';

type Story = { id: string; name: string; year: string | null; product: string; result: string; detail: string; quote: string; video: string | null; photo: string | null };
type Post = { id: string; image: string; width: number; height: number; alt: string };
type CaseStudy = { id: string; company: string; year: string; result: string; label: string; source: string; url: string; bars: { name: string; value: number }[] };
export type CustomerProof = { stories: Story[]; posts: Post[]; caseStudies: CaseStudy[] };

const byline = (s: Story) => [s.product, s.year].filter(Boolean).join(', ');

/** A story with a portrait: the video testimonial, framed like the page's other major videos. */
function VideoStory({ story: s }: { story: Story }) {
  return (
    <figure className="landing-frame flex h-full flex-col overflow-hidden bg-[#0b0712]">
      <div className="relative aspect-[16/10] overflow-hidden bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,0.28),transparent_55%),radial-gradient(circle_at_85%_90%,rgba(168,85,247,0.4),transparent_60%)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={s.photo!} alt="" loading="lazy" className="absolute inset-y-0 right-0 h-full w-3/5 object-cover object-[50%_20%] mix-blend-luminosity [mask-image:linear-gradient(90deg,transparent,black_45%)]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0712] via-[#0b0712]/0 to-transparent" />
        <p className="landing-gradient-text absolute bottom-3 left-7 max-w-[62%] text-4xl font-black leading-[1.05] tracking-tight md:text-5xl">{s.result}</p>
      </div>
      <div className="flex flex-1 flex-col p-7 pt-4">
        <p className="text-base leading-7 text-white/70">{s.detail}</p>
        <blockquote className="mt-4 text-lg font-semibold leading-8 text-white">&ldquo;{s.quote}&rdquo;</blockquote>
        <figcaption className="mt-auto flex flex-wrap items-center justify-between gap-4 pt-6">
          <span>
            <span className="block font-bold text-white">{s.name}</span>
            <span className="block text-sm text-white/60">{byline(s)}</span>
          </span>
          {s.video && (
            <a href={s.video} target="_blank" rel="noopener noreferrer" className="fx-shine inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-5 py-3 text-sm font-bold text-black transition hover:opacity-90">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
              Watch {s.name.split(' ')[0]}&rsquo;s video
            </a>
          )}
        </figcaption>
      </div>
    </figure>
  );
}

function TextStory({ story: s }: { story: Story }) {
  return (
    <figure className="landing-card flex h-full flex-col rounded-3xl p-7">
      <p className="landing-gradient-text text-3xl font-black leading-tight tracking-tight">{s.result}</p>
      <p className="mt-3 text-base leading-7 text-white/70">{s.detail}</p>
      <blockquote className="mt-4 text-base leading-7 text-white">&ldquo;{s.quote}&rdquo;</blockquote>
      <figcaption className="mt-auto pt-6">
        <span className="block font-bold text-white">{s.name}</span>
        <span className="block text-sm text-white/60">{byline(s)}</span>
        {s.video && (
          <a href={s.video} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-cyan-300 underline underline-offset-4 hover:text-cyan-200">
            Watch {s.name.split(' ')[0]}&rsquo;s video
          </a>
        )}
      </figcaption>
    </figure>
  );
}

function CaseStudyCard({ study: c }: { study: CaseStudy }) {
  const max = Math.max(...c.bars.map((b) => b.value));
  return (
    <article className="h-full rounded-2xl border border-purple-400/20 bg-white/[0.03] p-7">
      <p className="text-5xl font-black text-purple-300">{c.result}</p>
      <p className="mt-3 text-base leading-7 text-white/85">{c.label}</p>
      <dl className="mt-6 space-y-4">
        {c.bars.map((b, i) => (
          <div key={b.name}>
            <div className="flex justify-between text-sm">
              <dt className="text-white/70">{b.name}</dt>
              <dd className="font-bold text-white">{b.value}%</dd>
            </div>
            <div className="mt-2 h-2.5 rounded-full bg-white/10" aria-hidden="true">
              <div className={`h-full rounded-full ${i === 0 ? 'bg-gradient-to-r from-cyan-400 to-purple-500' : 'bg-white/35'}`} style={{ width: `${(b.value / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-6 text-sm text-white/60">
        {c.company}, {c.year}. Click-through rate.{' '}
        <a href={c.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-cyan-300 underline underline-offset-4 hover:text-cyan-200">Source: {c.source}</a>
      </p>
    </article>
  );
}

/**
 * Customer results, original posts and outside case studies. Only add a person to
 * customerProof.json once they have agreed to it; empty groups are not rendered.
 */
export default function CustomerProofSection({ proof = data as CustomerProof }: { proof?: CustomerProof }) {
  const { stories, posts, caseStudies } = proof;
  const hasCustomers = stories.length > 0 || posts.length > 0;
  const videoStories = stories.filter((s) => s.photo);
  const textStories = stories.filter((s) => !s.photo);

  return (
    <section id="proof" aria-labelledby="proof-heading" className="scroll-mt-24 border-y border-white/10 bg-[#030303] py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">{hasCustomers ? 'Customer results' : 'Case studies'}</p>
          <h2 id="proof-heading" className="mt-4 text-4xl font-black tracking-tight md:text-5xl">
            {hasCustomers ? 'They sold personalized video. Clients paid.' : 'What personalized video did in real campaigns.'}
          </h2>
          {hasCustomers && (
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/60">
              These customers used our earlier products, VideoRemix and SmartVideo. Each story shows the product they used.
            </p>
          )}
        </div>

        {videoStories.length > 0 && (
          <div className="mt-14 grid gap-8 md:grid-cols-2">
            {videoStories.map((s, i) => <Reveal key={s.id} delay={i * 80} className="h-full"><VideoStory story={s} /></Reveal>)}
          </div>
        )}
        {textStories.length > 0 && (
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {textStories.map((s, i) => <Reveal key={s.id} delay={i * 80} className="h-full"><TextStory story={s} /></Reveal>)}
          </div>
        )}

        {posts.length > 0 && (
          <div className="mt-20">
            <h3 className="text-center text-2xl font-black text-white md:text-3xl">Straight from our customer group</h3>
            <ul className="mt-8 gap-6 sm:columns-2 lg:columns-3">
              {posts.map((p) => (
                <li key={p.id} className="mb-6 break-inside-avoid overflow-hidden rounded-2xl border border-purple-400/30 bg-[#242526]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.image} width={p.width} height={p.height} alt={p.alt} loading="lazy" className="h-auto w-full" />
                </li>
              ))}
            </ul>
          </div>
        )}

        {hasCustomers && (
          <p className="mx-auto mt-8 max-w-3xl text-center text-sm leading-6 text-white/60">
            Results are what each customer reported at the time. They are not typical, and we do not promise you will earn the same.
          </p>
        )}

        {hasCustomers && <h3 className="mt-20 text-center text-2xl font-black text-white md:text-3xl">Why clients say yes to personalized video</h3>}
        <div className={`${hasCustomers ? 'mt-8' : 'mt-14'} grid gap-6 md:grid-cols-2`}>
          {caseStudies.map((c, i) => <Reveal key={c.id} delay={i * 80} className="h-full"><CaseStudyCard study={c} /></Reveal>)}
        </div>
        <p className="mt-6 text-center text-sm text-white/60">These companies are not SmartVideo customers.</p>
      </div>
    </section>
  );
}
