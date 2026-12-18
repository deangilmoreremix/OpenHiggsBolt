/**
 * Plain-language failure codes for website discovery.
 *
 * The worker (and the client that talks to it) report failures as internal strings: "robots.txt disallows crawling the homepage",
 * "Site blocks automated access (CAPTCHA / auth wall)", "Job not found", "BEAM_503", "BEAM_UNREACHABLE: ...". None of that
 * belongs in front of a customer. `classifyDiscoveryFailure` maps it to one stable code and one customer message. The messages
 * never name the provider or the platform it runs on, never carry a stack trace and never repeat the raw worker text.
 */

export type DiscoveryErrorCode =
  | 'DISCOVERY_ROBOTS_BLOCKED'   // the site's robots.txt does not allow automated reading
  | 'DISCOVERY_SITE_BLOCKED'     // a security check, CAPTCHA or sign-in wall stopped the read
  | 'DISCOVERY_SITE_UNREACHABLE' // the site could not be opened
  | 'DISCOVERY_INVALID_URL'      // the address is not one we can read
  | 'DISCOVERY_JOB_LOST'         // the read was lost on our side and could not be restarted
  | 'DISCOVERY_INTERRUPTED'      // the read was interrupted and could not be resumed
  | 'DISCOVERY_UNAVAILABLE'      // the reading service is not available right now
  | 'DISCOVERY_TIMEOUT'          // the read (or the call to the service) took too long
  | 'DISCOVERY_FAILED'           // anything else

export interface DiscoveryFailure {
  code: DiscoveryErrorCode
  /** Safe to show to a customer as is. */
  message: string
  /** True when trying again later can reasonably work. */
  retryable: boolean
}

const BY_HAND = 'You can also type your business details in by hand.'

export const DISCOVERY_MESSAGES: Record<DiscoveryErrorCode, { message: string; retryable: boolean }> = {
  DISCOVERY_ROBOTS_BLOCKED: { message: `This website asks automated tools not to read it, so we could not. ${BY_HAND}`, retryable: false },
  DISCOVERY_SITE_BLOCKED: { message: `This website blocks automated readers (for example with a security check or a sign-in page), so we could not read it. ${BY_HAND}`, retryable: false },
  DISCOVERY_SITE_UNREACHABLE: { message: 'We could not open that website. Check the address and try again.', retryable: true },
  DISCOVERY_INVALID_URL: { message: 'That website address cannot be read. Check it and try again.', retryable: false },
  DISCOVERY_JOB_LOST: { message: 'Reading the website was interrupted and could not be restarted. Please try again.', retryable: true },
  DISCOVERY_INTERRUPTED: { message: 'Reading the website was interrupted and could not be resumed. The pages found so far are kept. Try again.', retryable: true },
  DISCOVERY_UNAVAILABLE: { message: 'Reading websites is not available right now. Please try again in a few minutes.', retryable: true },
  DISCOVERY_TIMEOUT: { message: 'Reading this website took too long. The pages read so far are kept. Try again in a moment.', retryable: true },
  DISCOVERY_FAILED: { message: `We could not read that website. Please try again. ${BY_HAND}`, retryable: true },
}

export function discoveryFailure(code: DiscoveryErrorCode): DiscoveryFailure {
  return { code, ...DISCOVERY_MESSAGES[code] }
}

export const isDiscoveryErrorCode = (v: unknown): v is DiscoveryErrorCode =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(DISCOVERY_MESSAGES, v)

export interface FailureInput {
  /** The job's error text, or the client's transport code (BEAM_503, BEAM_404, BEAM_TIMEOUT, BEAM_UNREACHABLE: ...). */
  error?: string | null
  /** The worker's `blocked_reason` for a challenge it detected. */
  blockedReason?: string | null
}

/** Map a worker or transport failure to a code and a customer message. Never throws; unknown input is `DISCOVERY_FAILED`. */
export function classifyDiscoveryFailure(input: FailureInput | string | null | undefined): DiscoveryFailure {
  const { error, blockedReason } = typeof input === 'string' || input == null ? { error: input ?? '', blockedReason: '' } : input
  const text = String(error ?? '')
  if (/robots\.txt/i.test(text)) return discoveryFailure('DISCOVERY_ROBOTS_BLOCKED')
  if (blockedReason || /captcha|auth wall|blocks automated|challenge/i.test(text)) return discoveryFailure('DISCOVERY_SITE_BLOCKED')
  if (/^BEAM_404\b|job not found|JOB_NOT_FOUND/i.test(text)) return discoveryFailure('DISCOVERY_JOB_LOST')
  if (/^BEAM_400\b/i.test(text)) return discoveryFailure('DISCOVERY_INVALID_URL')
  if (/time limit|timed out|timeout|^BEAM_TIMEOUT\b|abort/i.test(text)) return discoveryFailure('DISCOVERY_TIMEOUT')
  if (/homepage could not be fetched|could not be fetched/i.test(text)) return discoveryFailure('DISCOVERY_SITE_UNREACHABLE')
  if (/^BEAM_(NOT_CONFIGURED|UNREACHABLE|401|403|429|5\d\d)\b|WORKER_TIMEOUT/i.test(text)) return discoveryFailure('DISCOVERY_UNAVAILABLE')
  return discoveryFailure('DISCOVERY_FAILED')
}
