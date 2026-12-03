'use client';
import { useEffect, useState } from 'react';
import { CYBER_WEEK } from './cyberWeekData';
import { useCyberWeekCountdown } from './useCyberWeekCountdown';
import { useReducedMotion } from './useReducedMotion';

const DISMISS_KEY = 'cyberweek-banner-dismissed';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

/** The repeating phrase inside the marquee track. Duplicated by the caller so
 * the loop has no visible seam. */
function Phrase() {
  const cd = useCyberWeekCountdown();
  return (
    <span className="mx-6 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-black/90 sm:text-sm">
      <span aria-hidden="true">🔥</span>
      Cyber Week — GO AI + SmartWarmupAI + Video Outreach + Viral Studio
      <span className="mx-1 text-black/50">·</span>
      <span className="font-black">${CYBER_WEEK.annualPrice}/yr</span>
      <span className="text-black/50">or</span>
      <span className="font-black">${CYBER_WEEK.lifetimePrice} lifetime</span>
      <span className="mx-1 text-black/50">·</span>
      <span className="line-through text-black/45">${CYBER_WEEK.normalPrice}</span>
      <span className="mx-1 text-black/50">·</span>
      {cd.expired ? (
        <span>Deal ended</span>
      ) : (
        <span>
          Ends in {cd.days}d {pad(cd.hours)}h {pad(cd.minutes)}m {pad(cd.seconds)}s
        </span>
      )}
    </span>
  );
}

/**
 * Scrolling (marquee) announcement bar above the nav. Dismissible for the
 * session via sessionStorage, pauses under prefers-reduced-motion (the text
 * just sits still — it's still readable), and hides once the deal has ended.
 */
export default function CyberWeekBanner() {
  const reducedMotion = useReducedMotion();
  const [dismissed, setDismissed] = useState(true); // default hidden until we know (avoids SSR flash)
  const cd = useCyberWeekCountdown();

  useEffect(() => {
    try {
      setDismissed(window.sessionStorage.getItem(DISMISS_KEY) === '1');
    } catch {
      setDismissed(false);
    }
  }, []);

  if (dismissed || cd.expired) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="relative z-50 overflow-hidden border-b border-black/10 bg-gradient-to-r from-cyan-400 to-purple-400">
      <a
        href="#cyber-week"
        className="group relative flex h-9 items-center overflow-hidden sm:h-10"
        aria-label="Jump to the Cyber Week deal"
      >
        {reducedMotion ? (
          <div className="flex w-full items-center justify-center overflow-hidden px-10">
            <Phrase />
          </div>
        ) : (
          <div className="fx-marquee-track flex w-max shrink-0 items-center group-hover:[animation-play-state:paused]">
            {Array.from({ length: 8 }).map((_, i) => (
              <Phrase key={i} />
            ))}
          </div>
        )}
      </a>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss Cyber Week banner"
        className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-black/15 text-black/80 transition hover:bg-black/25"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5">
          <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
