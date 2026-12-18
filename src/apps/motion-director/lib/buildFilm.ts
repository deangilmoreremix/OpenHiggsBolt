/**
 * Approved director plan → editable Motion Studio project.
 *
 * Builds the same structure as the Ink Press template / demo project: a Shots
 * track (recipe shots and title cards back to back), a Captions track, a
 * Transitions track (flash cuts on the scene changes the plan asked for), the
 * paper background, an SFX track (a whoosh on each cut, an impact on flash
 * cuts), and an optional music track. Every clip is an ordinary
 * card with props, so the whole film stays editable in the Workbench.
 */
import { CARDS } from '../cards/registry';
import { SFX_PEAKS } from '../demosrc/_generated/sfxPeaks';
import { CARD_FPS, type CardDef } from '../cards/types';
import type { AspectRatio } from '../projectContract';
import type { MotionPresetId } from './motionPreset';
import { t } from '../i18n';
import type { BrandInput } from '../demosrc/_fixtures/Brand';
import { uid, type ClipData, type ProjectData, type TrackData } from '../types';
import { motionCardId, resolveMotionTemplate } from '@/data/motionRecipeCatalog';
import { isProductTextureShot } from './productShots';
import { BRAND_SCENES, isBrandScene, type DirectorPlan, type SceneTransition } from './directorPlan';
import { seamFrames, type SeamKind } from './seams';
import { SHOT_FACTS } from '../demosrc/_generated/shotFacts';
import { SHOT_HITS, type ShotHitKind } from '../demosrc/_generated/shotHits';
import { luma } from './palette';
import { footageCamera, isFootage } from './footage';

export interface FilmCapture {
  /** Captured page URLs (1920 CSS px wide, 2x). */
  screens: string[];
  /** Captured element crops (cards). */
  crops: string[];
  /** The site's name, shown on the inset pictures. */
  title?: string;
  /** The site's own pictures from the asset finder, best first; they also lead `crops`. */
  assets?: Array<{ url: string; category: string; alt: string }>;
  /** Where the page's sections start (CSS px from the top of `screens[0]`) and its height; the insets show them one by one. */
  sections?: number[];
  pageH?: number;
  /** The exact crop of each captured card (crop i is the picture of layout card i), kept apart from the film's mixed picture list. */
  cardCrops?: string[];
  /** The page with its cards hidden. */
  emptyPlate?: string | null;
  /** The customer's page geometry in the sample layout's shape (lib/customerLayout); only set when the page had enough real cards. */
  liveLayout?: unknown;
  /** The structured document DocumentTypewriterReveal types out (lib/documentContent), from the site's words or the person's text. */
  document?: unknown;
  /** Section headings, best effort in page order, used as the inset labels. */
  sectionNames?: string[];
  /** The site's menu entries and calls to action: the nodes of the hub and the closing line. */
  nav?: string[];
  ctas?: string[];
  /** The site's address as typed (host and path). */
  address?: string;
  /** The pictures chosen for each scene (lib/assignPictures), by scene index; when present they replace the rotation. */
  scenes?: Array<{ screens: string[]; crops: string[] } | undefined>;
}

/** A video the user attached; it plays as its own scene before the closing card. */
export interface FilmVideo {
  url: string;
  name: string;
  /** Probed length in seconds, when known. */
  durationSec?: number;
}

export interface FilmMusic {
  url: string;
  name: string;
  /** Beat times (seconds) used to snap scene changes; empty = no snapping. */
  beats?: number[];
  /** First beat of each bar and the kick hits: a cut prefers these to a plain beat (the drum map from lib/beatSync). */
  downbeats?: number[];
  kicks?: number[];
}

const FPS = 30;
/** Recipes that read the page's geometry (their layout comes from the capture, not the sample site). Grows as each is repaired and proven. */
/** Recipes whose geometry was retargeted onto a customer's page, and the part of the layout each one reads. */
export const LAYOUT_NEEDS: Readonly<Record<string, 'projects.cards' | 'detail.rows' | 'papers.cards5'>> = {
  SpotlightHeroCard: 'projects.cards',
  DeckDealFlyin: 'projects.cards',
  RowEmbed: 'detail.rows',
  CrashZoomReal: 'projects.cards',
  CrashImpactReal: 'projects.cards',
  MultiplaneReal: 'projects.cards',
  TypeAndFilter: 'projects.cards',
  FreezeAnnotateReal: 'projects.cards',
  WhipBrakeReal: 'projects.cards',
  OutroGroupPhotoLaunch: 'projects.cards',
  ListStackPress: 'papers.cards5',
  JumpCutPunchIn: 'projects.cards',
};
export const LAYOUT_RECIPES: ReadonlySet<string> = new Set(Object.keys(LAYOUT_NEEDS));
/**
 * Recipes that read the page's geometry but are NOT retargeted onto a customer's page, with why. They play as the sample demo
 * (plus the framed inset of the site) instead of drawing the customer's pictures in the sample's boxes.
 *  - DocumentTypewriterReveal: its technique is typing out a document's text blocks (headings, list items, two side rails and a list
 *    of earlier issues). A capture has page rectangles, not that text structure, so the blocks cannot be mapped without inventing them.
 */
