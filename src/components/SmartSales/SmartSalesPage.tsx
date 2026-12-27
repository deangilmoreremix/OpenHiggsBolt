'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { practiceContext, type PracticeContext } from '@/src/lib/smartsalesContext';
import { AdvancedAI } from './AdvancedAI';
import { ModeSelector, SMARTSALES_MODES, type SmartSalesMode } from './ModeSelector';
import SmartSalesSettings from '@/src/apps/smartsales/SmartSalesSettings';
import { clearBriefing, peekBriefing, type PracticeBriefing } from '@/src/lib/smartsales/briefing';
import { discoveredFromBriefing } from '@/src/lib/smartsales/discovered';
import { relevantObjectionIds } from '@/src/lib/smartsales/pitch';
import { PracticeBriefingPanel } from './PracticeBriefingPanel';
import { useSmartSalesHelp } from './useSmartSalesHelp';
import { isHostedViewId, type HostedViewId } from '@/src/lib/smartsales/hostedRoutes';
import { useSmartSalesStorage } from './useSmartSalesStorage';
import { useSmartSalesPreferences } from './usePreferences';
import './smartsales-theme.css';

// Everything except Advanced AI runs in the browser. Each panel is loaded on first use and never mounts a frame or contacts the
// hosted server.
const Loading = () => <div className="p-6 text-sm text-ss-ink3">Loading…</div>;
const FreePractice = dynamic(() => import('./FreePractice').then((m) => m.FreePractice), { ssr: false, loading: Loading });
const LocalAI = dynamic(() => import('./LocalAI').then((m) => m.LocalAI), { ssr: false, loading: Loading });
const SmartSalesAcademy = dynamic(() => import('./SmartSalesAcademy').then((m) => m.SmartSalesAcademy), { ssr: false, loading: Loading });
const SmartSalesPracticeLibrary = dynamic(() => import('./SmartSalesPracticeLibrary').then((m) => m.SmartSalesPracticeLibrary), { ssr: false, loading: Loading });
const SmartSalesDashboard = dynamic(() => import('./SmartSalesDashboard').then((m) => m.SmartSalesDashboard), { ssr: false, loading: Loading });

export interface SmartSalesPageProps {
  /** The Clerk user id. Every panel and the saved tab are scoped to it. */
  customerId: string;
  onOpenApiSettings?: () => void;
  /** `?intent=practice&source=…` from another studio. Defaults to the page's own query string. */
  initialSearch?: string;
}

const MODE_IDS = new Set<string>(SMARTSALES_MODES.map((m) => m.id));
const storageKey = (customerId: string) => `smartsales:mode:${customerId}`;

type Intent = 'practice' | 'objections' | 'pitch';
const INTENTS = new Set<string>(['practice', 'objections', 'pitch']);

/** `?intent=hosted&view=team`: open Advanced AI waiting at that original screen (still no request until the click). */
function readHostedLink(search: string): HostedViewId | null {
  const params = new URLSearchParams(search);
  const view = params.get('view');
  return params.get('intent') === 'hosted' && isHostedViewId(view) ? view : null;
}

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

