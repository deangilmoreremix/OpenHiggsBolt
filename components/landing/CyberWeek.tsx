'use client';
import { useEffect, useRef, useState } from 'react';
import { FeaturePriceList } from './FeaturePriceList';
import { CyberWeekUrgency } from './CyberWeekUrgency';
import {
  CYBER_UPGRADES,
  CYBER_WEEK,
  INACTIVE_OFFER,
  UPGRADES_TOTAL_VALUE,
  TOTAL_VALUE,
  timeLeft,
  formatPrice,
  type CyberWeekStatus,
} from '@/lib/cyberWeek';

let pending: Promise<CyberWeekStatus> | null = null;

/** One shared fetch for the banner, the pricing card and the popup. */
function loadOffer(): Promise<CyberWeekStatus> {
  pending ??= fetch('/api/cyber-week')
    .then((r) => (r.ok ? r.json() : INACTIVE_OFFER))
    .catch(() => INACTIVE_OFFER);
  return pending;
}

/** The live Cyber Week offer. Inactive until the server confirms seats are left. */
export function useCyberWeek(): CyberWeekStatus {
  const [offer, setOffer] = useState<CyberWeekStatus>(INACTIVE_OFFER);
  useEffect(() => {
    let alive = true;
    loadOffer().then((o) => alive && setOffer(o));
    return () => {
      alive = false;
    };
  }, []);
  return offer;
}

const LIFETIME = formatPrice(CYBER_WEEK.lifetimePrice);
const YEARLY = formatPrice(CYBER_WEEK.yearlyPrice);
const REGULAR = formatPrice(CYBER_WEEK.regularPrice);
const TOTAL = formatPrice(TOTAL_VALUE);
const UPGRADE_VALUE = formatPrice(CYBER_WEEK.upgradeValue);

/** Scrolling top-of-page banner (a marquee; static under reduced motion). */
export function CyberWeekBanner() {
  const offer = useCyberWeek();
  if (!offer.active) return null;
  const message = (
    <span className="mx-8 inline-flex items-center gap-3">
      <span className="rounded-full bg-black px-2 py-0.5 text-xs uppercase tracking-wider text-white">Cyber Week</span>
      <span>
        {LIFETIME} lifetime <s className="opacity-60">{TOTAL}/yr value</s>
        {offer.yearly ? ` or ${YEARLY}/year` : ''} — every upgrade included
      </span>
      <span aria-hidden="true">✦</span>
      <span>{CYBER_UPGRADES.map((u) => u.name).join(' + ')} — {formatPrice(UPGRADES_TOTAL_VALUE)}/yr of value</span>
      <span aria-hidden="true">✦</span>
      {offer.seatsLeft !== null && (
        <>
          <span>Only {offer.seatsLeft} {offer.seatsLeft === 1 ? 'spot' : 'spots'} left</span>
          <span aria-hidden="true">✦</span>
        </>
      )}
      {timeLeft(offer.endsAt) && (
        <>
          <span>Ends in {timeLeft(offer.endsAt)}</span>
          <span aria-hidden="true">✦</span>
        </>
      )}
      <a href="#pricing" className="underline underline-offset-2">Claim yours</a>
    </span>
  );
  return (
    <div
      data-testid="cyber-week-banner"
      className="cw-marquee relative z-[60] overflow-hidden bg-gradient-to-r from-purple-600 via-fuchsia-500 to-cyan-400 py-2 text-sm font-bold text-black"
    >
      <div className="cw-marquee-track flex w-max whitespace-nowrap">
        {message}
        <span aria-hidden="true">{message}</span>
        <span aria-hidden="true">{message}</span>
        <span aria-hidden="true">{message}</span>
      </div>
    </div>
  );
}

/** A call-to-action button for the landing page that carries the offer. Renders nothing while the offer is off. */
export function CyberWeekCta({ className = '', label }: { className?: string; label?: string }) {
  const offer = useCyberWeek();
  if (!offer.active) return null;
  return (
    <a
      href="#pricing"
      data-testid="cyber-week-cta"
      className={`fx-shine inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-gradient-to-r from-fuchsia-500 via-purple-500 to-cyan-400 px-6 py-3 text-sm font-black text-black shadow-lg shadow-fuchsia-500/30 transition hover:opacity-90 ${className}`}
    >
      {label ?? `Cyber Week: ${LIFETIME} lifetime + 4 upgrades`}
    </a>
  );
}

