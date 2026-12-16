'use client';
import { useEffect, useRef, useState } from 'react';
import LazyVideo from './LazyVideo';
import counts from '@/data/freeStyleCounts.json';
import looks from '@/data/captionLooks.json';
import designs from '@/data/designLooks.json';
import designClips from '@/data/designClips.json';
import libraryDesigns from '@/data/libraryDesigns.json';
import styleClips from '@/data/styleClips.json';
import soundClips from '@/data/soundClips.json';

type Look = {
  id: string;
  name: string;
  description?: string;
  group?: string;
  groupLabel: string;
  /** Missing for the library items that have no clip: they show their still poster. */
  video?: string;
  poster: string;
  bestFor?: string;
  font?: string;
  /** `standalone` items are full-frame: their clip plays on its own, without footage behind it. */
  mode?: string;
  /** Comes from the Timeline Editor's animation library. */
  library?: boolean;
};
type Tab = 'captions' | 'scene' | 'transition' | 'designs' | 'headlines' | 'logos' | 'looks' | 'photo' | 'layout' | 'shape' | 'sounds';
type Sound = { id: string; name: string; group: string; groupLabel: string; seconds: number; audio: string };

const GROUP_LABELS: Record<string, string> = {
  'animated-headline': 'Headlines',
  'logo-reveal': 'Logo reveals',
  'lower-third': 'Lower thirds',
  callout: 'Callouts & highlights',
  social: 'Social pop-ups',
  'talking-head': 'Talking-head overlays',
  'promo-cta': 'Promo & CTA',
  'visual-effect': 'Effects',
  'data-visualization': 'Charts',
  'motion-preset': 'Motion presets',
  background: 'Backgrounds',
  code: 'Code',
  'ui-mockup': 'App & UI',
  other: 'More',
  scene: 'Scenes',
  transition: 'Transitions',
};
const designGroupLabel = (g: string) => GROUP_LABELS[g] ?? g;
/** What a library card says it is: where it lives and, for the full-frame ones, that it plays without footage behind it. */
const libraryBadge = (look: Look) => `${look.groupLabel}${look.mode === 'standalone' ? ' · plays on its own' : ''}`;

// The Timeline Editor's own animations (src/data/libraryDesigns.json, generated in remix-new-editor by scripts/generate-library-designs.mjs),
// listed under the same groups as the registry designs. Each plays as a clip over the sample footage where one was rendered, else it is the
// library's still poster.
const libraryItems: Look[] = libraryDesigns.map((d) => ({ ...d, groupLabel: designGroupLabel(d.group), library: true }) as Look);
const scenes: Look[] = [...designs.filter((d) => d.group === 'scene'), ...libraryItems.filter((l) => l.group === 'scene')] as Look[];
const transitions: Look[] = [...designs.filter((d) => d.group === 'transition'), ...libraryItems.filter((l) => l.group === 'transition')] as Look[];
// Every animated design in one gallery: the registry's categories, then the library's, then the scenes and transitions.
const allDesigns: Look[] = [
  ...designClips.map((c) => ({ ...c, group: c.category, groupLabel: designGroupLabel(c.category) }) as Look),
  ...libraryItems.filter((l) => l.group !== 'scene' && l.group !== 'transition'),
  ...scenes,
  ...transitions,
];
// Animated headlines and logo reveals are also galleries of their own (their tiles and pills), not only filters of the designs gallery.
const TAB_GROUP: Partial<Record<Tab, string>> = { headlines: 'animated-headline', logos: 'logo-reveal' };
const designGroupIds = Object.keys(GROUP_LABELS).filter((g) => allDesigns.some((d) => d.group === g));

