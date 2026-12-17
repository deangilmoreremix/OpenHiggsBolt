'use client';
import { useEffect, useRef, useState } from 'react';
import { formatUpgradePrice, type UpgradeOption, type UpgradeProduct } from '@/data/upgradePricing';
import { upgradeContentFor } from '@/data/upgradeContent';
import { startUpgradeCheckout } from '@/lib/upgradeCheckout';

const seenKey = (id: string) => `offer-exit-seen:${id}`;

/** True once per session per offer: the mouse leaves through the top of the window, or (touch) the tab is hidden after a minute. */
export function useExitIntent(id: string, onExit: () => void) {
  const armedAt = useRef(0);
  const cb = useRef(onExit);
  cb.current = onExit;
  useEffect(() => {
    try {
      if (sessionStorage.getItem(seenKey(id))) return;
    } catch {
      /* private mode: show anyway, once per page load */
    }
    armedAt.current = Date.now();
    const cleanup = () => {
      document.removeEventListener('mouseout', onLeave);
      document.removeEventListener('visibilitychange', onHidden);
    };
    const fire = () => {
      try {
        sessionStorage.setItem(seenKey(id), '1');
      } catch {}
      cleanup();
      cb.current();
    };
    const onLeave = (e: MouseEvent) => {
      if (e.clientY <= 0 && !e.relatedTarget && Date.now() - armedAt.current > 4000) fire();
    };
    const onHidden = () => {
      if (document.visibilityState === 'hidden' && Date.now() - armedAt.current > 60000) fire();
    };
    document.addEventListener('mouseout', onLeave);
    document.addEventListener('visibilitychange', onHidden);
    return cleanup;
  }, [id]);
}

/**
 * Exit pop-up for one offer, in the Cyber Week pop-up's layout: what you would leave behind on the left, the price
 * and the buy buttons always in view on the right.
 */
export default function OfferExitPopup({ product }: { product: UpgradeProduct }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useExitIntent(product.id, () => setOpen(true));
  // Every feature by name, grouped as in the pricing pop-up; falls back to the short catalog list.
  const content = upgradeContentFor(product.id);
  const groups = content ? content.groups.map((g) => ({ group: g.title, items: g.items.map((i) => i.name) })) : product.features;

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

  if (!open) return null;

  const buy = async (o: UpgradeOption) => {
    setBusy(o.id);
    setError(null);
    try {
      await startUpgradeCheckout(product, o);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      setBusy(null);
    }
  };

  return (
    <div
      data-testid="offer-exit-popup"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-4"
      onClick={(e) => e.target === e.currentTarget && setOpen(false)}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="offer-exit-title"
        tabIndex={-1}
        className="relative flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0a0a10] text-white shadow-2xl shadow-fuchsia-500/25 outline-none lg:max-w-5xl lg:flex-row"
      >
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close"
          className="absolute right-4 top-4 z-20 rounded-full bg-black/40 p-2 text-white/60 hover:text-white"
        >
          ✕
        </button>

        <section className="relative flex min-h-0 flex-1 flex-col">
          <div aria-hidden="true" className="pointer-events-none absolute -top-32 left-1/3 h-64 w-[36rem] -translate-x-1/2 rounded-full bg-fuchsia-600/25 blur-3xl" />
          <div className="relative px-6 pb-3 pt-7 text-center sm:px-8 lg:text-left">
            <span className="rounded-full bg-gradient-to-r from-purple-500 to-cyan-400 px-3 py-1 text-xs font-black uppercase tracking-wider text-black">
              {product.name}
            </span>
            <h2 id="offer-exit-title" className="mt-3 text-2xl font-black tracking-tight sm:text-3xl lg:pr-10">
              Before you go — see what you’d leave behind
            </h2>
            <p className="mt-2 text-sm text-white/60 sm:text-base">{product.sub}</p>
          </div>
          <div className="relative min-h-0 flex-1 overflow-y-auto px-6 pb-5 sm:px-8">
            <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-fuchsia-300">You’d miss out on all of this</h3>
            <div className="mt-2 grid gap-4 sm:grid-cols-2">
              {groups.map((g) => (
                <section key={g.group} aria-label={g.group}>
                  <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">{g.group}</h4>
                  <ul className="mt-2 divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.03]">
                    {g.items.map((f) => (
                      <li key={f} className="flex items-start gap-2 px-3 py-2.5 text-sm text-white/85">
                        <span aria-hidden="true" className="text-emerald-300">✓</span>
                        {f}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </section>

        <aside className="relative border-t border-white/10 bg-gradient-to-b from-[#15111f] to-[#0b0b12] px-6 pb-5 pt-5 lg:flex lg:w-[360px] lg:shrink-0 lg:flex-col lg:justify-center lg:border-l lg:border-t-0 lg:px-7 lg:py-8">
          <p className="text-center text-xs font-bold uppercase tracking-wider text-cyan-200">Your price</p>
          <div className="mt-3 grid gap-3">
            {product.options.map((o) => (
              <div
                key={o.id}
                className={`relative rounded-2xl border p-4 text-center ${o.highlight ? 'border-2 border-cyan-400/70 bg-gradient-to-b from-cyan-400/10 to-purple-500/10' : 'border-white/15 bg-white/[0.03]'}`}
              >
                {o.highlight && product.options.length > 1 && (
                  <span className="absolute -top-2.5 left-4 rounded-full bg-cyan-300 px-2.5 py-0.5 text-[10px] font-black uppercase text-black">Best value</span>
                )}
                <p className="text-xs font-semibold uppercase tracking-wider text-white/60">{o.label}</p>
                <p className="text-3xl font-black">
                  {formatUpgradePrice(o.price)}
                  <span className="ml-1 text-sm font-semibold text-white/60">{o.period}</span>
                </p>
                {o.blurb && <p className="mt-1 text-xs text-cyan-200">{o.blurb}</p>}
                <button
                  type="button"
                  onClick={() => buy(o)}
                  disabled={busy !== null}
                  className={`mt-3 w-full rounded-xl px-5 py-3 text-base font-black transition disabled:opacity-70 ${o.highlight ? 'bg-gradient-to-r from-cyan-400 to-purple-500 text-black hover:opacity-90' : 'border border-white/25 bg-white/10 text-white hover:bg-white/15'}`}
                >
                  {busy === o.id ? 'Redirecting to checkout…' : `Get ${o.label} — ${formatUpgradePrice(o.price)}`}
                </button>
              </div>
            ))}
          </div>
          {error && (
            <p role="alert" className="mt-3 text-center text-sm text-red-300">
              {error}
            </p>
          )}
          <p className="mt-3 text-center text-xs text-white/40">
            Secure checkout by Stripe.{' '}
            <button type="button" onClick={() => setOpen(false)} className="underline hover:text-white/70">
              No thanks, maybe later
            </button>
          </p>
        </aside>
      </div>
    </div>
  );
}
