'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CYBER_WEEK, CYBER_WEEK_FUNCTIONS } from './cyberWeekData';
import { useCyberWeekCountdown } from './useCyberWeekCountdown';

const SEEN_KEY = 'cyberweek-exit-modal-seen';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function getFocusable(node: HTMLElement): HTMLElement[] {
  return Array.from(
    node.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'),
  );
}

/**
 * Exit-intent popup: fires once per session when the cursor leaves out the
 * top of the viewport (the classic "about to close the tab" signal), and
 * shows the full feature table for the Cyber Week bundle plus both CTAs.
 * Desktop-only by nature (mouseleave has no touch equivalent) — mobile
 * visitors still see the banner and the promo boxes down the page.
 */
export default function CyberWeekExitIntentModal() {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggeredRef = useRef(false);
  const cd = useCyberWeekCountdown();

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (cd.expired) return;
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(SEEN_KEY) === '1';
    } catch {
      seen = false;
    }
    if (seen) return;

    const onMouseOut = (e: MouseEvent) => {
      if (triggeredRef.current) return;
      // Only fires when the pointer actually exits the top edge of the
      // document (relatedTarget null + clientY near 0), not on every
      // mouseout between elements.
      if (e.clientY > 0 || e.relatedTarget) return;
      triggeredRef.current = true;
      setOpen(true);
      try {
        window.sessionStorage.setItem(SEEN_KEY, '1');
      } catch {
        /* ignore */
      }
    };

    document.addEventListener('mouseout', onMouseOut);
    return () => document.removeEventListener('mouseout', onMouseOut);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cd.expired]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const t = window.setTimeout(() => {
      const node = dialogRef.current;
      if (!node) return;
      (getFocusable(node)[0] || node).focus();
    }, 0);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = getFocusable(dialogRef.current);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);

    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, close]);

  if (!open || cd.expired) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cyber-week-modal-title"
        className="fx-holo-border landing-card relative w-full max-w-3xl rounded-3xl p-6 sm:p-10"
      >
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/70 transition hover:bg-white/20 hover:text-white"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4">
            <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </button>

        <span className="inline-flex rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-3 py-1 text-xs font-black uppercase tracking-wider text-black">
          Before you go
        </span>
        <h2 id="cyber-week-modal-title" className="mt-4 text-3xl font-black tracking-tight text-white sm:text-4xl">
          Cyber Week pricing is still on the table.
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-6 text-white/60">
          GO AI, SmartWarmupAI, Video Outreach, and Viral Studio — bundled, normally ${CYBER_WEEK.normalPrice}.
        </p>
        {!cd.expired && (
          <p className="mt-2 text-sm font-semibold text-cyan-200">
            Ends in {cd.days}d {pad(cd.hours)}h {pad(cd.minutes)}m {pad(cd.seconds)}s
          </p>
        )}

        {/* Pricing table */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <a
            href={CYBER_WEEK.annualLink}
            className="fx-shine flex flex-col items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04] px-6 py-5 text-center transition hover:bg-white/[0.08]"
          >
            <span className="text-3xl font-black text-white">
              ${CYBER_WEEK.annualPrice}
              <span className="text-base font-semibold text-white/50">/yr</span>
            </span>
            <span className="mt-1 text-xs font-semibold uppercase tracking-wide text-white/50">Annual — everything included</span>
          </a>
          <a
            href={CYBER_WEEK.lifetimeLink}
            className="fx-shine relative flex flex-col items-center justify-center rounded-2xl bg-gradient-to-r from-cyan-400 to-purple-500 px-6 py-5 text-center text-black transition hover:opacity-90"
          >
            <span className="absolute -top-2.5 right-4 rounded-full bg-black px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-cyan-300">
              Save ${CYBER_WEEK.lifetimeSavings}
            </span>
            <span className="text-3xl font-black">
              ${CYBER_WEEK.lifetimePrice}
              <span className="text-base font-semibold text-black/60"> once</span>
            </span>
            <span className="mt-1 text-xs font-semibold uppercase tracking-wide text-black/70">Lifetime — never pay again</span>
          </a>
        </div>

        {/* Full feature / function breakdown */}
        <div className="mt-8 grid gap-6 border-t border-white/10 pt-6 sm:grid-cols-2">
          {CYBER_WEEK_FUNCTIONS.map((group) => (
            <div key={group.group}>
              <h3 className="text-sm font-bold text-cyan-200">{group.group}</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-white/65">
                {group.items.map((item) => (
                  <li key={item} className="flex gap-2">
                    <svg viewBox="0 0 16 16" aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300">
                      <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <p className="mt-6 text-center text-xs text-white/40">No tax collected at checkout. One-time or annual — cancel anytime on the annual plan.</p>
      </div>
    </div>
  );
}