// The modal's colour looks, photo styles, layouts and video shapes, each rendered over the sample clip (public/landing/style-clips).
const styleItems = (g: string): Look[] => (styleClips as Look[]).filter((c) => c.group === g);
const STYLE_TABS: Partial<Record<Tab, { items: Look[]; noun: string; kind: string; intro: string }>> = {
  looks: { items: styleItems('looks'), noun: 'colour looks', kind: 'Colour look', intro: 'The same clip with each look applied, from warm and cinematic to black & white and film stocks.' },
  photo: { items: styleItems('photo'), noun: 'photo styles', kind: 'Photo style', intro: 'How a product or service photo sits on the video: floating card, polaroid, collage, split screen and more.' },
  layout: { items: styleItems('layout'), noun: 'layouts', kind: 'Layout', intro: 'Where the name, offer and call to action go: introduction, product, service, offer and branded ending.' },
  shape: { items: styleItems('shape'), noun: 'video shapes', kind: 'Video shape', intro: 'One personalization, four shapes: 16:9, 9:16, 1:1 and 4:5.' },
};
const sounds = soundClips as Sound[];
const SOUND_GROUPS = Array.from(new Set(sounds.map((s) => s.group)));
const soundGroupLabel = (g: string) => (g === 'all' ? 'All' : sounds.find((s) => s.group === g)?.groupLabel ?? g);

const TABS: { id: Tab; label: string; count: number }[] = [
  { id: 'captions', label: 'Captions', count: looks.length },
  { id: 'scene', label: 'Scenes', count: scenes.length },
  { id: 'transition', label: 'Transitions', count: transitions.length },
  { id: 'designs', label: 'Animated designs', count: allDesigns.length },
  { id: 'headlines', label: 'Animated headlines', count: allDesigns.filter((d) => d.group === 'animated-headline').length },
  { id: 'logos', label: 'Logo reveals', count: allDesigns.filter((d) => d.group === 'logo-reveal').length },
  { id: 'looks', label: 'Colour looks', count: STYLE_TABS.looks!.items.length },
  { id: 'photo', label: 'Photo styles', count: STYLE_TABS.photo!.items.length },
  { id: 'layout', label: 'Layouts', count: STYLE_TABS.layout!.items.length },
  { id: 'shape', label: 'Video shapes', count: STYLE_TABS.shape!.items.length },
  { id: 'sounds', label: 'Sound effects', count: sounds.length },
];
/** Count tiles that open a gallery tab (and, for some, a filtered view of it): [tab, group]. */
const TILE_TAB: Record<string, [Tab, string?]> = {
  captions: ['captions'],
  scenes: ['scene'],
  transitions: ['transition'],
  designs: ['designs'],
  headlines: ['headlines'],
  logos: ['logos'],
  looks: ['looks'],
  imageStyles: ['photo'],
  layouts: ['layout'],
  shapes: ['shape'],
};
/** The gallery behind a tile: its number is what the visitor will find when it opens. */
const galleryCount = (id: string): number | undefined => {
  const target = TILE_TAB[id];
  if (!target || target[0] === 'captions') return undefined;
  const [tab, group] = target;
  const style = STYLE_TABS[tab];
  if (style) return style.items.length;
  const list = tab === 'scene' ? scenes : tab === 'transition' ? transitions : allDesigns;
  const only = group ?? TAB_GROUP[tab];
  return only ? list.filter((d) => d.group === only).length : list.length;
};

const CAPTION_GROUPS = ['all', ...Array.from(new Set(looks.map((l) => l.group)))] as string[];
const groupLabel = (g: string) => (g === 'all' ? 'All' : looks.find((l) => l.group === g)?.groupLabel ?? designGroupLabel(g));
const INITIAL = 12;
// A filtered group up to this size shows in full; a bigger one (the library's charts, for instance) starts at INITIAL like the rest.
const GROUP_FULL_MAX = 40;

const kindOf = (look: Look, kind?: string) => kind ?? (look.group === 'scene' ? 'Scene' : look.group === 'transition' ? 'Transition' : look.group === undefined ? 'Caption look' : 'Design');

