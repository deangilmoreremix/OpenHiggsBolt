'use client';

import React from 'react';
import { BookOpen, ChartLine, Cpu, GraduationCap, Phone, Settings, Sparkles, type LucideIcon } from 'lucide-react';

export type SmartSalesMode = 'free' | 'local' | 'advanced' | 'academy' | 'library' | 'progress' | 'settings';

export const SMARTSALES_MODES: ReadonlyArray<{ id: SmartSalesMode; title: string; badge: string; desc: string }> = [
  { id: 'free', title: 'Free Practice', badge: 'No key needed', desc: 'Scripted AI customers, browser voices and local scoring. Runs entirely in your browser.' },
  { id: 'local', title: 'Local AI', badge: 'Runs on your device', desc: 'An AI model on your own device. The first use downloads the model.' },
  { id: 'advanced', title: 'Advanced AI', badge: 'Starts on request', desc: 'Live AI customers, scenario writing and deeper coaching on a hosted server.' },
  { id: 'academy', title: 'Academy', badge: 'Free to read', desc: '22 sales training modules from beginner to advanced.' },
  { id: 'library', title: 'Library', badge: 'Free to use', desc: '25 industries, 12 objections and 40 sales scenarios as scripted branching conversations.' },
  { id: 'progress', title: 'Progress', badge: 'Saved on this device', desc: 'Coaching scores, skill breakdowns and your training history.' },
  { id: 'settings', title: 'Settings', badge: 'Provider', desc: 'Which modes need a key, and your Advanced AI connection.' },
];

const ICONS: Record<SmartSalesMode, LucideIcon> = { free: Phone, local: Cpu, advanced: Sparkles, academy: GraduationCap, library: BookOpen, progress: ChartLine, settings: Settings };

export interface ModeSelectorProps {
  mode: SmartSalesMode;
  onModeChange: (mode: SmartSalesMode) => void;
}

/** The brand mark: a handset being picked up on a dark tile, with the accent ring (same mark as the hosted Advanced AI screens). */
export function SmartSalesMark({ size = 36 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false" className="flex-none">
      <rect x="0.5" y="0.5" width="63" height="63" rx="15" fill="#10172a" stroke="#10172a" />
      <g transform="translate(30 37.5) rotate(-32) scale(0.94) translate(-32 -33)" fill="#fff">
        <path d="M16.5 31.5C20 21 44 21 47.5 31.5" fill="none" stroke="#fff" strokeWidth="6.4" strokeLinecap="round" />
        <rect x="9" y="29" width="15" height="10.5" rx="4.2" />
        <rect x="40" y="29" width="15" height="10.5" rx="4.2" />
      </g>
      <path d="M47 15.5 53.5 10.5" stroke="#22d3ee" strokeWidth="4.6" strokeLinecap="round" />
    </svg>
  );
}

/**
 * The studio's navigation (Free Practice is the default): a left sidebar from `md` up, a scrolling strip under the brand on a phone.
 * Still one tablist, so the tabs keep their names and the arrow keys.
 */
export function ModeSelector({ mode, onModeChange }: ModeSelectorProps) {
  const active = SMARTSALES_MODES.find((m) => m.id === mode);
  const onKey = (e: React.KeyboardEvent) => {
    const i = SMARTSALES_MODES.findIndex((m) => m.id === mode);
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = SMARTSALES_MODES[(i + step + SMARTSALES_MODES.length) % SMARTSALES_MODES.length].id;
    onModeChange(next);
    requestAnimationFrame(() => document.getElementById(`smartsales-tab-${next}`)?.focus());
  };
  return (
    <aside className="flex flex-none flex-col border-b border-ss-line bg-ss-bg md:w-64 md:overflow-y-auto md:border-b-0 md:border-r">
      <div className="flex items-center gap-3 px-4 pb-2 pt-3 md:px-6 md:pb-6 md:pt-8">
        <SmartSalesMark />
        <div className="min-w-0 leading-tight">
          <p className="ss-display truncate text-lg font-bold text-ss-ink">SmartSales AI</p>
          <p className="hidden text-sm text-ss-ink3 md:block">Sales call practice</p>
        </div>
      </div>
      <div role="tablist" aria-label="SmartSales AI modes" aria-orientation="vertical" onKeyDown={onKey} className="flex gap-1 overflow-x-auto px-3 pb-2 md:flex-col md:gap-0.5 md:overflow-x-visible md:pb-0">
        {SMARTSALES_MODES.map((m) => {
          const on = m.id === mode;
          const Icon = ICONS[m.id];
          return (
            <React.Fragment key={m.id}>
              {m.id === 'settings' ? <p aria-hidden="true" className="hidden px-3 pb-1 pt-6 text-sm text-ss-ink3 md:block">Manage</p> : null}
              <button
                type="button"
                role="tab"
                id={`smartsales-tab-${m.id}`}
                aria-selected={on}
                aria-controls={`smartsales-panel-${m.id}`}
                tabIndex={on ? 0 : -1}
                onClick={() => onModeChange(m.id)}
                className={`flex flex-none items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2 text-[15px] transition-colors md:py-2.5 ${on ? 'bg-ss-sunken font-semibold text-ss-ink' : 'text-ss-ink2 hover:bg-ss-sunken hover:text-ss-ink'}`}
              >
                <Icon aria-hidden="true" className="h-[18px] w-[18px] flex-none" strokeWidth={1.75} />
                {m.title}
              </button>
            </React.Fragment>
          );
        })}
      </div>
      {active && (
        <p className="hidden border-t border-ss-line px-6 py-4 text-xs leading-relaxed text-ss-ink3 md:mt-auto md:block">
          <span className="mb-1 block font-semibold uppercase tracking-wider">{active.badge}</span>
          {active.desc}
        </p>
      )}
    </aside>
  );
}

export default ModeSelector;
