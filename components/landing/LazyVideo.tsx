'use client';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { useReducedMotion } from './useReducedMotion';
import { usePersonalizeRails } from '@/shared/personalization/rail/usePersonalizeRails';

/* ── Global playback limiter ────────────────────────────────────────────────
 * Caps how many demo videos play at once so a 30-clip gallery doesn't try to
 * decode everything simultaneously. When the cap is hit, the oldest playing
 * video is paused. Keeps the page light and the network calm on mobile.
 */
const MAX_ACTIVE = 6;
/** Phones and tablets decode fewer videos at once. */
const MAX_ACTIVE_TOUCH = 3;
const registry = new Set<() => void>();

function maxActive() {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
    ? MAX_ACTIVE_TOUCH
    : MAX_ACTIVE;
}

function requestPlay(stop: () => void) {
  if (registry.size >= maxActive()) {
    const oldest = registry.values().next().value as (() => void) | undefined;
    if (oldest) {
      oldest();
      registry.delete(oldest);
    }
  }
  registry.add(stop);
}
function releasePlay(stop: () => void) {
  registry.delete(stop);
}

export type LazyVideoProps = {
  src: string;
  poster: string;
  /** Accessible name for the media (not used when decorative). */
  label: string;
  /** Container classes — usually controls sizing/aspect-ratio. */
  className?: string;
  videoClassName?: string;
  /** Desktop hover starts muted playback. */
  hoverPlay?: boolean;
  /** Play automatically when scrolled into view. Default true. */
  autoPlayInView?: boolean;
  /** Hide from assistive tech and skip labelling (background hero video). */
  decorative?: boolean;
  preload?: 'none' | 'metadata';
  objectFit?: 'cover' | 'contain';
  /** Tap/click toggles playback (used on mobile cards). */
  toggleOnClick?: boolean;
  /** With toggleOnClick: also make the video a focusable play/pause button (Enter or Space).
   *  Leave off when the video sits inside another clickable element. */
  keyboardToggle?: boolean;
  /** Adds the Personalize sidebar. Off by default: only demo template cards (DemoMediaCard) turn it on.
   *  Never for heroes, studio sections, tours or before/after comparisons. */
  personalize?: boolean;
  /** Demo slug for the sidebar's recipes and hand-off (defaults to the video file name). */
  slug?: string;
  /** Show a small speaker button. Videos always start muted (browsers only autoplay muted); the button lets a visitor turn this
   *  one video's sound on. Off by default, so videos without sound are unchanged. */
  sound?: boolean;
  /** Play only this part of the file, in seconds: start there, play once, then hold the last frame.
   *  Changing it jumps to the new start and plays again. Without it the video loops as a whole. */
  range?: { start: number; end: number };
};

