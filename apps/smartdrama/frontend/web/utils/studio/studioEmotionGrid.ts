import type { StudioEmotionFace } from '@/types/studio'

export const STUDIO_EMOTION_LABELS = [
  ['Delighted', 'Elated', 'Exhilarated', 'Disbelief', 'Startled'],
  ['Tender', 'Joyful', 'Nervous', 'Wary', 'Distant'],
  ['Attached', 'Friendly', 'Composed', 'Cold', 'Forbidding'],
  ['Gentle comfort', 'Calm', 'Reserved', 'Indifferent', 'Detached'],
  ['Serene', 'Content', 'Placid', 'Unmoved', 'Aloof']
] as const
const clamp = (v: number) => Math.max(-1, Math.min(1, Number.isFinite(v) ? v : 0))
export function emotionGridPoint(affinity: number, arousal: number) {
  const column = Math.round((clamp(affinity) + 1) * 2)
  const row = Math.round((1 - clamp(arousal)) * 2)
  return {
    column,
    row,
    affinity: column / 2 - 1,
    arousal: 1 - row / 2,
    label: STUDIO_EMOTION_LABELS[row][column]
  }
}
export function buildStudioEmotionPrompt(face: StudioEmotionFace): string {
  const point = emotionGridPoint(face.affinity, face.arousal)
  const { x, y, w, h } = face.rect
  const percent = (v: number) => `${(v * 100).toFixed(1)}%`
  return `Adjust only the facial micro-expression of the specified person in the source image to "${point.label}". The target face is in a rectangle measured from the top-left origin of the source image: left ${percent(x)}, top ${percent(y)}, width ${percent(w)}, height ${percent(h)}; use the face in this region to locate the target, the region is not a crop instruction. Intimate-to-distant level ${point.affinity}, calm-to-excited level ${point.arousal} (range -1 to 1). Natural expression with eyes, brows and mouth coordinated. Keep identity, facial proportions, hairstyle, makeup, costume, body pose, background, composition, frame and lighting unchanged; leave other people and regions unchanged. Do not add boxes, text or new people; output the full original frame.`
}
