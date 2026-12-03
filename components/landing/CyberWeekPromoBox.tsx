'use client';
import { CYBER_WEEK, CYBER_WEEK_INCLUDES } from './cyberWeekData';
import { useCyberWeekCountdown } from './useCyberWeekCountdown';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function CountdownStrip() {
  const cd = useCyberWeekCountdown();
  if (cd.expired) return <p className="text-sm font-semibold text-white/60">This deal has ended.</p>;
  return (
    <p className="text-sm font-semibold text-cyan-200">
      Ends in {cd.days}d {pad(cd.hours)}h {pad(cd.minutes)}m {pad(cd.seconds)}s
    </p>
  );
}

/**
 * A compact sales box for the Cyber Week bundle — meant to be dropped in
 * multiple times down the page (after the hero, mid-page, and again near the
 * bottom), unlike the full `#pricing` section which it sits alongside rather
 * than replaces.
 */
export default function CyberWeekPromoBox({ compact = false, anchor = false }: { compact?: boolean; anchor?: boolean }) {
  const cd = useCyberWeekCountdown();
  if (cd.expired) return null;

  return (
    <section id={anchor ? 'cyber-week' : undefined} className="mx-auto max-w-5xl px-6 py-14 scroll-mt-28">
      <div className="fx-holo-border landing-card rounded-3xl p-8 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="rounded-full bg-gradient-to-r from-cyan-400 to-purple-500 px-3 py-1 text-xs font-black uppercase tracking-wider text-black">
            Cyber Week deal
          </span>
          <CountdownStrip />
        </div>

        <h3 className="mt-5 text-2xl font-black tracking-tight text-white sm:text-3xl">
          GO AI + every upgrade, for one price.
        </h3>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/60">
          SmartVideo GO plus SmartWarmupAI, Video Outreach, and Viral Studio — normally{' '}
          <span className="line-through">${CYBER_WEEK.normalPrice}</span> on its own, bundled for Cyber Week.
        </p>

        {!compact && (
          <ul className="mt-6 grid gap-x-6 gap-y-2 text-sm text-white/65 sm:grid-cols-2">
            {CYBER_WEEK_INCLUDES.map((item) => (
              <li key={item.name} className="flex gap-2">
                <svg viewBox="0 0 16 16" aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300">
                  <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span><span className="font-semibold text-white/85">{item.name}</span> — {item.desc}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <a
            href={CYBER_WEEK.annualLink}
            className="fx-shine flex flex-col items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04] px-6 py-5 text-center transition hover:bg-white/[0.08]"
          >
            <span className="text-3xl font-black text-white">${CYBER_WEEK.annualPrice}<span className="text-base font-semibold text-white/50">/yr</span></span>
            <span className="mt-1 text-xs font-semibold uppercase tracking-wide text-white/50">Annual — everything included</span>
          </a>
          <a
            href={CYBER_WEEK.lifetimeLink}
            className="fx-shine relative flex flex-col items-center justify-center rounded-2xl bg-gradient-to-r from-cyan-400 to-purple-500 px-6 py-5 text-center text-black transition hover:opacity-90"
          >
            <span className="absolute -top-2.5 right-4 rounded-full bg-black px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-cyan-300">
              Save ${CYBER_WEEK.lifetimeSavings}
            </span>
            <span className="text-3xl font-black">${CYBER_WEEK.lifetimePrice}<span className="text-base font-semibold text-black/60"> once</span></span>
            <span className="mt-1 text-xs font-semibold uppercase tracking-wide text-black/70">Lifetime — never pay again</span>
          </a>
        </div>
        <p className="mt-4 text-center text-xs text-white/40">
          Normally ${CYBER_WEEK.normalPrice} lifetime for the upgrades alone. No tax collected at checkout.
        </p>
      </div>
    </section>
  );
}
