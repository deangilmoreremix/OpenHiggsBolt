'use client';

import React, { useEffect, useState } from 'react';
import { getOpenAIKeyStatus, type OpenAIKeyStatus } from '@/src/shared/api/openaiKey';
import { SmartSalesPreferencesPanel } from '@/src/components/SmartSales/SmartSalesPreferencesPanel';
import type { SmartSalesPreferences } from '@/src/lib/smartsales/preferences';
import { HOSTED_VIEWS, type HostedViewId } from '@/src/lib/smartsales/hostedRoutes';
import {
  KeyRequestError, checkKeyConnection, removeAdvancedKey, connectSmartVideoKey, type KeyView,
} from '@/src/lib/smartsalesKeyClient';

const STATUS_TEXT: Record<string, { label: string; tone: string; hint: string }> = {
  connected: { label: 'Connected', tone: 'text-emerald-400', hint: 'Advanced AI is using your SmartVideo OpenAI key.' },
  replaced: { label: 'Replaced', tone: 'text-emerald-400', hint: 'Advanced AI now uses your current SmartVideo OpenAI key.' },
  missing: { label: 'Not connected', tone: 'text-amber-400', hint: 'No key is connected to Advanced AI yet.' },
  invalid: { label: 'Invalid', tone: 'text-red-400', hint: 'OpenAI did not accept this key. Update it in your SmartVideo API settings and connect it again.' },
  removed: { label: 'Removed', tone: 'text-white/60', hint: 'The key was removed from Advanced AI. Your SmartVideo API settings are unchanged.' },
  expired: { label: 'Workspace not open', tone: 'text-amber-400', hint: 'Start Advanced AI once to open your workspace, then connect your key.' },
  unsupported: { label: 'Not available', tone: 'text-white/60', hint: 'This deployment uses the shared SmartSales AI provider; no key is needed.' },
  error: { label: 'Could not check', tone: 'text-red-400', hint: 'Something went wrong. Try again in a moment.' },
};

export interface SmartSalesSettingsProps {
  /** Opens the main SmartVideo API settings (where the OpenAI key is saved). */
  onOpenApiSettings?: () => void;
  /** The customer's saved preferences (voice, difficulty, speech mode, motion). Omitted: the section is not shown. */
  preferences?: { prefs: SmartSalesPreferences; update: (patch: Partial<SmartSalesPreferences>) => void | Promise<void>; error?: string | null };
  /** Opens an original Décroche screen in the Advanced AI frame (starts Advanced AI when it is not running). */
  onOpenHosted?: (id: HostedViewId) => void;
}

const WORKSPACE_LINKS: HostedViewId[] = ['team', 'company', 'offer', 'account'];