export const GEOMETRY_UNMAPPED: Readonly<Record<string, string>> = {
  DocumentTypewriterReveal: 'its document layout (text blocks, side rails, issue list) is not part of a page capture: it is fed a structured document (lib/documentContent) made from the site\'s words or the person\'s text instead, and refused when there is too little text',
};
/** The layout is handed to a recipe only when the capture really contains what that recipe reads. */
const layoutFits = (stem: string, layout: unknown) => {
  const source = (layout as { source?: { mapped?: string[] } } | undefined)?.source;
  return !source || Boolean(source.mapped?.includes(LAYOUT_NEEDS[stem])); // no `source` = the sample's own layout
};
const SEAM_LABEL: Record<SeamKind, string> = { flash: 'Push-in flash', whip: 'Whip-pan', window: 'Through the window', wipe: 'Wipe', barn: 'Barn door', push: 'Bottom push', iris: 'Iris', ink: 'Ink bleed', portal: 'Portal', line: 'Line carry', dip: 'Dip', leak: 'Light leak', glitch: 'Glitch' };
/** Sound effects served from public/ (the ShotCraft SFX library: real-object and film-vocabulary sounds only, sound-design S1). */
/**
 * The sound of a scene change, by the seam's style (sound-design 4.2, anti-machine-gun): each style has two
 * similar but different samples that alternate, so the film never repeats one whoosh at every cut. None is
 * one of the library's byte-identical pairs (sound-design 3: swoosh-quick = sweep-fast-small, …).
 */
const SEAM_SOUNDS: Record<string, readonly [string, string]> = {
  cut: ['transition/swoosh-quick', 'transition/air-woosh-quick'],
  whip: ['transition/whoosh-fast', 'transition/sweep-fast'],
  window: ['camera/zoom-air-fast', 'transition/air-woosh-deep'],
  portal: ['camera/zoom-air-fast', 'transition/air-woosh-deep'],
  iris: ['camera/zoom-air-fast', 'transition/air-woosh-deep'],
  wipe: ['transition/sweep-short', 'transition/wind-swoosh-short'],
  barn: ['transition/sweep-short', 'transition/wind-swoosh-short'],
  line: ['transition/sweep-short', 'transition/wind-swoosh-short'],
  ink: ['transition/sweep-short', 'transition/wind-swoosh-short'],
  push: ['transition/transition-tech-slide', 'transition/warp-slide'],
  dip: ['transition/swoosh-slow', 'light/light-transition-magic'],
  leak: ['light/light-transition-magic', 'transition/swoosh-slow'],
  flash: ['impact/impact-transition', 'impact/impact-zoom-quick'],
  glitch: ['impact/impact-zoom-quick', 'impact/impact-transition'],
};
const sfxFile = (name: string) => `motion-studio/sfxlib/${name}.mp3`;
/**
 * The output's audio runs late by a fixed amount (the encoder's priming), so a sound pinned at its
 * target frame is heard late. Measured on this pipeline (Remotion web renderer 4.0.499, AAC 48 kHz,
 * mp4): a click pinned at 1.000 s and at 2.500 s came out 46.4 ms late on both = 1.39 frames at 30 fps
 * (upstream's AAC priming figure is 1.28). Recorded per pipeline: re-measure when any of the four changes.
 */
export const OUTPUT_AUDIO_OFFSET_F = 1.4;
const peakLagF = (name: string): number => ((SFX_PEAKS[name]?.peakMs ?? 0) / 1000) * FPS;
/**
 * A sound pinned by its PEAK: `peakFrame` is the frame the hit belongs to; the clip starts early by the file's
 * own peak lag and the output offset (sound-design 4.6). A hit that would have to start before frame 0 is
 * trimmed at its head instead. `tailMs` is how much after the peak is heard (long samples are cut, never played whole).
 */
/**
 * Volume is a multiplier of the file's own level, so a quietly recorded file (peak below −12 dB: 26 of the
 * library's 141) pinned at the usual 0.2–0.6 vanishes under the music. Those get a gain that brings their peak
 * to about −8 dB (capped at 5×; a file below −45 dB is practically silent and gets only the cap). The web
 * renderer plays gains above 1 for real (the preview clamps at 1); the mixed result was checked on an export.
 */
export const sfxGain = (name: string): number => {
  const db = SFX_PEAKS[name]?.peakDb;
  if (typeof db !== 'number' || db >= -12) return 1;
  return Math.min(5, Math.round(10 ** ((-8 - db) / 20) * 100) / 100);
};

/** Highest peak a single cue may reach (dBFS): a boosted quiet file still never clips (sound-design: true peak ≤ −1 dB). */
export const CUE_PEAK_MAX_DB = -1;
/** A cue's volume: the level asked for times the quiet-file gain, held so the file's peak stays at or under CUE_PEAK_MAX_DB. */
export const cueVolume = (name: string, volume: number): number => {
  const db = SFX_PEAKS[name]?.peakDb;
  const wanted = volume * sfxGain(name);
  const cap = typeof db === 'number' ? 10 ** ((CUE_PEAK_MAX_DB - db) / 20) : wanted;
  return Math.floor(Math.min(wanted, cap) * 100) / 100;
};

