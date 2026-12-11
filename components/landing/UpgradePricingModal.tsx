'use client';
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { formatUpgradePrice, type UpgradeOption, type UpgradeProduct } from '@/data/upgradePricing';

/** Starts Stripe checkout for one option of one upgrade and sends the browser to it. */
async function startCheckout(product: UpgradeProduct, option: UpgradeOption): Promise<string> {
  const reseller = product.checkout === 'reseller';
  const res = await fetch(reseller ? '/api/reseller/checkout' : '/api/stripe/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(reseller ? { package: option.id } : { product: product.id, billing: option.billing }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.url) {
    throw new Error(data?.error && typeof data.error === 'string' && !/^[A-Z_]+$/.test(data.error) ? data.error : 'Checkout is unavailable right now. Please try again.');
  }
  window.location.href = data.url;
  return data.url;
}

/**
 * Pricing and sign-off pop-up for one upgrade: every feature, the current price of each billing option and a
 * Stripe checkout button for each.
 */
export default function UpgradePricingModal({ product, onClose }: { product: UpgradeProduct; onClose: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const buy = async (option: UpgradeOption) => {
    setBusy(option.id);
    setError(null);
    try {
      await startCheckout(product, option);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Checkout failed.');
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${product.name} pricing`}
        data-testid="upgrade-pricing-modal"
        className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-[#0a0a0a] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X size={18} />
        </button>

        <p className="text-xs font-bold uppercase tracking-[0.25em] text-cyan-300">Upgrade</p>
        <h2 className="mt-1 text-2xl font-black text-white">{product.name}</h2>
        <p className="mt-1 text-sm text-white/60">{product.tagline}</p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {product.features.map((g) => (
            <section key={g.group} aria-label={g.group}>
              <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">{g.group}</h3>
              <ul className="mt-2 space-y-1.5">
                {g.items.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-white/80">
                    <svg className="mt-0.5 shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    {f}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className={`mt-6 grid gap-3 ${product.options.length > 1 ? 'sm:grid-cols-2' : ''}`}>
          {product.options.map((o) => (
            <div
              key={o.id}
              data-testid={`price-${o.id}`}
              className={`flex flex-col rounded-2xl border p-4 ${o.highlight ? 'border-cyan-400/50 bg-cyan-400/[0.06]' : 'border-white/10 bg-white/[0.03]'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-black uppercase tracking-widest text-white">{o.label}</h4>
                {o.blurb && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200">{o.blurb}</span>}
              </div>
              <p className="mt-2 text-3xl font-black text-white">
                {formatUpgradePrice(o.price)} <span className="text-sm font-semibold text-white/60">{o.period}</span>
              </p>
              {o.features && (
                <ul className="mt-2 space-y-1 text-xs text-white/70">
                  {o.features.map((f) => (
                    <li key={f}>+ {f}</li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={() => buy(o)}
                disabled={busy !== null}
                className="mt-4 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 py-3 text-sm font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {busy === o.id ? 'Opening checkout…' : `Buy ${o.label} — ${formatUpgradePrice(o.price)}${o.billing === 'once' ? '' : o.period}`}
              </button>
            </div>
          ))}
        </div>

        {error && (
          <p role="alert" className="mt-3 text-center text-sm text-red-400">
            {error}
          </p>
        )}
        <p className="mt-4 text-center text-xs text-white/40">
          Secure checkout by Stripe.{' '}
          {product.options.some((o) => o.billing !== 'once') ? 'Subscriptions renew until you cancel; cancel any time.' : 'One payment, no renewals.'}
        </p>
      </div>
    </div>
  );
}
