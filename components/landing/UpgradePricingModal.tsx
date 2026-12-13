'use client';
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { formatUpgradePrice, type UpgradeOption, type UpgradeProduct } from '@/data/upgradePricing';
import { upgradeContentFor } from '@/data/upgradeContent';
import { startUpgradeCheckout } from '@/lib/upgradeCheckout';

const Check = () => (
  <svg className="mt-1 shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22d3ee" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const SectionTitle = ({ id, children }: { id: string; children: string }) => (
  <h3 id={id} className="text-xl font-black tracking-tight text-white sm:text-2xl">
    {children}
  </h3>
);

const priceLine = (o: UpgradeOption) => `${formatUpgradePrice(o.price)}${o.billing === 'once' ? '' : o.period}`;

/**
 * Pricing and sign-off pop-up for one upgrade, opened from its demo. It reads like the studio demo pages: what it
 * is, who it is for, every feature explained, how it works, how people use it, the questions people ask and the
 * honest limits, then the plans with a Stripe checkout button for each. The price and buy buttons stay in view in
 * the header while you read.
 */
export default function UpgradePricingModal({ product, onClose }: { product: UpgradeProduct; onClose: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const content = upgradeContentFor(product.id);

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
      await startUpgradeCheckout(product, option);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Checkout failed.');
      setBusy(null);
    }
  };

  const goToPlans = () => document.getElementById(`plans-${product.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${product.name} pricing`}
        data-testid="upgrade-pricing-modal"
        className="relative flex max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0a0a0a] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: name and price stay in view while the page scrolls. */}
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-white/10 bg-[#0d0d12] py-3 pl-4 pr-14 sm:pl-6 sm:pr-14">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-300">Upgrade</p>
            <h2 className="truncate text-lg font-black text-white sm:text-xl">{product.name}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {product.options.map((o) => (
              <button
                key={o.id}
                type="button"
                data-testid={`header-buy-${o.id}`}
                onClick={() => buy(o)}
                disabled={busy !== null}
                className={`rounded-full px-4 py-2 text-xs font-bold transition-opacity hover:opacity-90 disabled:opacity-60 sm:text-sm ${
                  o.highlight ? 'bg-gradient-to-r from-cyan-400 to-purple-500 text-black' : 'border border-white/20 text-white'
                }`}
              >
                {busy === o.id ? 'Opening checkout…' : `${o.label} — ${priceLine(o)}`}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg text-white/50 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </header>

        <div className="overflow-y-auto px-4 pb-8 pt-6 sm:px-8" data-testid="upgrade-pricing-body">
          {/* Overview */}
          <section aria-labelledby={`about-${product.id}`}>
            <p className="text-sm font-semibold text-cyan-200">{product.tagline}</p>
            <h3 id={`about-${product.id}`} className="mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">
              {product.headline}
            </h3>
            {(content?.intro ?? [product.sub]).map((p) => (
              <p key={p} className="mt-4 max-w-3xl text-base leading-7 text-white/70">
                {p}
              </p>
            ))}
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={goToPlans}
                className="rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-6 py-3 text-sm font-bold text-black transition hover:opacity-90"
              >
                See plans and buy
              </button>
            </div>
          </section>

          {content && (
            <>
              {/* Who it is for */}
              <section className="mt-10" aria-labelledby={`for-${product.id}`}>
                <SectionTitle id={`for-${product.id}`}>Who it’s for</SectionTitle>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {content.forYou.map((t) => (
                    <li key={t} className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm leading-6 text-white/80">
                      <Check />
                      {t}
                    </li>
                  ))}
                </ul>
              </section>

              {/* Every feature */}
              <section className="mt-12" aria-labelledby={`features-${product.id}`}>
                <SectionTitle id={`features-${product.id}`}>Everything that’s included</SectionTitle>
                <p className="mt-2 text-sm text-white/50">Every feature, explained the way it works in the app.</p>
                <div className="mt-6 space-y-8">
                  {content.groups.map((g) => (
                    <div key={g.title} data-testid="feature-group">
                      <h4 className="text-sm font-bold uppercase tracking-[0.18em] text-cyan-300">{g.title}</h4>
                      {g.blurb && <p className="mt-1 text-sm text-white/50">{g.blurb}</p>}
                      <ul className="mt-3 grid gap-3 md:grid-cols-2">
                        {g.items.map((f) => (
                          <li key={f.name} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                            <p className="flex items-start gap-2 text-sm font-bold text-white">
                              <Check />
                              {f.name}
                            </p>
                            <p className="mt-1 pl-6 text-sm leading-6 text-white/65">{f.text}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>

              {/* How it works */}
              <section className="mt-12" aria-labelledby={`how-${product.id}`}>
                <SectionTitle id={`how-${product.id}`}>How it works</SectionTitle>
                <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {content.steps.map((s, i) => (
                    <li key={s.name} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-purple-500 text-xs font-black text-black">{i + 1}</span>
                      <p className="mt-3 text-sm font-bold text-white">{s.name}</p>
                      <p className="mt-1 text-sm leading-6 text-white/65">{s.text}</p>
                    </li>
                  ))}
                </ol>
              </section>

              {/* Ways to use it */}
              <section className="mt-12" aria-labelledby={`use-${product.id}`}>
                <SectionTitle id={`use-${product.id}`}>Ways to use it</SectionTitle>
                <ul className="mt-5 grid gap-3 md:grid-cols-2">
                  {content.useCases.map((u) => (
                    <li key={u.name} className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                      <p className="text-sm font-bold text-white">{u.name}</p>
                      <p className="mt-1 text-sm leading-6 text-white/65">{u.text}</p>
                    </li>
                  ))}
                </ul>
              </section>

              {/* FAQ */}
              <section className="mt-12" aria-labelledby={`faq-${product.id}`}>
                <SectionTitle id={`faq-${product.id}`}>Questions people ask</SectionTitle>
                <div className="mt-5 divide-y divide-white/10 rounded-xl border border-white/10">
                  {content.faqs.map((f) => (
                    <details key={f.q} className="group p-4">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-white">
                        {f.q}
                        <span aria-hidden="true" className="text-white/40 transition-transform group-open:rotate-45">
                          +
                        </span>
                      </summary>
                      <p className="mt-2 text-sm leading-6 text-white/65">{f.a}</p>
                    </details>
                  ))}
                </div>
              </section>

              {/* Honest limits */}
              <section className="mt-12" aria-labelledby={`know-${product.id}`}>
                <SectionTitle id={`know-${product.id}`}>Good to know</SectionTitle>
                <ul className="mt-4 space-y-2">
                  {content.goodToKnow.map((t) => (
                    <li key={t} className="flex items-start gap-2 text-sm leading-6 text-white/65">
                      <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-white/40" />
                      {t}
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}

          {/* Plans */}
          <section id={`plans-${product.id}`} className="mt-12 scroll-mt-4" aria-labelledby={`plans-title-${product.id}`}>
            <SectionTitle id={`plans-title-${product.id}`}>Choose your plan</SectionTitle>
            <div className={`mt-5 grid gap-3 ${product.options.length > 1 ? 'sm:grid-cols-2' : ''}`}>
              {product.options.map((o) => (
                <div
                  key={o.id}
                  data-testid={`price-${o.id}`}
                  className={`flex flex-col rounded-2xl border p-5 ${o.highlight ? 'border-cyan-400/50 bg-cyan-400/[0.06]' : 'border-white/10 bg-white/[0.03]'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-black uppercase tracking-widest text-white">{o.label}</h4>
                    {o.blurb && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200">{o.blurb}</span>}
                  </div>
                  <p className="mt-2 text-4xl font-black text-white">
                    {formatUpgradePrice(o.price)} <span className="text-sm font-semibold text-white/60">{o.period}</span>
                  </p>
                  {o.features && (
                    <ul className="mt-3 space-y-1 text-sm text-white/70">
                      {o.features.map((f) => (
                        <li key={f}>+ {f}</li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    onClick={() => buy(o)}
                    disabled={busy !== null}
                    className="mt-5 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-purple-500 py-3 text-sm font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-60"
                  >
                    {busy === o.id ? 'Opening checkout…' : `Buy ${o.label} — ${priceLine(o)}`}
                  </button>
                </div>
              ))}
            </div>
            {error && (
              <p role="alert" className="mt-3 text-center text-sm text-red-400">
                {error}
              </p>
            )}
            <p className="mt-3 text-center text-xs text-white/40">
              Secure checkout by Stripe.{' '}
              {product.options.some((o) => o.billing !== 'once') ? 'Subscriptions renew until you cancel; cancel any time.' : 'One payment, no renewals.'}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
