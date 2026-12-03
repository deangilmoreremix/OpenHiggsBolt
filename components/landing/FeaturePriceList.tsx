'use client';
import { useEffect, useState } from 'react';
import { CYBER_UPGRADES, CYBER_WEEK, formatPrice } from '@/lib/cyberWeek';

type Group = { title: string; items: string[] };

/** Studios that are sold as upgrades and listed under "Upgrades" instead. */
const UPGRADE_STUDIO_IDS = new Set(['go-ai-viral', 'smartwarmupai']);

/** Every feature of the app, grouped, then the upgrades. Loaded on demand: the data is large and only needed when the list opens. */
function useFeatureGroups(enabled: boolean): Group[] | null {
  const [groups, setGroups] = useState<Group[] | null>(null);
  useEffect(() => {
    if (!enabled || groups) return;
    let alive = true;
    import('@/data/studioDemos').then(({ STUDIO_DEMOS, STUDIO_DEMO_CATEGORIES }) => {
      if (!alive) return;
      const core = STUDIO_DEMO_CATEGORIES.map((title) => ({
        title,
        items: STUDIO_DEMOS.filter((d) => d.category === title && !UPGRADE_STUDIO_IDS.has(d.id)).map((d) => d.name),
      })).filter((g) => g.items.length);
      setGroups([...core, { title: 'Upgrades', items: CYBER_UPGRADES.map((u) => u.name) }]);
    });
    return () => {
      alive = false;
    };
  }, [enabled, groups]);
  return groups;
}

const PRICE = formatPrice(CYBER_WEEK.upgradeValue);

/** Totals shown under the list. */
function Totals({ count }: { count: number }) {
  return (
    <p className="mt-4 text-center text-sm text-white/60">
      {count} features at {PRICE}/yr each = <s>{formatPrice(count * CYBER_WEEK.upgradeValue)}/yr</s>. Yours for{' '}
      <span className="font-bold text-white">{formatPrice(CYBER_WEEK.lifetimePrice)} once</span> or{' '}
      <span className="font-bold text-white">{formatPrice(CYBER_WEEK.yearlyPrice)}/year</span>.
    </p>
  );
}

/** Full feature list with a price on each. `compact` = collapsed inside the pop-up. */
export function FeaturePriceList({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(!compact);
  const groups = useFeatureGroups(open);
  const count = groups?.reduce((n, g) => n + g.items.length, 0) ?? 0;

  const body = !groups ? (
    <p className="py-6 text-center text-sm text-white/50">Loading features…</p>
  ) : (
    <>
      <div className={compact ? 'max-h-72 space-y-4 overflow-y-auto pr-2' : 'grid gap-6 md:grid-cols-2'}>
        {groups.map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h4 className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">{g.title}</h4>
            <ul className="mt-2 divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.03]">
              {g.items.map((name) => (
                <li key={name} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="text-white/85">{name}</span>
                  <span className="shrink-0">
                    <s className="text-white/45">{PRICE}/yr</s> <span className="font-bold text-emerald-300">Included</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <Totals count={count} />
    </>
  );

  if (!compact) return <div data-testid="feature-price-list">{body}</div>;
  return (
    <details
      data-testid="feature-price-list"
      className="mt-5 rounded-2xl border border-white/10 bg-white/[0.03] p-4"
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary className="cursor-pointer text-center text-sm font-semibold text-white/80">
        See every feature and its price
      </summary>
      <div className="mt-4">{open && body}</div>
    </details>
  );
}
