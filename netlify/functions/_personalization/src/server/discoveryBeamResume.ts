/**
 * A worker job can disappear while a person is still waiting: the worker keeps its jobs in memory and scales to zero after a short
 * idle time, so a slow poll can find the job gone ("Job not found", surfaced by the client as `BEAM_404`). With a saved checkpoint the
 * worker says "interrupted" and the status route already resumes it. With none, the only way forward is to start the same request again.
 *
 * This module is that second path: rebuild the SAME request from what the job row remembers (never from the caller), send it once
 * more under the same worker job id, and count it. The count is bounded so a worker that keeps losing the job cannot loop forever.
 * Raising the worker's keep-warm time would make this rarer, but that is a paid setting and an owner decision (see the worker README).
 */
import type { BeamDiscoveryRequest } from './discoveryBeamClient'

/** How many times one job may be started again after the worker lost it. */
export const MAX_BEAM_RESUBMITS = 2

export const BEAM_RESUBMITS_KEY = 'beamResubmits'

type Telemetry = Record<string, unknown> | null | undefined

export const resubmitCount = (telemetry: Telemetry): number => {
  const n = telemetry?.[BEAM_RESUBMITS_KEY]
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

/** The request the job was first made with, rebuilt from its saved telemetry. */
export function beamRequestFromTelemetry(websiteUrl: string, telemetry: Telemetry, beamJobId: string): BeamDiscoveryRequest {
  const t = telemetry ?? {}
  const strings = (k: string) => (Array.isArray(t[k]) ? (t[k] as string[]) : undefined)
  const num = (k: string) => (typeof t[k] === 'number' ? (t[k] as number) : undefined)
  return {
    website_url: websiteUrl,
    depth: t['depth'] === 'complete_profile' ? 'complete_profile' : 'deep',
    max_pages: num('maxPages'),
    max_assets: num('maxAssets'),
    categories: strings('categories'),
    profile_sections: strings('profileSections'),
    include_assets: t['includeAssets'] === false ? false : undefined,
    include_sections: strings('includeSections'),
    exclude_sections: strings('excludeSections'),
    cache_reuse: true,
    job_id: beamJobId,
  }
}

export type ResubmitOutcome =
  | { kind: 'restarted'; telemetry: Record<string, unknown> }
  /** The restart could not be sent this time (the worker is down); attempts remain, so the next poll tries again. */
  | { kind: 'retry_later'; telemetry: Record<string, unknown> }
  /** Every allowed restart is used (or the restart could not be sent): the job cannot finish any more. */
  | { kind: 'gave_up'; telemetry: Record<string, unknown> }

/**
 * Start a lost job again, once per call, within `MAX_BEAM_RESUBMITS`. Every attempt is counted, successful or not, so the bound holds
 * even when the worker is down. The returned telemetry carries the new count and `restarting: true` for the progress display.
 */
export async function resubmitLostBeamJob(args: {
  websiteUrl: string
  telemetry: Telemetry
  beamJobId: string
  correlationId: string
  startBeam: (req: BeamDiscoveryRequest, correlationId: string) => Promise<{ jobId: string; error?: string }>
}): Promise<ResubmitOutcome> {
  const used = resubmitCount(args.telemetry)
  const base = { ...(args.telemetry ?? {}) }
  if (used >= MAX_BEAM_RESUBMITS) return { kind: 'gave_up', telemetry: { ...base, restarting: false } }
  const next = { ...base, [BEAM_RESUBMITS_KEY]: used + 1 }
  const sent = await args.startBeam(beamRequestFromTelemetry(args.websiteUrl, args.telemetry, args.beamJobId), args.correlationId)
  if (sent.error || !sent.jobId) {
    // Counted, and not "restarting": nothing is running. The next poll tries again until the bound is reached.
    return { kind: used + 1 >= MAX_BEAM_RESUBMITS ? 'gave_up' : 'retry_later', telemetry: { ...next, restarting: false } }
  }
  return { kind: 'restarted', telemetry: { ...next, restarting: true } }
}