/** Why a cue exists: the cinematic action it belongs to and the frame that action lands on (sound is tied to motion, never scattered). */
export interface SoundIntent {
  action: 'whoosh' | 'impact' | 'riser' | 'sparkle' | 'stamp' | 'type' | 'hit';
  anchor: 'cut' | 'landing' | 'reveal' | 'finale' | 'title';
  /** The frame the action lands on (the cue's peak is pinned to it). */
  frame: number;
  /** Required: a planned action that must have its sound. Optional: an accent that may be dropped without harm. */
  need: 'required' | 'optional';
}
const pinSfx = (name: string, peakFrame: number, o: { tailMs?: number; volume?: number; label?: string; intent?: Omit<SoundIntent, 'frame'> } = {}): ClipData => {
  const lag = peakLagF(name);
  const raw = peakFrame - lag - OUTPUT_AUDIO_OFFSET_F;
  const start = Math.max(0, Math.round(raw));
  const trim = raw < 0 ? Math.round(-raw) : 0;
  const frames = Math.max(2, Math.ceil(((o.tailMs ?? 700) / 1000) * FPS + (lag - trim)));
  const whole = Math.ceil(((SFX_PEAKS[name]?.durationMs ?? 60_000) / 1000) * FPS) - trim;
  return clip('audio-clip', start, Math.min(frames, whole), { file: sfxFile(name), volume: cueVolume(name, o.volume ?? 0.6), ...(o.intent ? { intent: { ...o.intent, frame: peakFrame } } : {}) }, { label: o.label, inOffset: trim });
};
/** Frame of the closing scene where the impact lands (see BRAND_SOUNDS). */
const LOGO_IMPACT_F = 12;
/**
 * The ending's build (sound-design 4.3: riser → impact → sparkle): our own synthesised riser
 * (scripts/gen-riser.py, public/motion-studio/sfxlib/riser), pinned by its peak, which is the last
 * moment of the file, to the frame just before the impact lands.
 */
const riserBuild = (impactFrame: number): ClipData => pinSfx('riser/riser-rise-build', impactFrame - 1, { tailMs: 60, volume: 0.6, label: 'Build', intent: { action: 'riser', anchor: 'finale', need: 'required' } });
/** Sound cues of each brand scene: [file, peak frame after the scene starts, tail after the peak (ms), volume, label]. Typing is a run of single key hits. */
type Cue = readonly [string, number, number, number, string];
const BRAND_SOUNDS: Record<string, ReadonlyArray<Cue>> = {
  'brand/url-scan': [['data/data-scan', 56, 900, 0.5, 'Scan']],
  'brand/hub': [['light/light-sweep-magic', 14, 900, 0.45, 'Sweep']],
  'brand/feature-zoom': [['camera/zoom-air-fast', 14, 700, 0.45, 'Push-in']],
  // Closing phrase (sound-design 4.3): a build, the hit on the logo, then the shimmer.
  'brand/logo-reveal': [['impact/impact-deep-whoosh', 12, 1400, 0.7, 'Impact'], ['light/stardust-swish', 38, 1200, 0.5, 'Sparkle']],
};
/**
 * Sound on the action inside a recipe shot (sound-design 6.4: sound belongs to what moves, not only to the cuts).
 * Each kind alternates two samples that are not the seams' samples, so shots and cuts never share a sound.
 */
const SHOT_SOUNDS: Record<ShotHitKind, readonly [string, string]> = {
  impact: ['impact/hit-fast-exciting', 'impact/bass-hit-short'],
  whoosh: ['transition/wind-woosh-throw', 'camera/zoom-swipe-fast'],
  sparkle: ['ui/chime-crystal', 'light/light-aura'],
  type: ['text/typewriter-digital', 'text/typewriter-hit-single'],
};
const SHOT_SOUND_VOLUME: Record<ShotHitKind, number> = { impact: 0.5, whoosh: 0.4, sparkle: 0.35, type: 0.35 };
/** At most this many action sounds per shot, and none closer than SHOT_SOUND_GAP_F to another cue (a seam's whoosh, a brand sound). */
export const SHOT_SOUNDS_MAX = 2;
export const SHOT_SOUND_GAP_F = 6;
/**
 * The action cues of the film's recipe shots: each hit of the recipe (demosrc/_generated/shotHits, read from its
 * shot card) is placed where it plays on the timeline, `start + (frame − inOffset) / speed`, after the seams have
 * moved the shot's in-point; a hit outside the shot's visible part, or on top of another cue, is not sounded.
 */
export function shotActionCues(shots: ReadonlyArray<{ clip: ClipData; stem: string }>, taken: readonly number[]): ClipData[] {
  const busy = [...taken];
  const out: ClipData[] = [];
  const turn: Record<string, number> = {};
  for (const { clip: c, stem } of shots) {
    let n = 0;
    for (const hit of SHOT_HITS[stem] ?? []) {
      if (n >= SHOT_SOUNDS_MAX) break;
      const at = Math.round(c.start + (hit.frame - c.inOffset) / (c.speed || 1));
      if (at < c.start || at >= c.start + c.duration) continue;
      if (busy.some((f) => Math.abs(f - at) < SHOT_SOUND_GAP_F)) continue;
      const pair = SHOT_SOUNDS[hit.kind];
      const k = (turn[hit.kind] = (turn[hit.kind] ?? -1) + 1);
      const tail = Math.min(900, ((c.start + c.duration - at) / FPS) * 1000 + 150);
      out.push(pinSfx(pair[k % 2], at, { tailMs: tail, volume: SHOT_SOUND_VOLUME[hit.kind], label: `Shot ${hit.kind}`, intent: { action: hit.kind, anchor: hit.kind === 'impact' ? 'landing' : 'reveal', need: 'optional' } }));
      busy.push(at);
      n++;
    }
  }
  return out;
}
/** Key hits under a typed address: two different samples alternate and the level steps down (sound-design 4.2). */
const typingCues = (chars: number): Cue[] =>
  Array.from({ length: Math.min(14, Math.max(0, chars)) }, (_, i) => [i % 2 ? 'text/typewriter-hit-hard' : 'text/typewriter-hit-soft', 6 + i * 3, 220, Math.max(0.2, 0.45 - i * 0.015), 'Key'] as const);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** CSS px of a 1920-wide page that a 16:10 inset shows. */