/** Start checkout. Shared by the pricing card and the popup. */
export async function startCheckout(withOffer: boolean, billing: 'lifetime' | 'yearly' = 'lifetime'): Promise<void> {
  if (withOffer) {
    const offer = await loadOffer();
    if (offer.links) {
      window.location.href = offer.links[billing];
      return;
    }
  }
  const res = await fetch('/api/stripe/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan: 'pro_lifetime', ...(withOffer ? { offer: CYBER_WEEK.offerId, billing } : {}) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.url) throw new Error(data?.error || 'Checkout failed');
  window.location.href = data.url;
}

const SEEN_KEY = 'cyber-week-popup-seen';

/**
 * Pop-up shown once per session when the visitor is about to leave (mouse
 * heads for the browser chrome on desktop; the tab being hidden after a
 * minute on the page on touch devices).
 */
export function CyberWeekExitPopup() {
  const offer = useCyberWeek();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<'lifetime' | 'yearly' | null>(null);
  const [count, setCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const armedAt = useRef(0);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!offer.active) return;
    try {
      if (sessionStorage.getItem(SEEN_KEY)) return;
    } catch {
      /* private mode: show anyway, once per page load */
    }
    armedAt.current = Date.now();
    const show = () => {
      setOpen(true);
      try {
        sessionStorage.setItem(SEEN_KEY, '1');
      } catch {}
      cleanup();
    };
    const onLeave = (e: MouseEvent) => {
      if (e.clientY <= 0 && !e.relatedTarget && Date.now() - armedAt.current > 4000) show();
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden' && Date.now() - armedAt.current > 60000) show();
    };
    const cleanup = () => {
      document.removeEventListener('mouseout', onLeave);
      document.removeEventListener('visibilitychange', onHidden);
    };
    document.addEventListener('mouseout', onLeave);
    document.addEventListener('visibilitychange', onHidden);
    return cleanup;
  }, [offer.active]);

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open]);

  if (!open || !offer.active) return null;

  const claim = async (billing: 'lifetime' | 'yearly') => {
    setBusy(billing);
    setError(null);
    try {
      await startCheckout(true, billing);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-4"
      onClick={(e) => e.target === e.currentTarget && setOpen(false)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cw-title"
        tabIndex={-1}
        className="relative flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0a0a10] text-white shadow-2xl shadow-fuchsia-500/25 outline-none lg:h-[min(780px,94vh)] lg:max-w-6xl lg:flex-row"
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close"
          className="absolute right-4 top-4 z-20 rounded-full bg-black/40 p-2 text-white/60 hover:text-white lg:right-[406px]"
        >
          ✕
        </button>

        {/* Left: what you'd miss */}
        <section className="relative flex min-h-0 flex-1 flex-col">
          <div aria-hidden="true" className="pointer-events-none absolute -top-32 left-1/3 h-64 w-[36rem] -translate-x-1/2 rounded-full bg-fuchsia-600/25 blur-3xl" />
          <div className="relative px-6 pb-3 pt-7 text-center sm:px-8 lg:text-left">
            <span className="rounded-full bg-gradient-to-r from-purple-500 to-cyan-400 px-3 py-1 text-xs font-black uppercase tracking-wider text-black">
              Cyber Week
            </span>
            <h2 id="cw-title" className="mt-3 text-2xl font-black tracking-tight sm:text-3xl lg:pr-10 lg:text-4xl">
              Before you go — see what you’d leave behind
            </h2>
            <p className="mt-2 text-sm text-white/60 sm:text-base">
              Leave now and the Cyber Week price goes with you. Buying later means {REGULAR} for Pro, plus {UPGRADE_VALUE}/yr
              for each upgrade.
            </p>
          </div>
          <div className="relative min-h-0 flex-1 overflow-y-auto px-6 pb-4 sm:px-8">
            <CyberWeekUrgency offer={offer} className="mb-4 lg:hidden" />
            <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-fuchsia-300">You’d miss out on all of this</h3>
            <div className="mt-2">
              <FeaturePriceList compact onCount={setCount} />
            </div>
          </div>
        </section>

        {/* Right: the offer and the buy buttons, always in view */}
        <aside className="relative border-t border-white/10 bg-gradient-to-b from-[#15111f] to-[#0b0b12] px-6 pb-4 pt-4 lg:flex lg:w-[390px] lg:shrink-0 lg:flex-col lg:justify-start lg:overflow-y-auto lg:[&>*:first-child]:mt-auto lg:[&>*:last-child]:mb-auto lg:border-l lg:border-t-0 lg:px-7 lg:py-8">
          <div className="hidden lg:block">
            <CyberWeekUrgency offer={offer} />
            <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-center">
              <p className="text-sm text-white/60">
                Total value{count ? `: ${count} features at ${UPGRADE_VALUE}/yr each` : ''}
              </p>
              <p className="mt-1 text-3xl font-black text-white/40">
                <s>{count ? `${formatPrice(count * CYBER_WEEK.upgradeValue)}/yr` : '…'}</s>
              </p>
              <p className="mt-2 text-xs font-bold uppercase tracking-wider text-cyan-200">Your Cyber Week price</p>
            </div>
          </div>

          <div className={`grid gap-2 sm:gap-3 lg:mt-4 ${offer.yearly ? 'grid-cols-2 lg:grid-cols-1' : ''}`}>
            <div className="relative rounded-2xl border-2 border-cyan-400/70 bg-gradient-to-b from-cyan-400/10 to-purple-500/10 p-3 text-center sm:p-4">
              <span className="absolute -top-2.5 left-3 rounded-full bg-cyan-300 px-2.5 py-0.5 text-[10px] font-black uppercase text-black sm:left-4">
                Best value
              </span>
              <p className="text-xs font-semibold text-white/50 sm:text-sm">
                Total value <s className="text-white/60">{TOTAL}/yr</s>
              </p>
              <p className="text-2xl font-black sm:text-3xl">
                {LIFETIME}
                <span className="block text-xs font-semibold text-white/60 sm:ml-2 sm:inline sm:text-sm">one-time, yours for life</span>
              </p>
              <button
                type="button"
                onClick={() => claim('lifetime')}
                disabled={busy !== null}
                className="mt-2 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 px-3 py-2.5 text-sm font-black text-black transition hover:opacity-90 disabled:opacity-70 sm:mt-3 sm:px-5 sm:py-3 sm:text-base"
              >
                {busy === 'lifetime' ? 'Redirecting to checkout…' : `Get lifetime — ${LIFETIME}`}
              </button>
            </div>
            {offer.yearly && (
              <div className="rounded-2xl border border-white/15 bg-white/[0.03] p-3 text-center sm:p-4">
                <p className="text-2xl font-black sm:text-3xl">
                  {YEARLY}
                  <span className="ml-1 text-sm font-semibold text-white/50 sm:text-base">/year</span>
                  <span className="block text-xs font-semibold text-white/60 sm:ml-2 sm:inline sm:text-sm">cancel any time</span>
                </p>
                <button
                  type="button"
                  onClick={() => claim('yearly')}
                  disabled={busy !== null}
                  className="mt-2 w-full rounded-xl border border-white/25 bg-white/10 px-3 py-2.5 text-sm font-black text-white transition hover:bg-white/15 disabled:opacity-70 sm:mt-3 sm:px-5 sm:py-3 sm:text-base"
                >
                  {busy === 'yearly' ? 'Redirecting to checkout…' : `Start yearly — ${YEARLY}/yr`}
                </button>
              </div>
            )}
          </div>
          {error && <p role="alert" className="mt-3 text-center text-sm text-red-300">{error}</p>}
          <p className="mt-3 text-center text-xs text-white/40">
            30-day money-back guarantee.{' '}
            <button type="button" onClick={() => setOpen(false)} className="underline hover:text-white/70">
              No thanks, I’ll pay full price later
            </button>
          </p>
        </aside>
      </div>
    </div>
  );
}
