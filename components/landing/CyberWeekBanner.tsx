import type { CSSProperties } from 'react';

const MESSAGE = 'CYBER WEEK SALE';
const OFFER = '50% OFF';
const REPEATS = 6;

/**
 * Scrolling "Cyber Week sale, 50% off" strip at the very top of the landing page.
 * No date on purpose: the offer is emailed. Same cyan-to-purple gradient as the page's buttons.
 * Pure CSS marquee (two identical halves, translateX -50%); static and centered for reduced motion.
 */
export default function CyberWeekBanner() {
  const items = Array.from({ length: REPEATS }, (_, i) => i);
  const row = (hidden: boolean) => (
    <div className="cyber-marquee-row" aria-hidden={hidden || undefined}>
      {items.map((i) => (
        <span key={i} className="cyber-marquee-item">
          <span>{MESSAGE}</span>
          <span className="cyber-marquee-offer">{OFFER}</span>
          <span aria-hidden="true" className="cyber-marquee-dot">✦</span>
        </span>
      ))}
    </div>
  );

  return (
    <div
      role="region"
      aria-label={`${MESSAGE}, ${OFFER}`}
      className="cyber-marquee relative z-50 overflow-hidden border-b border-white/20 bg-gradient-to-r from-cyan-400 via-sky-300 to-purple-500 text-black shadow-lg shadow-purple-500/20"
      style={{ '--cyber-duration': '28s' } as CSSProperties}
    >
      <div className="cyber-marquee-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
