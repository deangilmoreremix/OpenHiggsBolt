'use client';
import { useState } from 'react';
import LazyVideo from './LazyVideo';
import counts from '@/data/freeStyleCounts.json';
import looks from '@/data/captionLooks.json';
import designs from '@/data/designLooks.json';

type Look = { id: string; name: string; description?: string; groupLabel: string; video: string; poster: string; bestFor?: string; font?: string };
type Tab = 'captions' | 'scene' | 'transition';

const scenes = designs.filter((d) => d.group === 'scene');
const transitions = designs.filter((d) => d.group === 'transition');
const TABS: { id: Tab; label: string; count: number }[] = [
  { id: 'captions', label: 'Captions', count: looks.length },
  { id: 'scene', label: 'Scenes', count: scenes.length },
  { id: 'transition', label: 'Transitions', count: transitions.length },
];
/** Count tiles that open a gallery tab. */
const TILE_TAB: Record<string, Tab> = { captions: 'captions', scenes: 'scene', transitions: 'transition' };

const GROUPS = ['all', ...Array.from(new Set(looks.map((l) => l.group)))] as string[];
const groupLabel = (g: string) => (g === 'all' ? 'All' : looks.find((l) => l.group === g)?.groupLabel ?? g);
const INITIAL = 12;

function LookCard({ look }: { look: Look }) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
      <LazyVideo
        src={look.video}
        poster={look.poster}
        label={`${look.groupLabel === 'Scenes' ? 'Scene' : look.groupLabel === 'Transitions' ? 'Transition' : 'Caption look'} "${look.name}" over a sample clip`}
        className="aspect-video w-full"
        hoverPlay
        toggleOnClick
        keyboardToggle
      />
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-base font-bold text-white">{look.name}</h3>
          <span className="shrink-0 text-xs text-white/65">{look.groupLabel}</span>
        </div>
        {look.description ? <p className="mt-1 text-sm text-white/75">{look.description}</p> : null}
        {look.bestFor ? (
          <p className="mt-3 text-xs text-white/65">
            Best for {look.bestFor.toLowerCase()} · {look.font}
          </p>
        ) : null}
      </div>
    </article>
  );
}

/**
 * "Made free in your browser": how many styles the Personalization modal offers (counted from the app's own registries by
 * video/personalized-gallery `npm run count-catalog`), then the caption looks rendered by the app's own caption layer.
 * Rendering happens in the visitor's browser, so none of it needs an account, a server render or credits.
 */
export default function FreeStylesShowcase() {
  const [tab, setTab] = useState<Tab>('captions');
  const [group, setGroup] = useState('all');
  const [showAll, setShowAll] = useState(false);
  const openTab = (t: Tab) => {
    setTab(t);
    setGroup('all');
    setShowAll(false);
  };
  const designList = tab === 'scene' ? scenes : transitions;
  const designShown = showAll ? designList : designList.slice(0, INITIAL);
  const filtered = group === 'all' ? looks : looks.filter((l) => l.group === group);
  const shown = showAll || group !== 'all' ? filtered : filtered.slice(0, INITIAL);
  return (
    <section id="free-styles" className="border-y border-white/10 bg-[#050505] py-24">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">Made free in your browser</p>
          <h2 className="mt-4 text-4xl font-black tracking-tight md:text-5xl">Endless ways to make one video yours.</h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/70">
            Pick a layout, a photo style, a look, captions, scenes and animated designs in the Personalization modal. The video is
            rendered right in your browser, so there is no sign-up, no upload to a server and no render credits.
          </p>
        </div>

        <ul className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" aria-label="What you can mix">
          {counts.map((c) => {
            const target = TILE_TAB[c.id];
            const body = (
              <>
                <p className="text-4xl font-black text-white">{c.value}</p>
                <p className="mt-1 text-sm font-bold text-white/90">{c.label}</p>
                <p className="mt-1 text-xs leading-5 text-white/65">{c.note}</p>
              </>
            );
            return (
              <li key={c.id} className="rounded-2xl border border-white/10 bg-white/[0.03]">
                {target ? (
                  <button type="button" onClick={() => openTab(target)} className="block h-full w-full p-5 text-left transition hover:bg-white/[0.06]">
                    {body}
                  </button>
                ) : (
                  <div className="p-5">{body}</div>
                )}
              </li>
            );
          })}
        </ul>

        <div className="mt-16">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Style gallery">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => openTab(t.id)}
                className={`rounded-full border px-5 py-2 text-sm font-bold transition ${
                  tab === t.id ? 'border-cyan-300 bg-cyan-300/15 text-white' : 'border-white/15 bg-white/[0.04] text-white/70 hover:bg-white/[0.08]'
                }`}
              >
                {t.label} ({t.count})
              </button>
            ))}
          </div>

          {tab === 'captions' ? (
            <div role="tabpanel">
              <h3 className="mt-8 text-2xl font-black text-white">{looks.length} caption looks</h3>
              <p className="mt-2 max-w-2xl text-sm text-white/70">
                Each plays the same sentence over the same clip, so you can compare them. The &ldquo;Your brand&rdquo; looks use the
                business&apos;s own colours; here they show a sample brand.
              </p>
              <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Caption group">
                {GROUPS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={group === g}
                    onClick={() => {
                      setGroup(g);
                      setShowAll(false);
                    }}
                    className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
                      group === g ? 'border-cyan-300 bg-cyan-300/15 text-white' : 'border-white/15 bg-white/[0.04] text-white/70 hover:bg-white/[0.08]'
                    }`}
                  >
                    {groupLabel(g)}
                  </button>
                ))}
              </div>
              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {shown.map((l) => (
                  <LookCard key={l.id} look={l} />
                ))}
              </div>
              {group === 'all' && !showAll && filtered.length > INITIAL && (
                <div className="mt-10 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAll(true)}
                    className="rounded-full border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-bold text-white transition hover:bg-white/[0.08]"
                  >
                    Show all {filtered.length} caption looks
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div role="tabpanel">
              <h3 className="mt-8 text-2xl font-black text-white">
                {designList.length} {tab === 'scene' ? 'full-screen scenes' : 'transitions'}
              </h3>
              <p className="mt-2 max-w-2xl text-sm text-white/70">
                {tab === 'scene'
                  ? 'Each opens a video as an animated scene built from a sample brand\u2019s name, logo and colours, then cuts to the clip.'
                  : 'Each plays over the same sample clip, so you can compare how they cut in.'}
              </p>
              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {designShown.map((d) => (
                  <LookCard key={d.id} look={d} />
                ))}
              </div>
              {!showAll && designList.length > INITIAL && (
                <div className="mt-10 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAll(true)}
                    className="rounded-full border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-bold text-white transition hover:bg-white/[0.08]"
                  >
                    Show all {designList.length} {tab === 'scene' ? 'scenes' : 'transitions'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