const INSET_PAGE_H = 1200;

/** Screen time an attached video gets as its own scene: its length, kept between 2 and 8 seconds. */
export const videoSceneSec = (v: { durationSec?: number }): number => clamp(v.durationSec ?? 4, 2, 8);

/** Delivery size of a built film: full HD at 30 fps, h264 on export. */
export const filmDimensions = (ratio: AspectRatio): { width: number; height: number } =>
  ratio === '9:16' ? { width: 1080, height: 1920 } : ratio === '1:1' ? { width: 1080, height: 1080 } : { width: 1920, height: 1080 };

const clip = (cardId: string, start: number, duration: number, props: Record<string, unknown>, extra: Partial<ClipData> = {}): ClipData => ({
  id: uid('clip'),
  cardId,
  start,
  duration,
  inOffset: 0,
  speed: 1,
  opacity: 1,
  scale: 1,
  x: 0,
  y: 0,
  props,
  ...extra,
});

/**
 * A recipe plays at its own speed: its tuned timings are the quality (upstream SKILL / every card), so a
 * scene shorter than the recipe cuts its tail rather than speeding it up. Only the card's own frame rate
 * is converted.
 */
const fitSpeed = (card: CardDef, _durationFrames: number): number => {
  if (card.timing === 'realtime') return 1;
  return Math.round(((card.sourceFps ?? CARD_FPS) / FPS) * 100) / 100;
};

/**
 * Move each scene boundary to a beat within `window` seconds, keeping scenes ≥ `minSec`. A downbeat or a
 * kick is worth a little extra distance (0.15 s / 0.08 s), so a cut lands on the first beat of the bar or
 * on the drum when one is nearly as close as a plain beat.
 */
export function snapToBeats(durations: number[], beats: number[], window = 0.35, minSec = 1.2, hits: { downbeats?: number[]; kicks?: number[] } = {}): number[] {
  if (!beats.length || durations.length < 2) return durations.slice();
  const bounds: number[] = [];
  let acc = 0;
  for (const d of durations) bounds.push((acc += d));
  const snapped = bounds.map((b, i) => {
    if (i === bounds.length - 1) return b;
    let best = b;
    let bestCost = window;
    const consider = (t: number, bonus: number) => {
      const dist = Math.abs(t - b);
      if (dist <= window && dist - bonus <= bestCost) {
        best = t;
        bestCost = dist - bonus;
      }
    };
    for (const beat of beats) consider(beat, 0);
    for (const k of hits.kicks ?? []) consider(k, 0.08);
    for (const d of hits.downbeats ?? []) consider(d, 0.15);
    return best;
  });
  const out: number[] = [];
  let prev = 0;
  for (let i = 0; i < snapped.length; i++) {
    const end = i === snapped.length - 1 ? snapped[i] : Math.max(snapped[i], prev + minSec);
    out.push(Math.max(minSec, end - prev));
    prev = prev + out[i];
  }
  return out;
}

/** The logo reveal holds this long: the brand name stays on screen for a beat before the film ends. */
const CLOSING_MIN_SEC = 3;

/**
 * A film of a captured site closes on the site's logo, call to action and address: a closing title
 * card becomes the logo reveal, and a film that ends on a shot gets one (its time taken from the
 * last shot). The reveal always holds at least CLOSING_MIN_SEC, borrowing from the scene before it.
 */
function withClosingScene(plan: DirectorPlan, opts: { brand?: BrandInput | null; capture?: FilmCapture | null }): { scenes: DirectorPlan['scenes']; seconds: number[] } {
  const scenes = plan.scenes.map((sc) => ({ ...sc }));
  const seconds = scenes.map((sc) => sc.durationSec);
  if (!opts.brand || !opts.capture || scenes.length < 2) return { scenes, seconds };
  const last = scenes.length - 1;
  if (scenes[last].recipeId !== 'brand/logo-reveal') {
    if (scenes[last].kind === 'title') {
      scenes[last] = { ...scenes[last], kind: 'shot', recipeId: 'brand/logo-reveal' };
    } else {
      scenes.push({ kind: 'shot', recipeId: 'brand/logo-reveal', durationSec: CLOSING_MIN_SEC, headline: opts.capture.ctas?.[0] ?? '', caption: '', transition: 'cut' });
      seconds.push(0);
    }
  }
  const end = scenes.length - 1;
  const need = CLOSING_MIN_SEC - seconds[end];
  if (need > 0) {
    const give = Math.min(need, Math.max(0, seconds[end - 1] - 1.5));
    seconds[end - 1] -= give;
    seconds[end] += give;
    // Whatever the previous scene could not give is added: a closing scene is never cut short.
    seconds[end] += need - give;
  }
  return { scenes, seconds };
}

/**
 * Scenes of a plan whose recipe cannot be drawn (not in the catalog, or its card is not registered). The build
 * shows each as a title card instead of dropping it, and callers use this list to say so.
 */
export function unresolvedScenes(plan: DirectorPlan): Array<{ index: number; recipeId: string; headline: string }> {
  const out: Array<{ index: number; recipeId: string; headline: string }> = [];
  plan.scenes.forEach((scene, index) => {
    if (scene.kind === 'title' || isBrandScene(scene.recipeId)) return;
    const template = resolveMotionTemplate(scene.recipeId);
    if (!template || !CARDS[motionCardId(template)]) out.push({ index, recipeId: scene.recipeId, headline: scene.headline });
  });
  return out;
}