export function SmartSalesSettings({ onOpenApiSettings, preferences, onOpenHosted }: SmartSalesSettingsProps) {
  const [local, setLocal] = useState<OpenAIKeyStatus | null>(null);
  const [view, setView] = useState<KeyView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Mount reads only this app's own key status (masked). Nothing here contacts the Advanced AI server until a button is clicked.
  useEffect(() => {
    let live = true;
    getOpenAIKeyStatus().then((s) => live && setLocal(s)).catch(() => live && setLocal({ configured: false, masked: null, updatedAt: null }));
    return () => { live = false; };
  }, []);

  const run = async (name: string, fn: () => Promise<KeyView>) => {
    setBusy(name);
    setMessage(null);
    try {
      setView(await fn());
    } catch (e) {
      const code = e instanceof KeyRequestError ? e.code : 'error';
      setMessage(code === 'no_smartvideo_key' ? 'Save your OpenAI key in SmartVideo API settings first.' : code === 'PAYMENT_REQUIRED' ? 'Advanced AI is part of SmartSales AI.' : 'Something went wrong. Try again in a moment.');
    } finally {
      setBusy(null);
    }
  };

  const shown = view ? STATUS_TEXT[view.status] || STATUS_TEXT.error : null;
  const connected = view?.status === 'connected' || view?.status === 'replaced';
  const saved = view ? view.smartvideoKeySaved : Boolean(local?.configured);

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 text-sm text-white md:p-6">
      {preferences && <SmartSalesPreferencesPanel prefs={preferences.prefs} onChange={preferences.update} error={preferences.error} />}

      {onOpenHosted && (
        <section aria-labelledby="ss-workspace" data-testid="workspace-links" className="space-y-2">
          <h2 id="ss-workspace" className="text-base font-bold">Your Advanced AI workspace</h2>
          <p className="text-white/60">Team missions and assignments, the business profile the AI customers know and your account live in the hosted workspace. These open it in Advanced AI (this starts it if it is not running).</p>
          <div className="flex flex-wrap gap-2">
            {WORKSPACE_LINKS.map((id) => {
              const v = HOSTED_VIEWS.find((x) => x.id === id)!;
              return <button key={id} type="button" data-open-hosted={id} title={v.help} onClick={() => onOpenHosted(id)} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/10">{v.label}</button>;
            })}
          </div>
        </section>
      )}

      <section aria-labelledby="ss-modes">
        <h2 id="ss-modes" className="mb-2 text-base font-bold">Which modes need a key</h2>
        <ul className="divide-y divide-white/5 rounded-xl border border-white/10">
          {['Free Practice', 'Local AI', 'Academy', 'Library', 'Progress'].map((m) => (
            <li key={m} className="flex justify-between px-4 py-2.5"><span>{m}</span><span className="text-emerald-400">No key needed</span></li>
          ))}
          <li className="flex justify-between px-4 py-2.5"><span>Advanced AI</span><span className="text-white/60">Uses your OpenAI key</span></li>
        </ul>
      </section>

      <section aria-labelledby="ss-adv" className="space-y-3">
        <h2 id="ss-adv" className="text-base font-bold">Advanced AI key</h2>
        <p className="text-white/60">
          Advanced AI uses the OpenAI key you already saved in your SmartVideo API settings, so you never type it again here.
          {saved && local?.masked ? <> Saved key: <span className="font-mono text-white/80">{local.masked}</span></> : null}
        </p>
        {local && !local.configured && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-amber-300">
            You have not saved an OpenAI key yet.{' '}
            {onOpenApiSettings && <button type="button" onClick={onOpenApiSettings} className="underline">Open API settings</button>}
          </p>
        )}

        <div className="rounded-xl border border-white/10 p-4" aria-live="polite">
          <div className="flex items-center justify-between">
            <span className="text-white/60">Connection</span>
            {shown ? <span className={`font-semibold ${shown.tone}`} data-testid="key-status">{shown.label}{view?.mask ? ` (${view.mask})` : ''}</span> : <span className="text-white/40">Not checked</span>}
          </div>
          {shown && <p className="mt-1 text-xs text-white/50">{shown.hint}</p>}
          {message && <p role="alert" className="mt-2 text-xs text-red-400">{message}</p>}
          <button type="button" disabled={busy !== null} onClick={() => run('check', () => checkKeyConnection())}
            className="mt-3 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/10 disabled:opacity-50">
            {busy === 'check' ? 'Checking…' : 'Check connection'}
          </button>
          <span className="ml-2 text-xs text-white/40">Checking contacts the Advanced AI server and may start it.</span>
        </div>

        <label className="flex items-start gap-2 text-white/70">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
          <span>I allow SmartVideo to send my saved OpenAI key, privately and server to server, to my own Advanced AI workspace.</span>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!consent || !saved || busy !== null} onClick={() => run('use', () => connectSmartVideoKey())}
            className="rounded-lg bg-[#d9ff00] px-4 py-2 text-xs font-semibold text-black disabled:opacity-40">
            {busy === 'use' ? 'Connecting…' : connected ? 'Replace with my current SmartVideo key' : 'Use my SmartVideo OpenAI key for Advanced AI'}
          </button>
          <button type="button" disabled={busy !== null || !connected} onClick={() => run('remove', () => removeAdvancedKey())}
            className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/10 disabled:opacity-40">
            {busy === 'remove' ? 'Removing…' : 'Remove from Advanced AI'}
          </button>
          {onOpenApiSettings && (
            <button type="button" onClick={onOpenApiSettings} className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/10">SmartVideo API settings</button>
          )}
        </div>
      </section>
    </div>
  );
}

export default SmartSalesSettings;
