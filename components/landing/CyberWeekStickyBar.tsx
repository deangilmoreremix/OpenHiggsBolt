'use client';
import { useEffect, useState } from 'react';
import { useCyberWeek } from './CyberWeek';
import { CYBER_WEEK, formatPrice } from '@/lib/cyberWeek';

/**
 * Bottom bar that appears once the visitor has scrolled past the first screen
 * and hides while the pricing section is in view. Renders nothing while the
 * offer is off.
 */
export function CyberWeekStickyBar() {
  const offer = useCyberWeek();
  const [pastHero, setPastHero] = useState(false);
  const [atPricing, setAtPricing] = useState(false);

  useEffect(() => {
    const onScroll = () => setPastHero(window.scrollY > window.innerHeight * 0.8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!offer.active) return;
    const el = document.getElementById('pricing');
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setAtPricing(e.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [offer.active]);

  if (!offer.active || !pastHero || atPricing) return null;
  return (
    <div
      data-testid="cyber-week-sticky"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-fuchsia-400/30 bg-black/90 px-4 py-3 backdrop-blur-xl"
    >
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
        <p className="text-sm font-bold text-white">
          {formatPrice(CYBER_WEEK.lifetimePrice)} lifetime
          {offer.yearly ? ` · ${formatPrice(CYBER_WEEK.yearlyPrice)}/yr` : ''}
          <span className="block text-xs font-semibold text-fuchsia-200">Cyber Week, all upgrades included</span>
        </p>
        <a
          href="#pricing"
          className="fx-shine shrink-0 rounded-full bg-gradient-to-r from-fuchsia-500 via-purple-500 to-cyan-400 px-5 py-2.5 text-sm font-black text-black"
        >
          Get the deal
        </a>
      </div>
    </div>
  );
}
