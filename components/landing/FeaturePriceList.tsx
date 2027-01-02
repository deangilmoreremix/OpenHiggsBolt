'use client';
import { useEffect, useState } from 'react';
import { upgradeProductFor, type UpgradeProduct } from '@/data/upgradePricing';
import UpgradePricingModal from './UpgradePricingModal';
import { CYBER_UPGRADES, CYBER_WEEK, formatPrice } from '@/lib/cyberWeek';

type Item = { name: string; desc: string; upgrade?: UpgradeProduct };

/** Cyber Week upgrade ids that differ from the pricing catalog ids. */
const UPGRADE_CATALOG_ID: Record<string, string> = { go_viral_ai: 'go-viral', video_outreach: 'video-outreach', smart_ai_warmup: 'smart-warmup', smartvidsdr: 'smart-agent-sdr' };
type Group = { title: string; items: Item[] };

/** Studios that are sold as upgrades and listed under "Upgrades" instead. */
const UPGRADE_STUDIO_IDS = new Set(['go-ai-viral', 'smartwarmupai', 'video-outreach', 'agentsdr']);

/** Demos of bundled tools that are not a separately priced studio (they stay out of the priced list and the Cyber Week total). */
const UNPRICED_DEMO_IDS = new Set(['smartdownloader', 'voice', 'microdrama', 'smartchat', 'smartreports']);

/** Every feature of the app, grouped, then the upgrades. Loaded on demand: the data is large and only needed when the list shows. */
function useFeatureGroups(enabled: boolean): Group[] | null {
  const [groups, setGroups] = useState<Group[] | null>(null);
  useEffect(() => {
    if (!enabled || groups) return;
    let alive = true;
    import('@/data/studioDemos').then(({ STUDIO_DEMOS, STUDIO_DEMO_CATEGORIES }) => {
      if (!alive) return;
      const core = STUDIO_DEMO_CATEGORIES.map((title) => ({
        title,
        items: STUDIO_DEMOS.filter((d) => d.category === title && !UPGRADE_STUDIO_IDS.has(d.id) && !UNPRICED_DEMO_IDS.has(d.id)).map((d) => ({
          name: d.name,
          desc: d.tagline,
        })),
      })).filter((g) => g.items.length);
      setGroups([{ title: 'Upgrades', items: CYBER_UPGRADES.map((u) => ({ name: u.name, desc: u.blurb, upgrade: upgradeProductFor(UPGRADE_CATALOG_ID[u.id]) })) }, ...core]);
    });
    return () => {
      alive = false;
    };
  }, [enabled, groups]);
  return groups;
}

const PRICE = formatPrice(CYBER_WEEK.upgradeValue);

/** Total value struck out, then the Cyber Week prices. */
function Totals({ count, className = '' }: { count: number; className?: string }) {
  return (
    <div className={`mt-5 ${className} rounded-2xl border border-cyan-400/40 bg-gradient-to-b from-cyan-400/10 to-purple-500/10 p-4 text-center`}>
      <p className="text-sm text-white/60">
        Total value: {count} features at {PRICE}/yr each
      </p>
      <p className="mt-1 text-3xl font-black text-white/40">
        <s>{formatPrice(count * CYBER_WEEK.upgradeValue)}/yr</s>
      </p>
      <p className="mt-2 text-sm font-semibold uppercase tracking-wider text-cyan-200">Your Cyber Week price</p>
      <p className="mt-1 text-3xl font-black text-white">
        {formatPrice(CYBER_WEEK.lifetimePrice)} <span className="text-base font-semibold text-white/60">once</span>
        <span className="mx-3 text-white/30">or</span>
        {formatPrice(CYBER_WEEK.yearlyPrice)} <span className="text-base font-semibold text-white/60">/year</span>
      </p>
    </div>
  );
}

/** Every feature with its description and a sample price, then the total. `compact` limits the height (inside the pop-up). */
export function FeaturePriceList({ compact = false, onCount }: { compact?: boolean; onCount?: (n: number) => void }) {
  const groups = useFeatureGroups(true);
  const [pricing, setPricing] = useState<UpgradeProduct | null>(null);
  const count = groups?.reduce((n, g) => n + g.items.length, 0) ?? 0;
  useEffect(() => {
    if (count) onCount?.(count);
  }, [count, onCount]);

  if (!groups) return <p className="py-6 text-center text-sm text-white/50">Loading features…</p>;
  return (
    <div data-testid="feature-price-list">
      <div className={compact ? 'grid content-start gap-4 lg:grid-cols-2' : 'grid gap-6 md:grid-cols-2'}>
        {groups.map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">{g.title}</h4>
            <ul className="mt-2 divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.03]">
              {g.items.map((it) => (
                <li key={it.name} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block font-semibold text-white/90">{it.name}</span>
                    <span className="block text-xs text-white/50">{it.desc}</span>
                    {it.upgrade && (
                      <button type="button" onClick={() => setPricing(it.upgrade!)} className="mt-1 text-xs font-bold text-cyan-300 underline underline-offset-2">
                        See pricing and buy
                      </button>
                    )}
                  </span>
                  <span className="shrink-0 pt-0.5 text-right">
                    <s className="text-white/50">{PRICE}/yr</s>
                    <span className="block text-xs font-bold text-emerald-300">Included</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <Totals count={count} className={compact ? 'lg:hidden' : ''} />
      {pricing && <UpgradePricingModal product={pricing} onClose={() => setPricing(null)} />}
    </div>
  );
}
