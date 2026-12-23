'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { acceptPodMessage, logoutPod } from '@/src/lib/smartsalesMessages';
import type { PracticeContext } from '@/src/lib/smartsalesContext';
import { HOSTED_GROUPS, HOSTED_VIEWS, hostedUrl, hostedView, type HostedViewId } from '@/src/lib/smartsales/hostedRoutes';
import {
  BEAM_SESSION_TIMEOUT_MS, BEAM_START_TIMEOUT_MS, markBeamAwake, resetBeam, stageForElapsed, wakeBeam,
} from './BeamOptimizer';

/**
 * Advanced AI: the full hosted SmartSales AI app in a frame.
 *
 * Cost control: the hosted server is only woken by the customer's explicit "Start Advanced AI" click. Before it there is no
 * iframe, no request to the server's address, no prefetch, no preconnect and no heartbeat; only text and a button. On click, ONE POST
 * /api/smartsales/session returns a fresh single-use sign-in link (a new one for every click and every Retry), and only then is
 * the iframe mounted.
 */

type Phase = 'idle' | 'requesting' | 'loading' | 'ready' | 'failed';
type Failure = 'signin' | 'payment' | 'email' | 'unavailable' | 'network' | 'timeout' | 'reauth';

const FAILURES: Record<Failure, { title: string; text: string }> = {
  signin: { title: 'Sign in again', text: 'Your SmartVideo session ended. Sign in and start Advanced AI again.' },
  payment: { title: 'Advanced AI is part of SmartSales AI', text: 'Your account does not include SmartSales AI yet.' },
  email: { title: 'Verify your email first', text: 'Confirm your email address in your SmartVideo account, then start Advanced AI again.' },
  unavailable: { title: 'Advanced AI is not available right now', text: 'We could not open it. Free Practice and Local AI still work. Try again in a moment.' },
  network: { title: 'Could not reach SmartVideo', text: 'Check your connection and try again.' },
  timeout: { title: 'The server is taking too long to wake up', text: 'It did not answer in time. Try again; the second start is usually much faster.' },
  reauth: { title: 'Could not keep you signed in', text: 'Advanced AI did not accept the sign-in. Try again in a moment.' },
};

const REAUTH_LIMIT = 3; // sign-in requests per minute from the frame, so a broken setup cannot loop

const PROGRESS: Record<'starting' | 'waking' | 'slow', string> = {
  starting: 'Starting Advanced AI…',
  waking: 'Waking the server up. The first start can take up to a minute.',
  slow: 'Still waking up. Almost there…',
};

export interface AdvancedAIProps {
  /** The Clerk user id. The frame is keyed to it: another customer never inherits a frame. */
  customerId: string;
  /** Practice context to carry into the session (validated again on the server). */
  context?: PracticeContext;
  onBackToFree: () => void;
  onOpenSettings?: () => void;
  onUpgrade?: () => void;
  endpoint?: string;
  /**
   * An original Décroche screen to open (dashboard, team, business profile...). `n` changes on every request so asking for the same
   * screen twice navigates twice. Without a session this starts Advanced AI (the click that asked for it is the explicit start).
   */
  request?: { id: HostedViewId; n: number } | null;
  /** Called with the pod origin once a session exists (and with null when it is torn down), so Progress can read the hosted summary. */
  onOrigin?: (origin: string | null) => void;
  /** A screen to land on after the customer clicks Start (a `?intent=hosted&view=` link). It never starts Advanced AI by itself. */
  initialView?: HostedViewId | null;
  /** The customer chose the full workspace: the studio hides its own sidebar so the hosted app (which has its own) fills the page. */
  onWorkspaceChange?: (on: boolean) => void;
}

