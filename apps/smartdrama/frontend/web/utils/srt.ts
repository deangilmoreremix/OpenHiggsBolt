/** SubRip text from the preview timeline's subtitle track, timed in seconds from the start of the video. */
export interface SrtCue { start: number; duration: number; text?: string | null }

function stamp(seconds: number): string {
  const ms = Math.round(Math.max(0, seconds) * 1000)
  const pad = (value: number, width = 2) => String(value).padStart(width, '0')
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`
}

/** Empty when no cue has text. Blank lines inside a cue are removed: they would end it early. */
export function toSrt(cues: SrtCue[]): string {
  return cues
    .map((cue) => ({ ...cue, text: String(cue.text || '').replace(/\r/g, '').replace(/\n\s*\n/g, '\n').trim() }))
    .filter((cue) => cue.text && cue.duration > 0)
    .sort((a, b) => a.start - b.start)
    .map((cue, index) => `${index + 1}\n${stamp(cue.start)} --> ${stamp(cue.start + cue.duration)}\n${cue.text}\n`)
    .join('\n')
}
