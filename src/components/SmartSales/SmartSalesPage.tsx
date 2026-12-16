'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { practiceContext, type PracticeContext } from '@/src/lib/smartsalesContext';
import { AdvancedAI } from './AdvancedAI';
import { ModeSelector, SMARTSALES_MODES, type SmartSalesMode } from './ModeSelector';
import SmartSalesSettings from '@/src/apps/smartsales/SmartSalesSettings';
import { clearBriefing, peekBriefing, type PracticeBriefing } from '@/src/lib/smartsales/briefing';
import { relevantObjectionIds } from '@/src/lib/smartsales/pitch';
import { PracticeBriefingPanel } from './PracticeBriefingPanel';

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

type Intent = 'practice' | 'objections' | 'pitch';
const INTENTS = new Set<string>(['practice', 'objections', 'pitch']);

function readDeepLink(search: string): { context: PracticeContext; intent: Intent } | null {
  const params = new URLSearchParams(search);
  const intent = params.get('intent') ?? '';
  if (!INTENTS.has(intent)) return null;
  const ctx = practiceContext(Object.fromEntries(params.entries()));
  return ctx.source ? { context: ctx, intent: intent as Intent } : null;
}

/** The briefing a studio saved for this link: only when it is for the same business name, so a stale one never leaks into another practice. */
function briefingFor(context: PracticeContext): PracticeBriefing | null {
  const b = peekBriefing();
  if (!b || !context.businessName || b.businessName.toLowerCase() !== context.businessName.toLowerCase()) return null;
  return b;
}

export function SmartSalesPage({ customerId, onOpenApiSettings, onUpgrade, initialSearch }: SmartSalesPageProps) {
  const [mode, setMode] = useState<SmartSalesMode>('free');
  const [context, setContext] = useState<PracticeContext>({});
  // Advanced AI is mounted on first visit and then kept (hidden) so switching tabs does not drop a live call.
  const [advancedSeen, setAdvancedSeen] = useState(false);
  const [briefing, setBriefing] = useState<PracticeBriefing | null>(null);
  const [showPitch, setShowPitch] = useState(false);

  useEffect(() => {
    const link = readDeepLink(initialSearch ?? (typeof window !== 'undefined' ? window.location.search : ''));
    if (link) {
      const found = briefingFor(link.context);
      // With a briefing (or an objections/pitch request) the customer lands in Free Practice with the briefing visible. A plain
      // practice link without one keeps its original behaviour: the Advanced AI tab, still waiting for the click.
      if (found || link.intent !== 'practice') {
        const objectionId = link.intent === 'objections' ? link.context.objectionId || (found ? relevantObjectionIds(found)[0] : undefined) : link.context.objectionId;
        setBriefing(found);
        setShowPitch(link.intent === 'pitch');
        setContext(practiceContext({ ...link.context, industryId: link.context.industryId || found?.industryId, objectionId }));
        setMode('free');
        return;
      }
      setContext(link.context);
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
      {panel('free', (
        <>
          {briefing && (
            <div className="px-4 pt-4">
              <PracticeBriefingPanel
                briefing={briefing}
                showPitch={showPitch}
                onDismiss={() => { clearBriefing(); setBriefing(null); }}
                onPracticeObjection={(objectionId) => setContext((c) => practiceContext({ ...c, source: c.source || 'academy', industryId: c.industryId || briefing.industryId, objectionId }))}
              />
            </div>
          )}
          <FreePractice customerId={customerId} context={context} />
        </>
      ))}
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
