'use client';
import { formatUpgradePrice, type UpgradeProduct } from '@/data/upgradePricing';

/** The "Upgrade" call to action shown under a demo or deep dive for a paid add-on: its name, price and a button that opens the pricing pop-up. */
export default function UpgradeCta({ product, onOpen }: { product: UpgradeProduct; onOpen: () => void }) {
  return (
    <div data-testid="upgrade-cta" className="mt-6 rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-cyan-400/10 to-purple-500/10 p-5">
      <p className="text-xs font-bold uppercase tracking-wider text-cyan-200">Upgrade</p>
      <p className="mt-1 text-lg font-black text-white">{product.name}</p>
      <p className="mt-1 text-sm text-white/60">
        {product.options.map((o) => `${formatUpgradePrice(o.price)}${o.period ? ` ${o.period}` : ''}`).join(' or ')}
      </p>
      <button
        type="button"
        onClick={onOpen}
        className="mt-4 inline-flex rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-6 py-3 text-sm font-bold text-black transition hover:opacity-90"
      >
        See every feature and buy
      </button>
    </div>
  );
}