export function AdvancedAI({ customerId, context, onBackToFree, onOpenSettings, onUpgrade, endpoint = '/api/smartsales/session', request, onOrigin, initialView, onWorkspaceChange }: AdvancedAIProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [src, setSrc] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [workspace, setWorkspace] = useState(false);
  const workspaceTouched = useRef(false); // once the customer picks, never override it
  const [isFull, setIsFull] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const originRef = useRef<string | null>(null);
  const recent = useRef<number[]>([]);
  const startedAt = useRef(0);
  const customerRef = useRef(customerId);
  customerRef.current = customerId;
  const [activeView, setActiveView] = useState<HostedViewId>(initialView && hostedView(initialView) ? initialView : 'home');
  // The screen to open once the sign-in link has been redeemed (the exchange always lands on the home screen first).
  const pendingView = useRef<HostedViewId | null>(initialView && hostedView(initialView) ? initialView : null);
  const onOriginRef = useRef(onOrigin);
  onOriginRef.current = onOrigin;
  const startRef = useRef<() => Promise<void>>(async () => undefined);
  const activeViewRef = useRef<HostedViewId>('home');
  activeViewRef.current = activeView;

  const fail = useCallback((why: Failure) => {
    setSrc(null); // unmount the frame: a failed start never keeps a half-loaded pod open
    setFailure(why);
    setPhase('failed');
  }, []);

  const requestSession = useCallback(async (): Promise<string> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), BEAM_SESSION_TIMEOUT_MS);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ context: context || {} }),
        signal: controller.signal,
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && typeof body?.url === 'string') {
        originRef.current = new URL(body.url).origin;
        onOriginRef.current?.(originRef.current);
        return body.url as string;
      }
      const err = new Error(String(body?.error || res.status)) as Error & { failure: Failure };
      err.failure = res.status === 401 ? 'signin' : res.status === 403 && body?.error === 'email_not_verified' ? 'email' : res.status === 403 ? 'payment' : 'unavailable';
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }, [endpoint, context]);

  // wakeBeam reports only success or not; the cause is kept in a ref so each failure maps to its own message.
  const failureHint = useRef<Failure | null>(null);
  const onStart = useCallback(async () => {
    failureHint.current = null;
    setFailure(null);
    setElapsed(0);
    setSrc(null);
    setPhase('requesting');
    startedAt.current = Date.now();
    const url = await wakeBeam(async () => {
      try {
        return await requestSession();
      } catch (e) {
        const f = (e as { failure?: Failure })?.failure;
        failureHint.current = f || ((e as Error)?.name === 'AbortError' ? 'timeout' : 'network');
        throw e;
      }
    });
    if (!url) { fail(failureHint.current || 'unavailable'); return; }
    setSrc(url);
    setActiveView(pendingView.current || 'home');
    setPhase('loading');
  }, [requestSession, fail]);
  startRef.current = onStart;

  // Opens one original screen. With a live session it navigates the same frame (an allowlisted path on the pod origin only);
  // otherwise it remembers the screen and starts Advanced AI, which then lands there once the sign-in has been redeemed.
  const openView = useCallback((id: HostedViewId) => {
    const target = hostedUrl(originRef.current, id);
    if (target && phase === 'ready' && src) {
      pendingView.current = null;
      startedAt.current = Date.now();
      setElapsed(0);
      setActiveView(id);
      setSrc(target);
      setPhase('loading');
      return;
    }
    // Still starting or loading: remember it, the frame's own load handler goes there next (never interrupt a sign-in in flight).
    pendingView.current = id;
    setActiveView(id);
    if (phase === 'idle' || phase === 'failed') void startRef.current();
  }, [phase, src]);

  const lastRequest = useRef(0);
  useEffect(() => {
    if (!request || request.n === lastRequest.current || !hostedView(request.id)) return;
    lastRequest.current = request.n;
    openView(request.id);
  }, [request, openView]);

  const onFrameLoad = () => {
    markBeamAwake();
    setPhase('ready');
    const next = pendingView.current;
    if (next && next !== 'home') {
      const target = hostedUrl(originRef.current, next);
      pendingView.current = null;
      if (target) { setSrc(target); setPhase('loading'); startedAt.current = Date.now(); setElapsed(0); }
    } else pendingView.current = null;
  };

  // Progress clock + timeout while the frame loads.
  useEffect(() => {
    if (phase !== 'loading') return;
    const id = setInterval(() => {
      const ms = Date.now() - startedAt.current;
      setElapsed(ms);
      if (ms >= BEAM_START_TIMEOUT_MS) fail('timeout');
    }, 1000);
    return () => clearInterval(id);
  }, [phase, fail]);

  // The pod's own "ask SmartVideo for a new sign-in" message. Only that frame, from the pod's origin, only the typed schema.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const msg = acceptPodMessage(e, originRef.current, frameRef.current?.contentWindow);
      if (!msg) return;
      if (msg.type === 'smartsales:ready') { markBeamAwake(); setPhase('ready'); return; }
      const now = Date.now();
      recent.current = recent.current.filter((t) => now - t < 60_000);
      if (recent.current.length >= REAUTH_LIMIT) { fail('reauth'); return; }
      recent.current.push(now);
      pendingView.current = activeViewRef.current;
      void onStart();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onStart, fail]);

  // Leaving (customer switch, sign-out, tab closed): destroy the frame; best-effort pod logout when the deployment allows it.
  useEffect(() => () => {
    const origin = originRef.current;
    resetBeam();
    originRef.current = null;
    onOriginRef.current?.(null);
    void logoutPod(origin);
  }, [customerId]);

  const back = () => { setSrc(null); setPhase('idle'); pendingView.current = null; resetBeam(); void logoutPod(originRef.current); originRef.current = null; onOriginRef.current?.(null); onBackToFree(); };
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
    else void boxRef.current?.requestFullscreen?.().catch(() => undefined);
  };
  useEffect(() => {
    const sync = () => setIsFull(document.fullscreenElement === boxRef.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  // The full workspace only makes sense while the hosted app is open; leaving it (back, failure, sign-out) restores the studio sidebar.
  const live = phase === 'ready' || phase === 'loading';
  useEffect(() => { onWorkspaceChange?.(workspace && live); }, [workspace, live, onWorkspaceChange]);
  // The hosted app has its own original sidebar: when it opens it takes the whole page, so there is one sidebar and not two.
  useEffect(() => { if (phase === 'ready' && !workspaceTouched.current) setWorkspace(true); }, [phase]);
  useEffect(() => () => onWorkspaceChange?.(false), [onWorkspaceChange]);
  const stage = stageForElapsed(elapsed);
  const busy = phase === 'requesting' || phase === 'loading';

  return (
    <div ref={boxRef} data-testid="advanced-ai" className="flex h-full min-h-[480px] w-full flex-col bg-ss-bg text-ss-ink">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ss-line px-4 py-3">
        <div>
          <h2 className="ss-display text-lg font-bold">Advanced AI</h2>
          <p className="text-xs text-ss-ink3">Live AI customers, scenario writing and deeper coaching</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {live && (
            <details data-testid="hosted-menu" className="relative">
              <summary className="cursor-pointer list-none rounded-lg border border-ss-line px-3 py-1.5 text-xs font-semibold hover:bg-ss-sunken">All screens</summary>
              <div role="group" aria-label="Advanced AI screens" className="absolute left-0 z-20 mt-1 w-56 max-w-[calc(100vw-2rem)] sm:left-auto sm:right-0 rounded-lg border border-ss-line bg-ss-bg p-2 shadow-lg">
                {HOSTED_GROUPS.map((g) => (
                  <div key={g.id} className="py-1">
                    <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-ss-ink3">{g.label}</p>
                    {HOSTED_VIEWS.filter((v) => v.group === g.id).map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        data-hosted-view={v.id}
                        aria-current={activeView === v.id ? 'page' : undefined}
                        title={`${v.help}${v.manager ? ' Needs a manager account in your workspace.' : ''}`}
                        onClick={(e) => { (e.currentTarget.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open'); openView(v.id); }}
                        className={`block w-full rounded-md px-2 py-1 text-left text-xs ${activeView === v.id ? 'bg-ss-sunken font-semibold text-ss-ink' : 'text-ss-ink2 hover:text-ss-ink'}`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </details>
          )}
          {phase === 'ready' && (
            <button type="button" onClick={() => { workspaceTouched.current = true; setWorkspace((w) => !w); }} aria-pressed={workspace} className="rounded-lg border border-ss-line px-3 py-1.5 text-xs font-semibold hover:bg-ss-sunken">{workspace ? 'Show studio menu' : 'Full workspace'}</button>
          )}
          {phase === 'ready' && (
            <button type="button" onClick={fullscreen} aria-pressed={isFull} className="rounded-lg border border-ss-line px-3 py-1.5 text-xs font-semibold hover:bg-ss-sunken">{isFull ? 'Exit fullscreen' : 'Fullscreen'}</button>
          )}
          <button type="button" onClick={back} className="whitespace-nowrap rounded-lg border border-ss-line px-3 py-1.5 text-xs font-semibold hover:bg-ss-sunken">Back to free practice</button>
        </div>
      </header>

      {!live && (
      <nav aria-label="Advanced AI screens" data-testid="hosted-nav" className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-ss-line px-4 py-2">
        {HOSTED_GROUPS.map((g) => (
          <div key={g.id} className="flex flex-wrap items-center gap-1" role="group" aria-label={g.label}>
            <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-ss-ink3">{g.label}</span>
            {HOSTED_VIEWS.filter((v) => v.group === g.id).map((v) => {
              const on = live && activeView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  data-hosted-view={v.id}
                  aria-current={on ? 'page' : undefined}
                  title={`${v.help}${v.manager ? ' Needs a manager account in your workspace.' : ''}${phase === 'idle' || phase === 'failed' ? ' Opening it starts Advanced AI.' : ''}`}
                  onClick={() => openView(v.id)}
                  className={`rounded-md px-2 py-1 text-xs ${on ? 'bg-ss-sunken font-semibold text-ss-ink' : 'text-ss-ink2 hover:text-ss-ink'}`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      )}

      <div className="relative flex-1">
        {src && (
          <iframe
            ref={frameRef}
            key={src}
            src={src}
            title="SmartSales AI Advanced"
            referrerPolicy="no-referrer"
            allow="clipboard-write; fullscreen; microphone; autoplay"
            onLoad={onFrameLoad}
            className="absolute inset-0 h-full w-full border-0"
          />
        )}

        {phase === 'idle' && (
          <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
            <h3 className="text-lg font-bold">Practise with a live AI customer</h3>
            <p className="max-w-md text-sm leading-relaxed text-ss-ink2">
              Advanced AI opens the full SmartSales AI workspace: AI customers that answer back, scenarios written for your business and a scored debrief.
              It runs on a separate server that is started only when you ask, so the first start can take up to a minute. Free Practice, Local AI, the Academy and the Library never need it.
            </p>
            <button type="button" onClick={onStart} className="rounded-lg bg-ss-action px-8 py-3 text-sm font-semibold text-ss-onaction hover:opacity-90">Start Advanced AI</button>
            {onOpenSettings && (
              <button type="button" onClick={onOpenSettings} className="text-xs text-ss-ink3 underline hover:text-ss-ink">Use my SmartVideo OpenAI key (Settings)</button>
            )}
          </div>
        )}

        {busy && (
          <div role="status" aria-live="polite" className="absolute inset-x-0 top-0 z-10 flex items-center gap-3 border-b border-ss-line bg-ss-bg/95 px-4 py-2 text-sm text-ss-ink2">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-ss-line2 border-t-ss-action" aria-hidden />
            <span>{PROGRESS[stage === 'timeout' ? 'slow' : stage]}</span>
          </div>
        )}

        {phase === 'failed' && failure && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
            <h3 className="text-lg font-bold">{FAILURES[failure].title}</h3>
            <p className="max-w-md text-sm text-ss-ink2">{FAILURES[failure].text}</p>
            <div className="flex gap-2">
              {failure === 'payment' && onUpgrade
                ? <button type="button" onClick={onUpgrade} className="rounded-lg bg-ss-action px-5 py-2 text-sm font-semibold text-ss-onaction">See SmartSales AI</button>
                : <button type="button" onClick={onStart} className="rounded-lg bg-ss-action px-5 py-2 text-sm font-semibold text-ss-onaction">Retry</button>}
              <button type="button" onClick={back} className="rounded-lg border border-ss-line px-5 py-2 text-sm font-semibold hover:bg-ss-sunken">Back to free practice</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AdvancedAI;