export function SmartSalesPage({ customerId, onOpenApiSettings, initialSearch }: SmartSalesPageProps) {
  const [mode, setMode] = useState<SmartSalesMode>('free');
  const [context, setContext] = useState<PracticeContext>({});
  // Advanced AI is mounted on first visit and then kept (hidden) so switching tabs does not drop a live call.
  const [advancedSeen, setAdvancedSeen] = useState(false);
  const [briefing, setBriefing] = useState<PracticeBriefing | null>(null);
  const [showPitch, setShowPitch] = useState(false);
  const { storage } = useSmartSalesStorage(customerId);
  const preferences = useSmartSalesPreferences(storage);
  const [workspace, setWorkspace] = useState(false);
  const [podOrigin, setPodOrigin] = useState<string | null>(null);
  const [hostedRequest, setHostedRequest] = useState<{ id: HostedViewId; n: number } | null>(null);
  const [hostedStart, setHostedStart] = useState<HostedViewId | null>(null);
  const [lessonRequest, setLessonRequest] = useState<{ id: string; n: number } | null>(null);

  useEffect(() => {
    const search = initialSearch ?? (typeof window !== 'undefined' ? window.location.search : '');
    const hosted = readHostedLink(search);
    if (hosted) { setHostedStart(hosted); setMode('advanced'); return; }
    const link = readDeepLink(search);
    if (link) {
      const found = briefingFor(link.context);
      // With a briefing (or an objections/pitch request) the customer lands in Free Practice with the briefing visible. A plain
      // practice link without one keeps its original behaviour: the Advanced AI tab, still waiting for the click.
      if (found || link.intent !== 'practice') {
        const objectionId = link.intent === 'objections' ? link.context.objectionId || (found ? relevantObjectionIds(found)[0] : undefined) : link.context.objectionId;
        setBriefing(found);
        setShowPitch(link.intent === 'pitch');
        setContext(practiceContext({ ...link.context, industryId: link.context.industryId || found?.industryId, objectionId, discovered: discoveredFromBriefing(found) }));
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

  // Opens an original Décroche screen: the Advanced AI tab, navigating its frame (this is the explicit click that starts it when needed).
  const openHosted = useCallback((id: HostedViewId) => {
    setHostedRequest((r) => ({ id, n: (r?.n ?? 0) + 1 }));
    choose('advanced');
  }, [choose]);
  const openLesson = useCallback((id: string) => {
    setLessonRequest((r) => ({ id, n: (r?.n ?? 0) + 1 }));
    choose('academy');
  }, [choose]);

  const rootRef = useRef<HTMLDivElement>(null);
  useSmartSalesHelp(rootRef);

  const panel = (id: SmartSalesMode, body: React.ReactNode) => (
    <div role="tabpanel" id={`smartsales-panel-${id}`} aria-labelledby={`smartsales-tab-${id}`} hidden={mode !== id} className="min-h-0 flex-1 overflow-y-auto">
      {mode === id ? body : null}
    </div>
  );

  return (
    <div ref={rootRef} data-reduce-motion={preferences.reduceMotion ? 'true' : undefined} className={`ss-theme flex h-full w-full min-w-0 flex-col overflow-hidden bg-ss-bg text-ss-ink md:flex-row ${preferences.reduceMotion ? '[&_*]:!animate-none [&_*]:!transition-none' : ''}`}>
      {!(workspace && mode === 'advanced') && <ModeSelector mode={mode} onModeChange={choose} />}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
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
          <FreePractice customerId={customerId} context={context} preferences={preferences.prefs} onOpenProgress={() => choose('progress')} onOpenLibrary={() => choose('library')} />
        </>
      ))}
      {panel('local', <LocalAI customerId={customerId} context={context} briefing={briefing} />)}
      <div role="tabpanel" id="smartsales-panel-advanced" aria-labelledby="smartsales-tab-advanced" hidden={mode !== 'advanced'} className="min-h-0 flex-1">
        {advancedSeen && (
          <AdvancedAI key={customerId} customerId={customerId} context={context} request={hostedRequest} initialView={hostedStart} onOrigin={setPodOrigin} onWorkspaceChange={setWorkspace} onBackToFree={() => choose('free')} onOpenSettings={() => choose('settings')} />
        )}
      </div>
      {panel('academy', <SmartSalesAcademy customerId={customerId} onPractice={onPractice} openLesson={lessonRequest} />)}
      {panel('library', <SmartSalesPracticeLibrary customerId={customerId} onPractice={onPractice} />)}
      {panel('progress', <SmartSalesDashboard customerId={customerId} podOrigin={podOrigin} onOpenHosted={openHosted} onOpenLesson={openLesson} onPractice={onPractice} />)}
      {panel('settings', <SmartSalesSettings onOpenApiSettings={onOpenApiSettings} onOpenHosted={openHosted} preferences={{ prefs: preferences.prefs, update: preferences.update, error: preferences.error }} />)}
      </main>
    </div>
  );
}

export default SmartSalesPage;
