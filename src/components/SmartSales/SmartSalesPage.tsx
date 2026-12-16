'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { practiceContext, type PracticeContext } from '@/src/lib/smartsalesContext';
import { AdvancedAI } from './AdvancedAI';
import { ModeSelector, SMARTSALES_MODES, type SmartSalesMode } from './ModeSelector';
import SmartSalesSettings from '@/src/apps/smartsales/SmartSalesSettings';

// Everything except Advanced AI runs in the browser. Each panel is loaded on first use and never mounts a frame or contacts the
// hosted server.
const Loading = () => <div className="p-6 text-sm text-white/50">Loading…</div>;
const FreePractice = dynamic(() => import('./FreePractice').then((m) => m.FreePractice), { ssr: false, loading: Loading });
const LocalAI = dynamic(() => import('./LocalAI').then((m) => m.LocalAI), { ssr: false, loading: Loading });
const SmartSalesAcademy = dynamic(() => import('./SmartSalesAcademy').then((m) => m.SmartSalesAcademy), { ssr: false, loading: Loading });
const SmartSalesPracticeLibrary = dynamic(() => import('./SmartSalesPracticeLibrary').then((m) => m.SmartSalesPracticeLibrary), { ssr: false, loading: Loading });
const SmartSalesDashboard = dynamic(() => import('./SmartSalesDashboard').then((m) => m.SmartSalesDashboard), { ssr: false, loading: Loading });

export interface SmartSalesPageProps {
  /** The Clerk user id. Every panel and the saved tab are scoped to it. */
  customerId: string;
  onOpenApiSettings?: () => void;
  onUpgrade?: () => void;
  /** `?intent=practice&source=…` from another studio. Defaults to the page's own query string. */
  initialSearch?: string;
}

const MODE_IDS = new Set<string>(SMARTSALES_MODES.map((m) => m.id));
const storageKey = (customerId: string) => `smartsales:mode:${customerId}`;

function readDeepLink(search: string): PracticeContext | null {
  const params = new URLSearchParams(search);
  if (params.get('intent') !== 'practice') return null;
  const ctx = practiceContext(Object.fromEntries(params.entries()));
  return ctx.source ? ctx : null;
}

export function SmartSalesPage({ customerId, onOpenApiSettings, onUpgrade, initialSearch }: SmartSalesPageProps) {
  const [mode, setMode] = useState<SmartSalesMode>('free');
  const [context, setContext] = useState<PracticeContext>({});
  // Advanced AI is mounted on first visit and then kept (hidden) so switching tabs does not drop a live call.
  const [advancedSeen, setAdvancedSeen] = useState(false);

  useEffect(() => {
    const link = readDeepLink(initialSearch ?? (typeof window !== 'undefined' ? window.location.search : ''));
    if (link) {
      setContext(link);
      setMode('advanced');
      return;
    }
    try {
      const saved = localStorage.getItem(storageKey(customerId));
      if (saved && MODE_IDS.has(saved)) setMode(saved as SmartSalesMode);
    } catch { /* storage disabled: stay on Free Practice */ }
  }, [customerId, initialSearch]);

  useEffect(() => { if (mode === 'advanced') setAdvancedSeen(true); }, [mode]);

  const choose = useCallback((next: SmartSalesMode) => {
    setMode(next);
    try { localStorage.setItem(storageKey(customerId), next); } catch { /* ignore */ }
  }, [customerId]);

  // Academy / Library ask to practise a lesson or scenario: remember what they asked for and go to Free Practice.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const onPractice = useCallback((payload: any = {}) => {
    setContext(practiceContext({ source: 'academy', ...payload }));
    choose('free');
  }, [choose]);

  const panel = (id: SmartSalesMode, body: React.ReactNode) => (
    <div role="tabpanel" id={`smartsales-panel-${id}`} aria-labelledby={`smartsales-tab-${id}`} hidden={mode !== id} className="min-h-0 flex-1 overflow-y-auto">
      {mode === id ? body : null}
    </div>
  );

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0b0b0e] text-white">
      <ModeSelector mode={mode} onModeChange={choose} />
      {panel('free', <FreePractice customerId={customerId} context={context} />)}
      {panel('local', <LocalAI customerId={customerId} />)}
      <div role="tabpanel" id="smartsales-panel-advanced" aria-labelledby="smartsales-tab-advanced" hidden={mode !== 'advanced'} className="min-h-0 flex-1">
        {advancedSeen && (
          <AdvancedAI key={customerId} customerId={customerId} context={context} onBackToFree={() => choose('free')} onOpenSettings={() => choose('settings')} onUpgrade={onUpgrade} />
        )}
      </div>
      {panel('academy', <SmartSalesAcademy customerId={customerId} onPractice={onPractice} />)}
      {panel('library', <SmartSalesPracticeLibrary customerId={customerId} onPractice={onPractice} />)}
      {panel('progress', <SmartSalesDashboard customerId={customerId} />)}
      {panel('settings', <SmartSalesSettings onOpenApiSettings={onOpenApiSettings} />)}
    </div>
  );
}

export default SmartSalesPage;
