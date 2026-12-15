'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';

export function AdvancedAI({ onUpgradeModal }: { onUpgradeModal: (source?: string) => void }) {
  const [iframeSrc, setIframeSrc] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [beamAwake, setBeamAwake] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const loadedRef = useRef(false);

  const [beamStatus, setBeamStatus] = useState<'idle' | 'waking' | 'awake' | 'error'>('idle');

  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.data?.type === 'smartsales:beam-awake') {
        setBeamAwake(true);
        setBeamStatus('awake');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const wakeBeam = useCallback(async () => {
    if (beamStatus === 'waking' || beamStatus === 'awake') return;
    setBeamStatus('waking');
    setIsLoading(true);
    setError(null);

    try {
      // First, try to wake the Beam backend by fetching its health endpoint.
      // This is a lazy init: we only do this when the user explicitly clicks Advanced AI.
      const beamUrl = import.meta.env?.VITE_SMARTSALES_BEAM_URL || 'https://smartsales.smartvid.app';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);

      const res = await fetch(`${beamUrl}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (res.ok) {
        setBeamAwake(true);
        setBeamStatus('awake');
        setIsLoading(false);
        return;
      }

      // Beam may be scaling from zero; the /health may return non-ok while starting.
      // Try again once after a short delay.
      await new Promise((r) => setTimeout(r, 3000));
      const res2 = await fetch(`${beamUrl}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res2.ok) {
        setBeamAwake(true);
        setBeamStatus('awake');
      } else {
        setBeamStatus('error');
        setError('Beam backend did not respond. It may be starting up — try again shortly.');
      }
    } catch (err) {
      clearTimeout(timeout);
      setBeamStatus('error');
      setError(
        'Unable to reach the SmartSales Beam backend. It may be asleep or not yet deployed. Please contact support.',
      );
    } finally {
      if (!loadedRef.current) setIsLoading(false);
    }
  }, [beamStatus]);

  const openAdvancedAI = useCallback(async () => {
    if (loadedRef.current && iframeSrc) return;
    setIsLoading(true);
    setError(null);

    // Wake the Beam backend first (lazy init)
    await wakeBeam();

    if (beamStatus !== 'awake') {
      setIsLoading(false);
      return;
    }

    const beamUrl = import.meta.env?.VITE_SMARTSALES_BEAM_URL || 'https://smartsales.smartvid.app';
    setIframeSrc(beamUrl);
    loadedRef.current = true;
    setIsLoading(false);
  }, [beamStatus, wakeBeam, iframeSrc]);

  const handleIframeLoad = useCallback(() => {
    setIsLoading(false);
    setLoaded(true);
  }, []);

  const [setLoaded] = useState<boolean>(false);

  if (error) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center p-8 bg-[#0b0b0e] text-a100 text-center">
        <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center text-red-400 mb-3">
          ⚠
        </div>
        <h3 className="text-lg font-bold mb-2">Advanced AI unavailable</h3>
        <p className="text-sm text-a400 mb-4 max-w-md">{error}</p>
        <button
          onClick={openAdvancedAI}
          className="px-6 py-2 bg-white/5 border border-white/10 rounded-lg text-sm font-medium hover:bg-white/10 transition-colors"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col bg-[#0b0b0e]">
      <header className="h-16 border-b border-white/5 flex items-center justify-between px-6 bg-black/30 backdrop-blur bg-opacity-80 z-10">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-full bg-primary flex items-center justify-center text-black text-xs font-bold">
            ⚡
          </div>
          <div>
            <h2 className="text-lg font-bold">Advanced AI</h2>
            <p className="text-xs text-a400">Use your configured OpenAI provider</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {beamAwake ? (
            <span className="flex items-center gap-2 px-3 py-1 rounded-md bg-green-500/10 text-green-400 text-xs font-bold border border-green-500/20">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
              Beam backend awake
            </span>
          ) : beamStatus === 'waking' ? (
            <span className="flex items-center gap-2 px-3 py-1 rounded-md bg-yellow-500/10 text-yellow-400 text-xs font-bold border border-yellow-500/20">
              <span className="w-2 h-2 rounded-full bg-yellow-500 animate-pulse"></span>
              Waking Beam backend…
            </span>
          ) : (
            <button
              onClick={openAdvancedAI}
              className="px-6 py-2 bg-primary text-black font-semibold rounded-lg hover:bg-primary/90 transition-colors"
            >
              Wake backend
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-hidden relative">
        {beamAwake && iframeSrc ? (
          <div className="absolute inset-0 w-full h-full">
            <iframe
              ref={iframeRef}
              src={iframeSrc}
              title="SmartSales AI — Advanced"
              className="w-full h-full"
              allow="clipboard-write; fullscreen; microphone; autoplay; camera"
              onLoad={handleIframeLoad}
            />
          </div>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center p-8">
            {!beamAwake && (
              <div className="text-center mb-6">
                <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center text-a400 mb-3">
                  ⚡
                </div>
                <h3 className="text-lg font-bold mb-2">Advanced AI — hosted backend</h3>
                <p className="text-sm text-a400 mb-4 max-w-md">
                  Advanced AI runs your conversations on the SmartSales Beam backend using your own OpenAI provider key.
                  Wake the backend to get started.
                </p>
              </div>
            )}
            {!beamAwake && (
              <button
                onClick={openAdvancedAI}
                className="px-8 py-3 bg-primary text-black font-semibold rounded-lg hover:bg-primary/90 transition-colors"
              >
                {isLoading ? 'Waking backend…' : 'Wake backend'}
              </button>
            )}
            {isLoading && beamAwake && (
              <div className="flex flex-col items-center gap-3">
                <div className="w-8 h-8 rounded-full border-4 border-primary/30 border-t-primary animate-spin"></div>
                <p className="text-sm text-a400">Loading SmartSales AI workspace…</p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
