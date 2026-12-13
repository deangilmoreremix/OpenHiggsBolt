'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { STUDIO_DEMOS, formatDemoLength } from '@/data/studioDemos';
import { STUDIO_DEEP_DIVES } from '@/data/studioDeepDives';
import { UPGRADE_PRODUCTS, formatUpgradePrice, type UpgradeOption, type UpgradeProduct } from '@/data/upgradePricing';
import { startUpgradeCheckout } from '@/lib/upgradeCheckout';
import OfferExitPopup from './OfferExitPopup';

const optionLabel = (o: UpgradeOption) => `${formatUpgradePrice(o.price)}${o.billing === 'once' ? '' : o.period}`;

/** The lead option: the highlighted one, else the first. */
const leadOption = (p: UpgradeProduct) => p.options.find((o) => o.highlight) ?? p.options[0];

function BuyButtons({ product, className = '' }: { product: UpgradeProduct; className?: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const buy = async (o: UpgradeOption) => {
    setBusy(o.id);
    setError(null);
    try {
      await startUpgradeCheckout(product, o);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Checkout failed.');
      setBusy(null);
    }
  };
  return (
    <div className={className}>
      <div className="grid gap-3 sm:grid-cols-2">
        {product.options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => buy(o)}
            disabled={busy !== null}
            data-testid={`buy-${o.id}`}
            className={`fx-shine rounded-xl px-5 py-3 text-base font-black transition disabled:opacity-70 ${o.highlight ? 'bg-gradient-to-r from-cyan-400 to-purple-500 text-black hover:opacity-90' : 'border border-white/25 bg-white/10 text-white hover:bg-white/15'}`}
          >
            {busy === o.id ? 'Redirecting to checkout…' : `Get ${o.label} — ${optionLabel(o)}`}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

/** A full sales page for one separately sold upgrade: video, features, pricing, CTAs, a sticky buy bar and an exit pop-up. */
export default function OfferPage({ product }: { product: UpgradeProduct }) {
  const dive = STUDIO_DEEP_DIVES.find((d) => d.id === product.deepDiveId);
  const demo = STUDIO_DEMOS.find((d) => product.demoIds.includes(d.id));
  const lead = leadOption(product);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const onScroll = () => setStuck(window.scrollY > 640);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const others = UPGRADE_PRODUCTS.filter((p) => p.id !== product.id);

  return (
    <main className="min-h-screen bg-[#050505] text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Link href="/" className="text-sm font-black tracking-tight text-white/80 hover:text-white">
          SmartVideo GO
        </Link>
        <a
          href="#pricing"
          data-testid="offer-cta-header"
          className="rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-5 py-2 text-sm font-black text-black hover:opacity-90"
        >
          Get {product.name} — {optionLabel(lead)}
        </a>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden px-5 pb-16 pt-8 text-center">
        <div aria-hidden="true" className="pointer-events-none absolute -top-40 left-1/2 h-72 w-[48rem] -translate-x-1/2 rounded-full bg-fuchsia-600/20 blur-3xl" />
        <p className="relative text-xs font-bold uppercase tracking-[0.3em] text-cyan-300">{product.name}</p>
        <h1 className="relative mx-auto mt-4 max-w-4xl text-4xl font-black tracking-tight sm:text-5xl lg:text-6xl">{product.headline}</h1>
        <p className="relative mx-auto mt-5 max-w-2xl text-lg leading-8 text-white/65">{product.sub}</p>
        <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3">
          <a
            href="#pricing"
            data-testid="offer-cta-hero"
            className="fx-shine rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-8 py-4 text-base font-black text-black shadow-lg shadow-cyan-400/20 hover:opacity-90"
          >
            Get it now — {optionLabel(lead)}
          </a>
          {dive && (
            <a href="#watch" className="rounded-full border border-white/25 px-8 py-4 text-base font-bold text-white hover:bg-white/10">
              Watch the full walkthrough
            </a>
          )}
        </div>

        {dive && (
          <div id="watch" className="relative mx-auto mt-12 max-w-4xl scroll-mt-8">
            <div className="overflow-hidden rounded-3xl border border-white/15 bg-black shadow-2xl shadow-fuchsia-500/10">
              <video className="aspect-video w-full bg-black" controls playsInline preload="none" poster={dive.posterSrc} aria-label={`${product.name} walkthrough`}>
                <source src={dive.videoSrc} type="video/mp4" />
              </video>
            </div>
            <p className="mt-3 text-xs text-white/40">
              A real walkthrough{dive.seconds > 0 ? ` (${formatDemoLength(dive.seconds)})` : ''} of every feature. It uses sample data and placeholder results.
            </p>
          </div>
        )}
      </section>

      {/* What's included */}
      <section className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-center text-3xl font-black tracking-tight sm:text-4xl">Everything that’s included</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {product.features.map((g) => (
            <div key={g.group} className="rounded-3xl border border-white/10 bg-white/[0.03] p-6">
              <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">{g.group}</h3>
              <ul className="mt-4 space-y-3">
                {g.items.map((f) => (
                  <li key={f} className="flex items-start gap-3 text-base text-white/85">
                    <span aria-hidden="true" className="mt-0.5 text-emerald-300">✓</span>
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 text-center">
          <a href="#pricing" data-testid="offer-cta-features" className="inline-flex rounded-full bg-white px-8 py-3 text-sm font-black text-black hover:bg-white/90">
            See pricing
          </a>
        </div>
      </section>

      {/* How it works */}
      {demo && (
        <section className="border-y border-white/10 bg-[#030303] px-5 py-16">
          <div className="mx-auto max-w-4xl text-center">
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">How it works</h2>
            <p className="mx-auto mt-4 max-w-2xl text-white/60">{demo.summary}</p>
            <ol className="mt-10 grid gap-4 text-left sm:grid-cols-3">
              {demo.steps.map((s, i) => (
                <li key={s} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-cyan-400 to-purple-500 text-sm font-black text-black">{i + 1}</span>
                  <p className="mt-3 text-base text-white/85">{s}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {/* Pricing */}
      <section id="pricing" className="mx-auto max-w-5xl scroll-mt-8 px-5 py-20">
        <h2 className="text-center text-3xl font-black tracking-tight sm:text-4xl">Choose your plan</h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-white/60">
          {product.options.some((o) => o.billing !== 'once') ? 'Subscriptions renew until you cancel. Cancel any time.' : 'One payment. No renewals.'}
        </p>
        <div className={`mt-10 grid gap-5 ${product.options.length > 1 ? 'md:grid-cols-2' : 'mx-auto max-w-md'}`}>
          {product.options.map((o) => (
            <div
              key={o.id}
              data-testid={`plan-${o.id}`}
              className={`relative rounded-3xl border p-7 text-center ${o.highlight ? 'border-2 border-cyan-400/70 bg-gradient-to-b from-cyan-400/10 to-purple-500/10' : 'border-white/15 bg-white/[0.03]'}`}
            >
              {o.highlight && product.options.length > 1 && (
                <span className="absolute -top-3 left-6 rounded-full bg-cyan-300 px-3 py-0.5 text-[11px] font-black uppercase text-black">Best value</span>
              )}
              <h3 className="text-sm font-black uppercase tracking-widest text-white/80">{o.label}</h3>
              <p className="mt-3 text-5xl font-black">
                {formatUpgradePrice(o.price)}
                <span className="ml-1 text-base font-semibold text-white/60">{o.period}</span>
              </p>
              {o.blurb && <p className="mt-2 text-sm text-cyan-200">{o.blurb}</p>}
              {o.features && (
                <ul className="mt-4 space-y-1 text-sm text-white/70">
                  {o.features.map((f) => (
                    <li key={f}>+ {f}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
        <BuyButtons product={product} className="mx-auto mt-8 max-w-3xl" />
        <p className="mt-4 text-center text-xs text-white/40">Secure checkout by Stripe.</p>
      </section>

      {/* More upgrades */}
      <section className="border-t border-white/10 px-5 py-16">
        <h2 className="text-center text-2xl font-black tracking-tight">More from SmartVideo GO</h2>
        <ul className="mx-auto mt-8 grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {others.map((p) => (
            <li key={p.id}>
              <Link href={`/offer/${p.id}`} className="block h-full rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition hover:border-cyan-400/40 hover:bg-white/[0.06]">
                <span className="block text-base font-bold text-white">{p.name}</span>
                <span className="mt-1 block text-sm text-white/55">{p.tagline}</span>
                <span className="mt-3 block text-sm font-bold text-cyan-300">From {optionLabel(p.options[p.options.length - 1])} →</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* Final CTA */}
      <section className="px-5 pb-28 pt-10 text-center">
        <h2 className="mx-auto max-w-3xl text-3xl font-black tracking-tight sm:text-4xl">{product.headline}</h2>
        <a
          href="#pricing"
          data-testid="offer-cta-final"
          className="fx-shine mt-8 inline-flex rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-10 py-4 text-lg font-black text-black hover:opacity-90"
        >
          Get {product.name} — {optionLabel(lead)}
        </a>
      </section>

      {/* Sticky buy bar */}
      <div
        data-testid="offer-sticky-bar"
        aria-hidden={!stuck}
        className={`fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-[#0a0a10]/95 px-4 py-3 backdrop-blur transition-transform duration-300 ${stuck ? 'translate-y-0' : 'translate-y-full'}`}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <p className="hidden text-sm font-bold text-white sm:block">
            {product.name} <span className="font-semibold text-white/60">· {optionLabel(lead)}</span>
          </p>
          <a href="#pricing" tabIndex={stuck ? 0 : -1} className="w-full rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-6 py-2.5 text-center text-sm font-black text-black hover:opacity-90 sm:w-auto">
            Get it now — {optionLabel(lead)}
          </a>
        </div>
      </div>

      <OfferExitPopup product={product} />
    </main>
  );
}