export default function LazyVideo({
  src,
  poster,
  label,
  className = '',
  videoClassName = '',
  hoverPlay = false,
  autoPlayInView = true,
  decorative = false,
  preload = 'none',
  objectFit = 'cover',
  toggleOnClick = false,
  keyboardToggle = false,
  personalize,
  slug,
  sound = false,
  range,
}: LazyVideoProps) {
  // Opt-in: only demo template cards (DemoMediaCard) pass `personalize`; heroes, studio sections and tours never get the rail.
  const personalizable = personalize === true && !decorative;
  usePersonalizeRails(personalizable);
  const ref = useRef<HTMLVideoElement>(null);
  const activeRef = useRef(false);
  const [errored, setErrored] = useState(false);
  const reduced = useReducedMotion();
  const [inView, setInView] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  // keyboardToggle only: whether the video is actually playing (autoplay included), and a pause the visitor
  // asked for with the keyboard, which holds until they press play again.
  const [playing, setPlaying] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  // One stable stop function per video, so the playback limiter's registry
  // can find it again to release it. Being evicted also gives up the slot:
  // otherwise a tap could resume this video past the cap without asking.
  const stopRef = useRef<() => void>(() => {
    ref.current?.pause();
    activeRef.current = false;
    // A tapped-to-play video that gets evicted is no longer pinned, so a
    // single tap plays it again.
    setPinned(false);
  });

  // Mark the video as errored when the source fails to load (e.g. 404).
  // The browser will continue showing the poster attribute; we just stop
  // trying to replay a missing file and release the global playback slot.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onError = () => {
      setErrored(true);
      if (activeRef.current) {
        releasePlay(stopRef.current);
        activeRef.current = false;
      }
      el.pause();
    };
    el.addEventListener('error', onError);
    return () => el.removeEventListener('error', onError);
  }, []);

  // Reveal (attach observer) when near viewport.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { rootMargin: '300px 0px', threshold: 0.01 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const shouldPlay = !reduced && !errored && !userPaused && (pinned || (inView && autoPlayInView) || (hovered && hoverPlay));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (shouldPlay) {
      // Attach the source lazily — never at page load.
      if (!el.getAttribute('src')) el.setAttribute('src', src);
      if (!activeRef.current) {
        requestPlay(stopRef.current);
        activeRef.current = true;
      }
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } else {
      if (activeRef.current) {
        releasePlay(stopRef.current);
        activeRef.current = false;
      }
      el.pause();
    }
  }, [shouldPlay, src]);

  // range: jump to the start (once the file's metadata is known), play to the end, then hold the last frame.
  const rangeStart = range?.start;
  const rangeEnd = range?.end;
  useEffect(() => {
    const el = ref.current;
    if (!el || rangeStart === undefined || rangeEnd === undefined) return;
    const seek = () => {
      el.currentTime = rangeStart;
    };
    if (el.readyState >= 1) seek();
    else {
      // Also set it now: with no source yet this becomes the position playback starts from.
      seek();
      el.addEventListener('loadedmetadata', seek, { once: true });
    }
    if (shouldPlay && el.getAttribute('src')) {
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
    // Watch the clock only while playing, so a held or hidden video costs nothing.
    let raf = 0;
    const tick = () => {
      raf = 0;
      if (el.paused) return;
      if (el.currentTime >= rangeEnd) {
        el.pause();
        el.currentTime = rangeEnd;
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    const onPlay = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    el.addEventListener('play', onPlay);
    if (!el.paused) onPlay();
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('loadedmetadata', seek);
    };
    // shouldPlay is read once per range change on purpose; the effect above owns play/pause.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeStart, rangeEnd]);

  // keyboardToggle: click and Enter/Space both follow the video's actual state (autoplay included).
  const togglePlayback = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    if (!el.paused) {
      setUserPaused(true);
      setPinned(false);
      if (activeRef.current) {
        releasePlay(stopRef.current);
        activeRef.current = false;
      }
      el.pause();
      return;
    }
    setUserPaused(false);
    setPinned(true);
    if (!el.getAttribute('src')) el.setAttribute('src', src);
    if (!activeRef.current) {
      requestPlay(stopRef.current);
      activeRef.current = true;
    }
    const p = el.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }, [src]);

  const handleClick = useCallback((event: MouseEvent<HTMLDivElement>) => {
    if (!toggleOnClick) return;
    if (keyboardToggle) {
      event.stopPropagation();
      togglePlayback();
      return;
    }
    // The tap is for playback; keep it from reaching a clickable parent card.
    event.stopPropagation();
    const el = ref.current;
    const willPin = !pinned;
    setPinned(willPin);
    if (!el) return;
    if (willPin) {
      // Ensure the source is attached, then play directly. The global playback
      // limiter may have paused this element outside of React's state flow, so
      // calling play() here guarantees click-to-play works even when the React
      // effect won't re-run (shouldPlay was already true).
      if (!el.getAttribute('src')) el.setAttribute('src', src);
      if (!activeRef.current) {
        requestPlay(stopRef.current);
        activeRef.current = true;
      }
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } else {
      if (activeRef.current) {
        releasePlay(stopRef.current);
        activeRef.current = false;
      }
      el.pause();
    }
  }, [toggleOnClick, keyboardToggle, togglePlayback, pinned, src]);

  // The video element is muted in markup so it can autoplay; the sound button changes the property.
  useEffect(() => {
    if (ref.current) ref.current.muted = !soundOn;
  }, [soundOn]);

  const player = (
    <div
      {...(personalizable
        ? { 'data-pz-frame': '', 'data-pz-slug': slug ?? (src.split('/').pop() ?? '').replace(/\.[a-z0-9]+$/i, ''), 'data-pz-src': src }
        : { 'data-no-personalize': '' })}
      className={`relative overflow-hidden bg-black/40 ${className}`}
      onMouseEnter={hoverPlay ? () => setHovered(true) : undefined}
      onMouseLeave={hoverPlay ? () => setHovered(false) : undefined}
      onClick={handleClick}
      {...(toggleOnClick && keyboardToggle
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-pressed': playing,
            'aria-label': `${playing ? 'Pause' : 'Play'}: ${label}`,
            onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              togglePlayback();
            },
          }
        : {})}
    >
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={ref}
        poster={poster}
        muted
        playsInline
        loop={!range}
        preload={preload}
        aria-hidden={decorative || undefined}
        aria-label={decorative ? undefined : label}
        tabIndex={-1}
        onPlay={keyboardToggle ? () => setPlaying(true) : undefined}
        onPause={keyboardToggle ? () => setPlaying(false) : undefined}
        className={`h-full w-full ${objectFit === 'contain' ? 'object-contain' : 'object-cover'} ${videoClassName}`}
      />
      {errored && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          aria-hidden="true"
        >
          <div className="rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white/70">
            Preview unavailable
          </div>
        </div>
      )}
    </div>
  );

  if (!sound) return player;
  return (
    <div className="relative">
      {player}
      <button
        type="button"
        aria-pressed={soundOn}
        aria-label={soundOn ? 'Turn sound off' : 'Turn sound on'}
        onClick={() => setSoundOn((on) => !on)}
        className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-black/65 text-white transition hover:bg-black/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M11 5 6 9H3v6h3l5 4V5z" />
          {soundOn ? (
            <>
              <path d="M15.5 8.5a5 5 0 0 1 0 7" />
              <path d="M18.5 5.5a9 9 0 0 1 0 13" />
            </>
          ) : (
            <path d="m16 9 5 6m0-6-5 6" />
          )}
        </svg>
      </button>
    </div>
  );
}
