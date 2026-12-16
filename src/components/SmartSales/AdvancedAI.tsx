'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { acceptPodMessage, logoutPod } from '@/src/lib/smartsalesMessages';
import type { PracticeContext } from '@/src/lib/smartsalesContext';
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
}

export function AdvancedAI({ customerId, context, onBackToFree, onOpenSettings, onUpgrade, endpoint = '/api/smartsales/session' }: AdvancedAIProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [src, setSrc] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const originRef = useRef<string | null>(null);
  const recent = useRef<number[]>([]);
  const startedAt = useRef(0);
  const customerRef = useRef(customerId);
  customerRef.current = customerId;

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
    setPhase('loading');
  }, [requestSession, fail]);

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
    void logoutPod(origin);
  }, [customerId]);

  const back = () => { setSrc(null); setPhase('idle'); resetBeam(); void logoutPod(originRef.current); originRef.current = null; onBackToFree(); };
  const fullscreen = () => { void boxRef.current?.requestFullscreen?.().catch(() => undefined); };
  const stage = stageForElapsed(elapsed);
  const busy = phase === 'requesting' || phase === 'loading';

  return (
    <div ref={boxRef} data-testid="advanced-ai" className="flex h-full min-h-[480px] w-full flex-col bg-[#0b0b0e] text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 px-4 py-3">
        <div>
          <h2 className="text-base font-bold">Advanced AI</h2>
          <p className="text-xs text-white/50">Live AI customers, scenario writing and deeper coaching</p>
        </div>
        <div className="flex items-center gap-2">
          {phase === 'ready' && (
            <button type="button" onClick={fullscreen} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/10">Fullscreen</button>
          )}
          <button type="button" onClick={back} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/10">Back to free practice</button>
        </div>
      </header>

      <div className="relative flex-1">
        {src && (
          <iframe
            ref={frameRef}
            key={src}
            src={src}
            title="SmartSales AI Advanced"
            referrerPolicy="no-referrer"
            allow="clipboard-write; fullscreen; microphone; autoplay"
            onLoad={() => { markBeamAwake(); setPhase('ready'); }}
            className="absolute inset-0 h-full w-full border-0"
          />
        )}

        {phase === 'idle' && (
          <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
            <h3 className="text-lg font-bold">Practise with a live AI customer</h3>
            <p className="max-w-md text-sm leading-relaxed text-white/60">
              Advanced AI opens the full SmartSales AI workspace: AI customers that answer back, scenarios written for your business and a scored debrief.
              It runs on a separate server that is started only when you ask, so the first start can take up to a minute. Free Practice, Local AI, the Academy and the Library never need it.
            </p>
            <button type="button" onClick={onStart} className="rounded-lg bg-[#d9ff00] px-8 py-3 text-sm font-semibold text-black hover:opacity-90">Start Advanced AI</button>
            {onOpenSettings && (
              <button type="button" onClick={onOpenSettings} className="text-xs text-white/50 underline hover:text-white">Use my SmartVideo OpenAI key (Settings)</button>
            )}
          </div>
        )}

        {busy && (
          <div role="status" aria-live="polite" className="absolute inset-x-0 top-0 z-10 flex items-center gap-3 border-b border-white/10 bg-[#0b0b0e]/95 px-4 py-2 text-sm text-white/70">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/20 border-t-[#d9ff00]" aria-hidden />
            <span>{PROGRESS[stage === 'timeout' ? 'slow' : stage]}</span>
          </div>
        )}

        {phase === 'failed' && failure && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
            <h3 className="text-lg font-bold">{FAILURES[failure].title}</h3>
            <p className="max-w-md text-sm text-white/60">{FAILURES[failure].text}</p>
            <div className="flex gap-2">
              {failure === 'payment' && onUpgrade
                ? <button type="button" onClick={onUpgrade} className="rounded-lg bg-[#d9ff00] px-5 py-2 text-sm font-semibold text-black">See SmartSales AI</button>
                : <button type="button" onClick={onStart} className="rounded-lg bg-[#d9ff00] px-5 py-2 text-sm font-semibold text-black">Retry</button>}
              <button type="button" onClick={back} className="rounded-lg border border-white/10 px-5 py-2 text-sm font-semibold hover:bg-white/10">Back to free practice</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AdvancedAI;
