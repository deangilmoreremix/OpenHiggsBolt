/**
 * Quality check for ONE spoken line, as shown under the voiced line in the Spoken personalization panel. Every check is computed from what
 * the panel really has (the line as written, the audio samples, the video length, the dictionary entries, the pages this session requested);
 * none returns a fixed pass. What cannot be checked is 'not-checked', and what only a person can judge is 'review', never 'pass'.
 * Checks that need a project (captions, layers, audio tracks, exported file) do not exist here: this host has none of those inputs.
 */
import { audioStats } from '../runtime/wav'
import { fitSpeech } from '../../speechScripts'
import type { PaidReport } from './paidHosts'

export type QaStatus = 'pass' | 'warn' | 'fail' | 'review' | 'not-checked'
export interface QaCheck { id: string; label: string; status: QaStatus; detail: string; fix?: string }

export interface SpokenLineQaInput {
  /** The line with variables filled in, as written. */
  writtenText: string
  /** What the voice was told to say (dictionary applied). */
  spokenText: string
  applied: ReadonlyArray<{ written: string; spoken: string; layer?: string }>
  samples: Float32Array
  sampleRate: number
  /** The line was made with sample data (not this contact's own details). */
  preview: boolean
  /** The dictionary was switched off for this line ("hear it as written"). */
  asWritten: boolean
  /** Every dictionary entry that could apply (saved + the ones typed in the panel). */
  entries: ReadonlyArray<{ written: string; spoken?: string }>
  videoSec: number | null | undefined
  speed: number
  paid: PaidReport | null | undefined
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\p{M}\p{P}\p{S}\s]+/gu, '')

/** The paid-request detector as a row of the list. */
export function paidCheck(paid: PaidReport | null | undefined): QaCheck {
  if (!paid) return { id: 'paid', label: 'No paid AI used', status: 'not-checked', detail: 'The page\'s network use was not recorded.' }
  if (paid.calls.length) return { id: 'paid', label: 'No paid AI used', status: 'warn', detail: `This page contacted ${paid.calls.map((c) => `${c.service} (${c.count} request${c.count === 1 ? '' : 's'})`).join(', ')}. That is expected only if you used a paid feature elsewhere on this page; the voice and this check use none.`, fix: 'The free local voices make no paid request.' }
  if (!paid.complete) return { id: 'paid', label: 'No paid AI used', status: 'not-checked', detail: `${paid.inspected} requests were inspected, but the browser had already dropped older ones, so a paid call earlier cannot be ruled out.` }
  return { id: 'paid', label: 'No paid AI used', status: 'pass', detail: `${paid.inspected} requests since this page opened; none to a paid AI service.` }
}

export function runSpokenLineQa(i: SpokenLineQaInput): QaCheck[] {
  const out: QaCheck[] = []

  // 1. variables resolved: nothing like {{first_name}} may reach the voice, and sample data is named as such
  const left = i.writtenText.match(/\{\{[^}]*\}\}/g)
  out.push(left
    ? { id: 'tokens', label: 'Personalization filled in', status: 'fail', detail: `Unresolved: ${[...new Set(left)].join(', ')}.`, fix: 'Fill these in for the contact, or change the line.' }
    : i.preview
      ? { id: 'tokens', label: 'Personalization filled in', status: 'warn', detail: 'This line was made with sample data, not this contact\'s own details.', fix: 'Fill in the business details and preview again before using it.' }
      : { id: 'tokens', label: 'Personalization filled in', status: 'pass', detail: 'No {{tokens}} left; every variable was filled from the business details.' })

  // 2. the audio itself
  const a = audioStats(i.samples)
  const clipped = i.samples.length ? i.samples.reduce((n, v) => n + (Math.abs(v) >= 0.999 ? 1 : 0), 0) / i.samples.length : 0
  out.push(a.rms < 0.005
    ? { id: 'silent', label: 'Audio is not silent', status: 'fail', detail: `Level ${a.rms.toFixed(4)} (RMS) is effectively silent.`, fix: 'Preview again or pick another voice.' }
    : { id: 'silent', label: 'Audio is not silent', status: 'pass', detail: `Level ${a.rms.toFixed(3)} (RMS), peak ${a.peak.toFixed(2)}.` })
  out.push(clipped > 0.001
    ? { id: 'clip', label: 'Audio is not clipped', status: 'warn', detail: `${(clipped * 100).toFixed(2)}% of samples are at full scale.`, fix: 'Lower the volume.' }
    : { id: 'clip', label: 'Audio is not clipped', status: 'pass', detail: `Peak ${a.peak.toFixed(2)}.` })

  // 3. line against the video
  const sec = i.samples.length / i.sampleRate
  if (!i.videoSec) out.push({ id: 'fit', label: 'Speech fits the video', status: 'not-checked', detail: 'The video length is not known (no video is chosen, or its length could not be read).' })
  else {
    const f = fitSpeech(sec, i.videoSec, i.speed)
    out.push(f.fits
      ? { id: 'fit', label: 'Speech fits the video', status: 'pass', detail: `Speech ${sec.toFixed(1)}s, video ${i.videoSec.toFixed(1)}s.` }
      : { id: 'fit', label: 'Speech fits the video', status: 'fail', detail: `Speech is ${sec.toFixed(1)}s, ${f.overBySec}s longer than the video (${i.videoSec.toFixed(1)}s), so the end would be cut off.`, fix: f.speed ? `Speed up to ${f.speed}x, or shorten the wording.` : 'Even the fastest speed is too slow: shorten the line.' })
  }

  // 4. pronunciation: entries that apply to this line were applied; anything the dictionary changed is something to listen to
  if (i.asWritten) out.push({ id: 'pronunciation', label: 'Pronunciation dictionary applied', status: 'review', detail: 'The dictionary is switched off for this line, so the voice says it as written.', fix: 'Untick "Hear it as written" to use your dictionary.' })
  else {
    const written = norm(i.writtenText)
    const done = new Set(i.applied.map((x) => norm(x.written)))
    const missed = i.entries.filter((e) => e.written?.trim() && norm(e.written) && written.includes(norm(e.written)) && !done.has(norm(e.written)))
    if (missed.length) out.push({ id: 'pronunciation', label: 'Pronunciation dictionary applied', status: 'warn', detail: `Matches in the line that were not applied: ${[...new Set(missed.map((m) => m.written))].join(', ')} (another voice or language layer may take precedence).`, fix: 'Check the entry\'s voice and language, then preview again.' })
    else if (i.applied.length) out.push({ id: 'pronunciation', label: 'Pronunciation dictionary applied', status: 'review', detail: `Said differently from how it is written: ${i.applied.map((x) => `${x.written} → ${x.spoken}`).join(', ')}. Listen to confirm it sounds right.` })
    else out.push({ id: 'pronunciation', label: 'Pronunciation dictionary applied', status: 'review', detail: i.entries.length ? 'None of your dictionary entries appear in this line. Names are said as the voice reads them: listen once to confirm.' : 'No dictionary entry applies. Names are said as the voice reads them: listen once to confirm.' })
  }

  out.push(paidCheck(i.paid))
  return out
}

export function qaSummary(checks: readonly QaCheck[]): { fail: number; warn: number; review: number; pass: number; notChecked: number; ok: boolean } {
  const n = (s: QaStatus) => checks.filter((c) => c.status === s).length
  return { fail: n('fail'), warn: n('warn'), review: n('review'), pass: n('pass'), notChecked: n('not-checked'), ok: n('fail') === 0 }
}