function LookCard({ look, kind: kindLabel }: { look: Look; kind?: string }) {
  const kind = kindOf(look, kindLabel);
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]" data-look={look.id}>
      {look.video ? (
        <LazyVideo
          src={look.video}
          poster={look.poster}
          label={`${kind} "${look.name}" ${look.mode === 'standalone' ? 'on its own' : 'over a sample clip'}`}
          className="aspect-video w-full"
          hoverPlay
          toggleOnClick
          keyboardToggle
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={look.poster} alt={`${kind} "${look.name}"`} loading="lazy" decoding="async" className="aspect-video w-full bg-black object-contain" />
      )}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-base font-bold text-white">{look.name}</h3>
          <span className="shrink-0 text-xs text-white/65">{look.groupLabel}</span>
        </div>
        {look.description ? <p className="mt-1 text-sm text-white/75">{look.description}</p> : null}
        {look.library ? <p className="mt-3 text-xs font-semibold text-cyan-300">{libraryBadge(look)}</p> : null}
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
  // One sound plays at a time; it stops when the visitor changes tab, group or sound, and when the section unmounts.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const stopSound = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    setPlayingId(null);
  };
  useEffect(() => () => audioRef.current?.pause(), []);
  const playSound = (sound: Sound) => {
    if (playingId === sound.id) {
      stopSound();
      return;
    }
    stopSound();
    const audio = new Audio(sound.audio);
    audioRef.current = audio;
    audio.addEventListener('ended', () => {
      if (audioRef.current === audio) stopSound();
    });
    setPlayingId(sound.id);
    // A play() rejected because another sound took over must not stop that newer sound.
    audio.play().catch(() => {
      if (audioRef.current === audio) stopSound();
    });
  };
  // Nothing is outlined until the visitor opens something: Captions shows at first, but no tile is picked.
  const [engaged, setEngaged] = useState(false);
  const openTab = (t: Tab, g = 'all') => {
    setEngaged(true);
    stopSound();
    setTab(t);
    setGroup(g);
    setShowAll(false);
  };
  const styleTab = STYLE_TABS[tab];
  const soundFiltered = group === 'all' ? sounds : sounds.filter((x) => x.group === group);
  const soundShown = showAll || group !== 'all' ? soundFiltered : soundFiltered.slice(0, INITIAL);
  const designList = tab === 'scene' ? scenes : tab === 'transition' ? transitions : allDesigns;
  const tabGroup = TAB_GROUP[tab];
  const designFiltered = tabGroup ? designList.filter((d) => d.group === tabGroup) : tab === 'designs' && group !== 'all' ? designList.filter((d) => d.group === group) : designList;
  const designShown = showAll || (tab === 'designs' && group !== 'all' && designFiltered.length <= GROUP_FULL_MAX) ? designFiltered : designFiltered.slice(0, INITIAL);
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

        <p className="mt-12 text-center text-sm font-semibold text-white/70">Tap a square to see everything inside.</p>
        <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" aria-label="What you can mix">
          {counts.map((c) => {
            const target = TILE_TAB[c.id];
            const body = (
              <>
                <p className="text-4xl font-black text-white">{galleryCount(c.id) ?? c.value}</p>
                <p className="mt-1 text-sm font-bold text-white/90">{c.label}</p>
                <p className="mt-1 text-xs leading-5 text-white/65">{c.note}</p>
              </>
            );
            return (
              <li key={c.id} className="rounded-2xl border border-white/10 bg-white/[0.03]">
                {target ? (
                  <button
                    type="button"
                    aria-pressed={engaged && tab === target[0] && group === (target[1] ?? 'all')}
                    onClick={() => openTab(target[0], target[1])}
                    className="group block h-full w-full rounded-2xl border border-transparent p-5 text-left transition hover:border-white/35 hover:bg-white/[0.06] aria-pressed:border-cyan-300 aria-pressed:bg-white/[0.06]"
                  >
                    {body}
                    <p className="mt-2.5 text-xs font-bold text-cyan-300" data-tile-cue>
                      See what&rsquo;s inside <span aria-hidden="true" className="inline-block transition group-hover:translate-x-1">&rarr;</span>
                    </p>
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
                {CAPTION_GROUPS.map((g) => (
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
          ) : styleTab ? (
            <div role="tabpanel">
              <h3 className="mt-8 text-2xl font-black text-white">
                {styleTab.items.length} {styleTab.noun}
              </h3>
              <p className="mt-2 max-w-2xl text-sm text-white/70">{styleTab.intro}</p>
              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {styleTab.items.map((l) => (
                  <LookCard key={l.id} look={l} kind={styleTab.kind} />
                ))}
              </div>
            </div>
          ) : tab === 'sounds' ? (
            <div role="tabpanel">
              <h3 className="mt-8 text-2xl font-black text-white">{sounds.length} sound effects</h3>
              <p className="mt-2 max-w-2xl text-sm text-white/70">Whooshes, risers and UI sounds you can mix into your video. Press play to hear each one.</p>
              <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Sound group">
                {['all', ...SOUND_GROUPS].map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={group === g}
                    data-group={g}
                    onClick={() => {
                      stopSound();
                      setGroup(g);
                      setShowAll(false);
                    }}
                    className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition ${
                      group === g ? 'border-cyan-300 bg-cyan-300/15 text-white' : 'border-white/15 bg-white/[0.04] text-white/70 hover:bg-white/[0.08]'
                    }`}
                  >
                    {soundGroupLabel(g)}
                  </button>
                ))}
              </div>
              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {soundShown.map((x) => (
                  <article key={x.id} className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/[0.03] p-4" data-look={x.id}>
                    <div>
                      <h3 className="text-base font-bold text-white">{x.name}</h3>
                      <p className="mt-1 text-xs text-white/65">
                        {x.groupLabel} · {x.seconds.toFixed(1)} s
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={`${playingId === x.id ? 'Stop' : 'Play'} ${x.name}`}
                      aria-pressed={playingId === x.id}
                      onClick={() => playSound(x)}
                      className="mt-4 rounded-full border border-white/15 bg-white/[0.04] px-5 py-2 text-sm font-bold text-white transition hover:bg-white/[0.08]"
                    >
                      {playingId === x.id ? 'Stop' : 'Play'}
                    </button>
                  </article>
                ))}
              </div>
              {soundShown.length < soundFiltered.length && (
                <div className="mt-10 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      stopSound();
                      setShowAll(true);
                    }}
                    className="rounded-full border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-bold text-white transition hover:bg-white/[0.08]"
                  >
                    Show all {soundFiltered.length} sound effects
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div role="tabpanel">
              <h3 className="mt-8 text-2xl font-black text-white">
                {designFiltered.length}{' '}
                {tab === 'scene' ? 'full-screen scenes' : tab === 'transition' ? 'transitions' : tab === 'headlines' ? 'animated headlines' : tab === 'logos' ? 'logo reveals' : 'animated designs'}
              </h3>
              <p className="mt-2 max-w-2xl text-sm text-white/70">
                {tab === 'scene'
                  ? 'Each opens a video as an animated scene built from a sample brand\u2019s name, logo and colours, then cuts to the clip.'
                  : tab === 'transition'
                    ? 'Each plays over the same sample clip, so you can compare how they cut in.'
                    : tab === 'headlines'
                      ? 'Kinetic, typed, glitch and brush-stroke text. Most play over the same sample clip; items marked \u201cplays on its own\u201d show the animation by itself.'
                      : tab === 'logos'
                        ? 'Your logo, animated in. Each plays over the same sample clip, so you can compare them.'
                        : 'Headlines, logo reveals, lower thirds, effects, charts, scenes and transitions. Most play over the same sample clip, so you can compare them; items marked \u201cplays on its own\u201d show the animation by itself.'}
              </p>
              {tab === 'designs' && (
                <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Design group">
                  {['all', ...designGroupIds].map((g) => (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={group === g}
                      data-group={g}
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
              )}
              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {designShown.map((d) => (
                  <LookCard key={d.id} look={d} />
                ))}
              </div>
              {designShown.length < designFiltered.length && (
                <div className="mt-10 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAll(true)}
                    className="rounded-full border border-white/15 bg-white/[0.04] px-6 py-3 text-sm font-bold text-white transition hover:bg-white/[0.08]"
                  >
                    Show all {designFiltered.length} {tab === 'scene' ? 'scenes' : tab === 'transition' ? 'transitions' : tab === 'headlines' ? 'headlines' : tab === 'logos' ? 'logo reveals' : 'designs'}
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