const rotated = <T,>(list: T[], by: number): T[] => (list.length > 1 ? [...list.slice(by % list.length), ...list.slice(0, by % list.length)] : list);

export function planToProject(
  plan: DirectorPlan,
  opts: {
    aspectRatio: AspectRatio;
    capture?: FilmCapture | null;
    music?: FilmMusic | null;
    /** Brand Kit logo, stamped on the title / call-to-action cards. */
    logo?: string | null;
    videos?: FilmVideo[];
    /** The company the film is for: the recipe demos speak with its name, colours, font, logo and words instead of SmartVideo GO. */
    brand?: BrandInput | null;
    /** Scene index -> (template words -> the words to draw), from the director or the site's own words. */
    texts?: Record<number, Record<string, string>>;
    /** The film's theme (lib/palette): a preset, or the site's own colours ("Your site"). */
    theme?: { id: string; colors?: Record<string, string> | null } | null;
    /** The film's motion voice (lib/motionPreset): brand scenes, title cards and generic seams move with it. */
    motion?: MotionPresetId | null;
  },
): ProjectData {
  const voice = opts.motion ? { motion: opts.motion } : {};
  const { width, height } = filmDimensions(opts.aspectRatio);
  // Caption text is read on a phone: at least 5.2 % of the frame height (aesthetic-rules Q11).
  const captionPx = Math.round(Math.min(height, width * 0.9) * 0.052);
  const palette = plan.palette;
  const { scenes, seconds } = withClosingScene(plan, opts);
  const durations = snapToBeats(seconds, opts.music?.beats ?? [], 0.35, 1.2, { downbeats: opts.music?.downbeats, kicks: opts.music?.kicks });
  const screens = opts.capture?.screens ?? [];
  const crops = opts.capture?.crops ?? [];
/** Pictures of the user's site for the shots that cannot draw captured pages themselves. */
  const insetPool = [...crops, ...screens];

  const shots: ClipData[] = [];
  const insets: ClipData[] = [];
  const captions: ClipData[] = [];
  const flashes: ClipData[] = [];
  const sfx: ClipData[] = [];
  const recipeShots: Array<{ clip: ClipData; stem: string }> = [];
  let at = 0;
  let featureZooms = 0;
  // Every feature zoom looks at its own part of the page (sections in one row, or fewer sections than zooms, never repeat a spot).
  const zoomSpots = zoomFocuses(opts.capture?.sections ?? [], opts.capture?.pageH ?? 0, scenes.filter((s) => s.kind === 'shot' && s.recipeId === 'brand/feature-zoom').length);
  // The corner insets of sample-UI shots likewise show a different section each.
  const insetSpots = zoomFocuses(opts.capture?.sections ?? [], opts.capture?.pageH ?? 0, scenes.length);
  const videos = opts.videos ?? [];
  const lastIndex = scenes.length - 1;
  /**
   * A scene change: whoosh on every cut, an impact on flash cuts. The seam itself is built after every shot
   * is placed (`connectSeams`): both real shots play through it, so here only where and how is recorded.
   */
  const seams: Array<{ at: number; kind: SceneTransition; n: number }> = [];
  const soundTurn: Record<string, number> = {};
  const cut = (kind: SceneTransition, wipeIndex: number) => {
    const hit = kind === 'flash' || kind === 'glitch';
    if (kind !== 'cut') seams.push({ at, kind, n: wipeIndex });
    const pair = SEAM_SOUNDS[kind] ?? SEAM_SOUNDS.cut;
    const turn = (soundTurn[kind] = (soundTurn[kind] ?? -1) + 1);
    // A hit (flash/glitch) or a styled seam (whip, wipe, push...) is a planned action with a required sound; a plain cut's whoosh is an optional accent.
    sfx.push(pinSfx(pair[turn % 2], at, { tailMs: hit ? 900 : 500, volume: 0.6, label: hit ? 'Impact' : 'Whoosh', intent: { action: hit ? 'impact' : 'whoosh', anchor: 'cut', need: kind === 'cut' ? 'optional' : 'required' } }));
  };
  let wipes = 0;
  // Real footage (stock B-roll, attached videos) plays as upstream's ClipCard: the clip in a rounded card inside a
  // camera move made for cards. Each next piece of footage takes the other move, so one technique is not repeated (P4);
  // a clip shorter than its shot loops with a crossfade instead of freezing.
  let footage = 0;
  const footageClip = (file: string, start: number, frames: number, p: { muted: boolean; caption?: string; durationSec?: number; credit?: string }, meta: { label: string }) =>
    clip('clip-card', start, frames, {
      file,
      camera: footageCamera(footage++),
      muted: p.muted,
      ...(p.caption ? { caption: p.caption } : {}),
      ...(p.durationSec && p.durationSec > 0 ? { loopDurationInFrames: Math.round(p.durationSec * FPS) } : {}),
      accent: palette.accent,
      ink: '#ffffff',
      ...(p.credit ? { credit: p.credit } : {}),
    }, meta);

  scenes.forEach((scene, i) => {
    // Attached videos play just before the closing scene (or at the end of a one-scene film).
    if (i === lastIndex && lastIndex > 0) {
      for (const v of videos) {
        const frames = Math.round(videoSceneSec(v) * FPS);
        shots.push(footageClip(v.url, at, frames, { muted: Boolean(opts.music?.url), durationSec: v.durationSec }, { label: v.name.slice(0, 32) }));
        at += frames;
        cut('cut', 0);
      }
    }
    const frames = Math.max(2, Math.round(durations[i] * FPS));
    // A recipe that cannot be drawn is shown as a title card, never dropped: the film keeps its length, seams and sound.
    // A stock B-roll scene whose clip was never found is shown as a title card too.
    const undrawable = scene.kind !== 'title' && (scene.recipeId === 'brand/broll' ? !scene.broll?.url : !isBrandScene(scene.recipeId) && (() => {
      const found = resolveMotionTemplate(scene.recipeId);
      return !found || !CARDS[motionCardId(found)];
    })());
    if (scene.kind === 'title' || undrawable) {
      sfx.push(pinSfx('text/typewriter-hit-soft', at + 8, { tailMs: 250, volume: 0.4, label: 'Stamp', intent: { action: 'stamp', anchor: 'title', need: 'optional' } }));
      shots.push(
        clip('inkpress-title-card', at, frames, {
          text: scene.headline,
          sub: scene.caption,
          bg: palette.background,
          ink: palette.text,
          accent: palette.accent,
          ...(opts.logo ? { logo: opts.logo } : {}),
          ...voice,
        }, { label: scene.headline.replace(/\*/g, '').slice(0, 24) }),
      );
    } else if (scene.recipeId === 'brand/broll' && scene.broll?.url) {
      // Stock B-roll: the clip as a card (upstream ClipCard) inside a camera move, muted (the film's music and the seam's sound carry it), with the scene's caption.
      shots.push(footageClip(scene.broll.url, at, frames, { muted: true, caption: scene.caption, durationSec: scene.broll.durationSec, credit: `Stock video by ${scene.broll.credit.author || 'a Pexels contributor'} on Pexels: ${scene.broll.credit.pexelsUrl}` }, { label: `B-roll · ${scene.broll.query}`.slice(0, 32) }));
    } else if (isBrandScene(scene.recipeId) && scene.recipeId !== 'brand/broll') {
      const page = screens[0] ?? crops[0] ?? '';
      const look = { bg: palette.background, ink: palette.text, accent: palette.accent, ...(opts.brand?.font ? { font: opts.brand.font } : {}), ...voice };
      const title = scene.headline.replace(/\*/g, '');
      // Accessibility links ("Skip to content") are not features of the product.
      const names = [...(opts.capture?.nav ?? []), ...(opts.capture?.sectionNames ?? [])].filter((v, n, all) => v && all.indexOf(v) === n && !/^\s*skip (?:to|navigation)\b/i.test(v));
      let props: Record<string, unknown> = look;
      if (scene.recipeId === 'brand/url-scan') {
        props = { ...look, file: page, url: opts.capture?.address ?? opts.brand?.repo ?? '', labels: (opts.capture?.sectionNames ?? []).slice(0, 5).join('\n') || 'BRANDING\nPEOPLE\nPRODUCTS\nOFFERS\nSERVICES' };
      } else if (scene.recipeId === 'brand/hub') {
        props = { ...look, file: page, title, labels: names.slice(0, 10).join('\n') };
      } else if (scene.recipeId === 'brand/feature-zoom') {
        const k = featureZooms++;
        const ys = opts.capture?.sections ?? [];
        const pageH = opts.capture?.pageH ?? 0;
        const bySection = Boolean(screens[0] && pageH > INSET_PAGE_H && ys.length >= 1);
        const focusY = bySection ? (zoomSpots[k] ?? 0) : 0;
        const own = opts.capture?.scenes?.[i];
        // The page of this scene's feature when one was matched; else a section of the home page.
        props = own?.screens[0] && own.screens[0] !== screens[0] ? { ...look, file: own.screens[0], focusY: 0, label: '', text: title } : { ...look, file: bySection ? screens[0] : (insetPool[k % Math.max(1, insetPool.length)] ?? page), focusY, label: (bySection ? opts.capture?.sectionNames?.[k % Math.max(1, opts.capture?.sectionNames?.length ?? 1)] : '') || '', text: title };
      } else if (scene.recipeId === 'brand/people-gallery') {
        const assets = opts.capture?.assets ?? [];
        const chosen = opts.capture?.scenes?.[i]?.crops ?? [];
        // The people and photos chosen for this scene; without a catalogue, the finder's pictures then the crops.
        const pics = (chosen.length ? chosen : [...assets.map((a) => a.url), ...crops, ...screens.slice(1)]).filter((v, n, all) => v && all.indexOf(v) === n).slice(0, 6);
        const shown = pics.length ? pics : [page];
        props = { ...look, images: shown.join('\n'), captions: galleryCaptions(shown, assets, opts.capture?.sectionNames ?? []).join('\n'), text: title };
      } else {
        props = { ...look, logo: opts.brand?.logo ?? opts.logo ?? '', name: opts.brand?.name ?? opts.capture?.title ?? '', cta: title, url: opts.capture?.address ?? opts.brand?.repo ?? '' };
      }
      const url = String(props.url ?? '');
      const cues = [...(scene.recipeId === 'brand/url-scan' ? typingCues(url.length) : []), ...(BRAND_SOUNDS[scene.recipeId] ?? [])];
      for (const [file, peak, tail, volume, label] of cues) {
        if (peak < frames) sfx.push(pinSfx(file, at + peak, { tailMs: Math.min(tail, ((frames - peak) / FPS) * 1000 + 200), volume, label, intent: { action: /impact|boom|hit/i.test(`${file}${label ?? ''}`) ? 'impact' : /sparkle|chime|shine/i.test(`${file}${label ?? ''}`) ? 'sparkle' : /type|key/i.test(`${file}${label ?? ''}`) ? 'type' : 'whoosh', anchor: 'reveal', need: 'optional' } }));
      }
      if (scene.recipeId === 'brand/logo-reveal') sfx.push(riserBuild(at + LOGO_IMPACT_F));
      shots.push(clip(BRAND_SCENES[scene.recipeId].cardId, at, frames, props, { label: BRAND_SCENES[scene.recipeId].title }));
    } else {
      const template = resolveMotionTemplate(scene.recipeId);
      const cardId = template ? motionCardId(template) : '';
      const card = CARDS[cardId];
      if (!template || !card) return; // unreachable: undrawable scenes took the title-card branch above
      const usesCapture = isProductTextureShot(template.componentName) && !(template.componentName in GEOMETRY_UNMAPPED) && (screens.length > 0 || crops.length > 0 || Boolean(opts.capture?.liveLayout));
      const documentProps = template.componentName === 'DocumentTypewriterReveal' && opts.capture?.document ? { documentContent: opts.capture.document } : {};
      const shotClip =
        // Shots carry their own typography; the headline goes in the caption
        // strip rather than over the shot.
        clip(cardId, at, frames, {
          accent: palette.accent,
          ...documentProps,
          // Each repeat of a recipe starts further along the site's pictures, so scenes do not show the same crops.
          // Shots that draw their own sample UI carry the scene's pictures too, for the shot adapter (lib/adaptLoop).
          // Shots that read the page's geometry get the customer's own (the sample's boxes would put the pictures in the wrong places).
          ...(usesCapture && opts.capture?.liveLayout && LAYOUT_RECIPES.has(template.componentName) && layoutFits(template.componentName, opts.capture.liveLayout) ? { liveLayout: opts.capture.liveLayout, cardCrops: opts.capture.cardCrops ?? [], ...(opts.capture.emptyPlate ? { emptyPlate: opts.capture.emptyPlate } : {}) } : {}),
          ...(!usesCapture && opts.capture?.scenes?.[i]?.crops.length ? { scenePictures: { screens: opts.capture.scenes[i]!.screens.slice(0, 3), crops: opts.capture.scenes[i]!.crops } } : {}),
          ...(usesCapture
            ? opts.capture?.scenes?.[i]?.crops.length
              ? { screens: opts.capture.scenes[i]!.screens, crops: opts.capture.scenes[i]!.crops }
              : { screens: rotated(screens, i), crops: rotated(crops, i * 3) }
            : {}),
          ...(opts.texts?.[i] && Object.keys(opts.texts[i]).length ? { texts: opts.texts[i] } : {}),
        }, { speed: fitSpeed(card, frames) });
      shots.push(shotClip);
      recipeShots.push({ clip: shotClip, stem: template.componentName });
      // A shot that draws its own sample UI still shows the user's site: a framed picture in a corner.
      if (!usesCapture && insetPool.length) {
        const k = insets.length;
        // One section of the page per scene when the page is tall enough to have them: hero, features, pricing…
        const ys = opts.capture?.sections ?? [];
        const pageH = opts.capture?.pageH ?? 0;
        const bySection = Boolean(screens[0] && pageH > INSET_PAGE_H && ys.length >= 1);
        const focusY = bySection ? (insetSpots[k] ?? 0) : 0;
        const label = (bySection ? opts.capture?.sectionNames?.[k % Math.max(1, opts.capture?.sectionNames?.length ?? 1)] : '') || opts.capture?.title || '';
        insets.push(
          clip('site-inset', at, frames, { file: opts.capture?.scenes?.[i]?.crops[0] ?? (bySection ? screens[0] : insetPool[k % insetPool.length]), side: k % 2 === 0 ? 'right' : 'left', accent: palette.accent, label: label.slice(0, 40), focusY }, { label: 'Site' }),
        );
      }
      // `*word*` marks emphasis on the title card only; everywhere else the markers are dropped.
      const line = (scene.caption || scene.headline).replace(/\*/g, '');
      if (line) {
        // The caption sits on the shot: a recipe drawn on a dark ground keeps it in a light film (it only takes
        // the accent), so its caption is drawn light there, and dark on a light recipe in a dark film.
        const ground = SHOT_FACTS[template.componentName]?.ground;
        const filmDark = luma(palette.background) < 0.5;
        const captionColor = ground === 'dark' && !filmDark ? '#f5f5f2' : ground === 'light' && filmDark ? '#16171c' : palette.text;
        captions.push(clip('inkpress-caption', at, frames, { text: line, color: captionColor, backdrop: true, accent: palette.accent, fontSize: captionPx, uppercase: line.length <= 40, bottom: Math.round(height * 0.07) }));
      }
    }
    at += frames;
    if (i < lastIndex) cut(scene.transition ?? 'cut', scene.transition === 'wipe' ? wipes++ : 0);
  });
  if (lastIndex === 0) {
    for (const v of videos) {
      cut('cut', 0);
      const frames = Math.round(videoSceneSec(v) * FPS);
      shots.push(footageClip(v.url, at, frames, { muted: Boolean(opts.music?.url), durationSec: v.durationSec }, { label: v.name.slice(0, 32) }));
      at += frames;
    }
  }

  // Every dressed seam is built from its two neighbours (upstream shot-transitions card): half of the seam's
  // frames come from the end of the outgoing shot's hold, half from the start of the incoming shot, which
  // therefore starts that far into its own motion on the timeline. The film keeps its length.
  let side = 0;
  for (const s of seams) {
    const out = shots.find((c) => c.start + c.duration === s.at);
    const inc = shots.find((c) => c.start === s.at);
    if (!out || !inc || isFootage(out.cardId) || isFootage(inc.cardId)) continue;
    const kind = s.kind as SeamKind;
    const half = seamFrames(kind, out.duration, inc.duration) / 2;
    if (half < 2) continue;
    inc.inOffset += half * inc.speed;
    flashes.push(clip('connected-seam', s.at - half, half * 2, { kind, outId: out.id, inId: inc.id, half, dir: side++ % 2 === 0 ? 1 : -1, accent: palette.accent, page: palette.background, ...voice }, { label: SEAM_LABEL[kind] }));
  }

  // The actions inside the shots get their sound once the seams have set where each shot really starts.
  sfx.push(...shotActionCues(recipeShots, sfx.map((c) => (c.props.intent as SoundIntent | undefined)?.frame ?? c.start)));

  const total = Math.max(at, FPS);
  const tracks: TrackData[] = [
    { id: uid('track'), name: t('track.transitions'), clips: flashes },
    { id: uid('track'), name: t('track.captions'), clips: captions },
    { id: uid('track'), name: 'Site', clips: insets },
    { id: uid('track'), name: t('track.shots'), clips: shots },
    { id: uid('track'), name: t('track.background'), clips: [clip('bg-paper', 0, total, { color: palette.background })] },
    { id: uid('track'), name: t('track.sfx'), clips: sfx },
  ];
  if (opts.music?.url) {
    tracks.push({
      id: uid('track'),
      name: t('track.music'),
      role: 'music' as const,
      // Music sits under the SFX at about a third of full volume, with a 1 s fade in and a 1.7 s fade out (sound-design 3).
      clips: [clip('audio-clip', 0, total, { file: opts.music.url, volume: 0.34, fadeInFrames: 30, fadeOutFrames: 50, durationFrames: total }, { label: opts.music.name.slice(0, 32) })],
    });
  }

  return {
    name: plan.title,
    fps: FPS,
    width,
    height,
    background: opts.theme?.colors?.page ?? palette.background,
    ...(opts.brand ? { brand: opts.brand } : {}),
    // Every recipe draws in the film's theme (re-skinned to the product, SKILL principle 2); the Themes tab changes it.
    ...(opts.theme ? { themeId: opts.theme.id, ...(opts.theme.colors ? { sitePalette: { ...opts.theme.colors } } : {}) } : {}),
    tracks: tracks.filter((track) => track.clips.length > 0 || track.name === t('track.shots')),
  };
}

