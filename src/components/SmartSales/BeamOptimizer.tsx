'use client';

/**
 * SmartSales AI — Beam Optimizer
 * Lazy Beam backend initialization.
 * Only wakes Beam when Advanced AI features are actually requested.
 * Prevents idle Beam costs by deferring all backend initialization.
 */

let beamState: 'idle' | 'waking' | 'awake' | 'error' = 'idle';
let beamUrl: string | null = null;
let wakePromise: Promise<void> | null = null;
const wakeListeners: Array<(state: 'idle' | 'waking' | 'awake' | 'error') => void> = [];

export function getBeamState(): 'idle' | 'waking' | 'awake' | 'error' {
  return beamState;
}

export function getBeamUrl(): string | null {
  return beamUrl;
}

export function onBeamStateChange(callback: (state: 'idle' | 'waking' | 'awake' | 'error') => void): () => void {
  wakeListeners.push(callback);
  return () => {
    const idx = wakeListeners.indexOf(callback);
    if (idx >= 0) wakeListeners.splice(idx, 1);
  };
}

function notifyListeners(): void {
  wakeListeners.forEach((cb) => cb(beamState));
}

export async function wakeBeam(): Promise<string | null> {
  if (beamState === 'waking' || beamState === 'awake') {
    return beamUrl;
  }

  beamState = 'waking';
  notifyListeners();

  if (wakePromise) {
    return wakePromise.then(() => beamUrl);
  }

  wakePromise = (async () => {
    try {
      const beamUrlEnv = import.meta.env?.VITE_SMARTSALES_BEAM_URL || 'https://smartsales.smartvid.app';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);

      const res = await fetch(`${beamUrlEnv}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (res.ok) {
        beamState = 'awake';
        beamUrl = beamUrlEnv;
        notifyListeners();
        return beamUrl;
      }

      // Beam may be scaling from zero; retry once
      await new Promise((r) => setTimeout(r, 3000));
      const res2 = await fetch(`${beamUrlEnv}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (res2.ok) {
        beamState = 'awake';
        beamUrl = beamUrlEnv;
        notifyListeners();
        return beamUrl;
      }

      beamState = 'error';
      notifyListeners();
      return null;
    } catch (err) {
      beamState = 'error';
      notifyListeners();
      return null;
    } finally {
      wakePromise = null;
    }
  })();

  return wakePromise;
}

/**
 * Check if Beam is awake without triggering a wake
 */
export function isBeamAwake(): boolean {
  return beamState === 'awake';
}

/**
 * Record that a user explicitly requested Advanced AI (triggers Beam wake)
 * This should only be called when the user explicitly clicks into Advanced AI mode
 */
export async function requestBeamForAdvancedAI(): Promise<string | null> {
  return wakeBeam();
}

/**
 * Check if a feature requires Beam backend
 * Returns false for all Free Practice and Local AI features
 */
export function requiresBeam(feature: 'free-practice' | 'local-ai' | 'advanced-ai' | 'onboarding' | 'academy' | 'library'): boolean {
  return feature === 'advanced-ai';
}

export default {
  getBeamState,
  getBeamUrl,
  onBeamStateChange,
  wakeBeam,
  isBeamAwake,
  requestBeamForAdvancedAI,
  requiresBeam,
};