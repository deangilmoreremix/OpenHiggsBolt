/**
 * Word-timestamped transcription for the Personalization Modal, on this app's own in-browser Whisper (src/shared/captionStudio/transcribeClient.js).
 * Runs on the viewer's device through Transformers.js; the model downloads once from Hugging Face after the existing consent prompt.
 */
// @ts-ignore -- untyped JS module
import { transcribeInBrowser } from '../../captionStudio/transcribeClient.js'

export interface CaptionLine { text: string; startMs: number; endMs: number }
export interface Progress { stage?: string; progress?: number; message?: string }

/** Word timing is better with the larger models (measured: tiny is about 0.4 s late on word starts, base and small about 0.25 s). */
export const WHISPER_MODEL_ID = 'onnx-community/whisper-tiny_timestamped'
export const WHISPER_CHOICES: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'onnx-community/whisper-base_timestamped', label: 'Accurate timing (80 MB)' },
  { id: 'onnx-community/whisper-tiny_timestamped', label: 'Fast (40 MB)' },
  { id: 'onnx-community/whisper-small_timestamped', label: 'Best timing (250 MB)' },
]

/** Speech to text for a video's audio, as word-level captions (milliseconds from the start). */
export async function transcribeVideo(
  src: string,
  opts: { onProgress?: (p: Progress) => void; signal?: AbortSignal; language?: string; model?: string } = {},
): Promise<{ text: string; captions: CaptionLine[] }> {
  const run = transcribeInBrowser as unknown as (s: string, o: object) => Promise<{ text?: string; captions?: unknown[] }>
  const out = await run(src, { model: WHISPER_MODEL_ID, ...opts })
  return { text: String(out.text || ''), captions: (out.captions as CaptionLine[]) ?? [] }
}
