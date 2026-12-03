'use client';
import { useEffect, useRef, useState } from 'react';
import { CYBER_WEEK, INACTIVE_OFFER, formatPrice, type CyberWeekStatus } from '@/lib/cyberWeek';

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

const SALE = formatPrice(CYBER_WEEK.salePrice);
const REGULAR = formatPrice(CYBER_WEEK.regularPrice);

function seatsText(o: CyberWeekStatus) {
  return o.seatsLeft === 1 ? 'Only 1 seat left' : `Only ${o.seatsLeft} of ${o.seatsTotal} seats left`;
}

/** Top-of-page banner. */
export function CyberWeekBanner() {
  const offer = useCyberWeek();
  if (!offer.active) return null;
  return (
    <div
      data-testid="cyber-week-banner"
      className="relative z-[60] bg-gradient-to-r from-purple-600 via-fuchsia-500 to-cyan-400 px-4 py-2 text-center text-sm font-bold text-black"
    >
      <span className="mr-2 rounded-full bg-black px-2 py-0.5 text-xs uppercase tracking-wider text-white">Cyber Week</span>
      {CYBER_WEEK.percentOff}% off Pro lifetime — {SALE} instead of {REGULAR}. {seatsText(offer)}.{' '}
      <a href="#pricing" className="underline underline-offset-2">Claim yours</a>
    </div>
  );
}

/** Start checkout. Shared by the pricing card and the popup. */
export async function startCheckout(withOffer: boolean): Promise<void> {
  const res = await fetch('/api/stripe/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan: 'pro_lifetime', ...(withOffer ? { offer: CYBER_WEEK.offerId } : {}) }),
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
  const [loading, setLoading] = useState(false);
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

  const claim = async () => {
    setLoading(true);
    setError(null);
    try {
      await startCheckout(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4"
      onClick={(e) => e.target === e.currentTarget && setOpen(false)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cw-title"
        tabIndex={-1}
        className="relative w-full max-w-md rounded-3xl border border-white/15 bg-[#0b0b10] p-8 text-center text-white shadow-2xl outline-none"
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-full p-2 text-white/60 hover:text-white"
        >
          ✕
        </button>
        <span className="rounded-full bg-gradient-to-r from-purple-500 to-cyan-400 px-3 py-1 text-xs font-black uppercase tracking-wider text-black">
          Cyber Week
        </span>
        <h2 id="cw-title" className="mt-4 text-3xl font-black">Before you go — {CYBER_WEEK.percentOff}% off</h2>
        <p className="mt-3 text-white/65">Every studio, yours for life, one payment.</p>
        <p className="mt-5 text-5xl font-black">
          {SALE} <span className="text-2xl font-semibold text-white/40 line-through">{REGULAR}</span>
        </p>
        <p className="mt-3 text-sm font-semibold text-fuchsia-300">{seatsText(offer)}</p>
        <button
          type="button"
          onClick={claim}
          disabled={loading}
          className="mt-6 w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-purple-500 px-6 py-4 text-lg font-black text-black transition hover:opacity-90 disabled:opacity-70"
        >
          {loading ? 'Redirecting to checkout…' : `Claim ${SALE} lifetime`}
        </button>
        {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
        <button type="button" onClick={() => setOpen(false)} className="mt-4 text-sm text-white/45 hover:text-white/70">
          No thanks
        </button>
      </div>
    </div>
  );
}
