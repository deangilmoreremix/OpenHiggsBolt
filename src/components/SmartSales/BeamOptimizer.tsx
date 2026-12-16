'use client';

/**
 * SmartSales AI, Beam cost control.
 *
 * The hosted pod (Beam) bills while it is awake, so it must only be woken by an explicit customer action. Nothing here talks to
 * the pod: no /health probe, no prefetch, no preconnect, no heartbeat. `wakeBeam` runs the caller's own start function (the
 * studio's POST /api/smartsales/session) and the iframe load that follows is the only thing that reaches the pod.
 */

export type BeamState = 'idle' | 'waking' | 'awake' | 'error';

/** Give the pod this long to answer after the iframe is mounted before offering Retry (cold start is usually 20-60 s). */
export const BEAM_START_TIMEOUT_MS = 90_000;
/** After this long without a load the UI says the server is waking up instead of "starting". */
export const BEAM_WAKING_AFTER_MS = 4_000;
export const BEAM_SESSION_TIMEOUT_MS = 20_000;

export type BeamStage = 'starting' | 'waking' | 'slow' | 'timeout';

/** Which progress message to show for a given time since the click. */
export function stageForElapsed(elapsedMs: number): BeamStage {
  if (elapsedMs >= BEAM_START_TIMEOUT_MS) return 'timeout';
  if (elapsedMs >= 40_000) return 'slow';
  if (elapsedMs >= BEAM_WAKING_AFTER_MS) return 'waking';
  return 'starting';
}

let beamState: BeamState = 'idle';
let beamUrl: string | null = null;
const listeners = new Set<(s: BeamState) => void>();

function set(next: BeamState, url: string | null = beamUrl) {
  beamState = next;
  beamUrl = url;
  listeners.forEach((cb) => cb(next));
}

export const getBeamState = (): BeamState => beamState;
export const getBeamUrl = (): string | null => beamUrl;
export const isBeamAwake = (): boolean => beamState === 'awake';

export function onBeamStateChange(cb: (s: BeamState) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function markBeamAwake(): void {
  if (beamState === 'waking') set('awake');
}

export function resetBeam(): void {
  set('idle', null);
}

/** Starts Advanced AI: `start` must return the sign-in URL (it is the studio's session request). Never called before a click. */
export async function wakeBeam(start: () => Promise<string>): Promise<string | null> {
  set('waking', null);
  try {
    const url = await start();
    set('waking', url);
    return url;
  } catch {
    set('error', null);
    return null;
  }
}