/**
 * The caption under each picture of the people gallery: what the picture shows when the site's own alt text says
 * it in words ("Help Desk Support"), else the site's section names in order. Never a person's name (D2: no named
 * people unless the brief confirms it): pictures of people get no alt caption, and file-name alts ("david",
 * "Ivan-headshot", "wwd-video-thumb") are not captions.
 */
export function galleryCaptions(pictures: readonly string[], assets: ReadonlyArray<{ url: string; category: string; alt: string }>, sections: readonly string[]): string[] {
  const byUrl = new Map(assets.map((a) => [a.url, a]));
  const readable = (a: { category: string; alt: string }) => {
    const alt = a.alt.trim();
    if (!alt || /person|team|people|staff|completed_work/i.test(a.category)) return '';
    if (/[-_]|\d{3,}|\.(?:jpe?g|png|webp|gif)$/i.test(alt)) return '';
    const words = alt.split(/\s+/);
    if (words.length < 2 || words.length > 6) return '';
    // "Jane Smith": a person's name, not what the picture shows.
    if (words.length === 2 && words.every((w) => /^[A-Z][a-z'’]+$/.test(w))) return '';
    return alt.replace(/^\w/, (c) => c.toUpperCase());
  };
  let next = 0;
  return pictures.map((url) => {
    const a = byUrl.get(url);
    const own = a ? readable(a) : '';
    return own || sections[next++ % Math.max(1, sections.length)] || '';
  });
}

/**
 * Where each feature-zoom scene of a film looks on the home page (focusY, 0–100 % of the scrollable height). Distinct
 * sections come first, top to bottom; headings in one row (three testimonial names at the same height) count once.
 * When there are more zooms than distinct sections, evenly spaced spots fill in, each at least 15 points from the ones
 * already used, so no two zooms show the same part of the page.
 */
export function zoomFocuses(sectionYs: readonly number[], pageH: number, count: number): number[] {
  if (count <= 0) return [];
  const range = pageH - INSET_PAGE_H;
  if (range <= 0) return Array.from({ length: count }, () => 0);
  const toFocus = (y: number) => Math.round(Math.min(1, Math.max(0, (y - 60) / range)) * 100);
  const spots: number[] = [];
  for (const y of [...sectionYs].filter((v) => Number.isFinite(v)).sort((a, b) => a - b)) {
    const f = toFocus(y);
    if (spots.every((s) => Math.abs(s - f) >= 15)) spots.push(f);
  }
  for (let n = 2; spots.length < count && n <= 40; n++) {
    for (let i = 0; i < n && spots.length < count; i++) {
      const f = Math.round((i / (n - 1)) * 100);
      if (spots.every((s) => Math.abs(s - f) >= 15)) spots.push(f);
    }
  }
  // Very many zooms on a short page: spots may come closer, never the same.
  for (let f = 0; spots.length < count && f <= 100; f++) if (!spots.includes(f)) spots.push(f);
  return spots.slice(0, count);
}
