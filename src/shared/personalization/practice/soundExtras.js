// soundExtras.js
//
// The opt-in sound feature that needs a one-time model download: captions made from the demo's own speech
// (Whisper, about 40 MB). (The natural voice-over lives in the remix app only; this app has no local voice engine.) Nothing here runs or downloads until the
// visitor clicks; both run on their own computer. The pure helpers are unit tested; `makeCaptionCues`
// lazy-loads the engine.

export const CAPTION_MODEL = 'onnx-community/whisper-tiny_timestamped';
export const CAPTION_MODEL_SIZE = '40 MB';

/**
 * Whisper words (Remotion captions: text with a leading space, startMs/endMs from the clip start) -> caption lines
 * in output time. `trimStart`/`rate` follow the Edit tab, so lines stay in step with a trimmed or sped-up video.
 */
export function cuesFromWords(words, { trimStart = 0, rate = 1, maxDuration = Infinity, perLine = 6 } = {}) {
  const r = rate > 0 ? rate : 1;
  const list = (Array.isArray(words) ? words : [])
    .map((w) => ({ text: String(w.text || '').trim(), start: (w.startMs / 1000 - trimStart) / r, end: (w.endMs / 1000 - trimStart) / r }))
    .filter((w) => w.text && Number.isFinite(w.start) && Number.isFinite(w.end) && w.end > 0 && w.start < maxDuration)
    .map((w) => ({ ...w, start: Math.max(0, w.start), end: Math.min(maxDuration, Math.max(w.end, w.start + 0.05)) }));
  const cues = [];
  for (let i = 0; i < list.length; i += perLine) {
    const chunk = list.slice(i, i + perLine);
    cues.push({ id: `cue_${cues.length}`, start: chunk[0].start, end: chunk[chunk.length - 1].end, text: chunk.map((w) => w.text).join(' ') });
  }
  return cues;
}

/** The sentence the voice reads: the visitor's own details, never invented offers or prices. */
export function voiceScript({ firstName = '', company = '', offer = '', headline = '' } = {}) {
  const t = (v) => String(v || '').trim();
  const parts = [];
  if (t(headline)) parts.push(t(headline));
  else {
    if (t(firstName)) parts.push(`Hi ${t(firstName)}.`);
    if (t(company)) parts.push(`Welcome to ${t(company)}.`);
  }
  if (t(offer)) parts.push(t(offer));
  return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 280);
}

/** Make caption lines from the clip's speech. Rejects with AbortError if the visitor declines the download. */
export async function makeCaptionCues(videoUrl, { onProgress, signal } = {}) {
  const { transcribeInBrowser } = await import('../../captionStudio/transcribeClient.js');
  // Remote demo clips are not in the page's connect-src; the preview plays them through the media proxy, so transcribe the same URL.
  const { toPlayablePreviewMediaUrl } = await import('../preview/remoteMedia')
  const { captions } = await transcribeInBrowser(toPlayablePreviewMediaUrl(videoUrl), { model: CAPTION_MODEL, onProgress, signal });
  return captions;
}
