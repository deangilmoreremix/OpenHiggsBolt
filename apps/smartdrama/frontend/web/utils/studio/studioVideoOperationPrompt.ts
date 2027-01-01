import type { StudioVideoClipRange } from '@/types/studio'
import { formatStudioVideoClipRange } from './studioVideoClip'

export function studioVideoOperationPromptLead(
  purpose: 'reshoot' | 'continuation',
  sourceTitle: string,
  range?: StudioVideoClipRange
): string {
  const source = `@${sourceTitle}`
  if (purpose === 'continuation') return `Continue from the end of ${source}: `
  return range
    ? `Reshoot the ${formatStudioVideoClipRange(range)} segment of ${source}: `
    : `Reshoot the selected segment of ${source}: `
}

export function replaceStudioVideoOperationPromptLead(
  prompt: string,
  previous: string | undefined,
  next: string
): string {
  if (previous && prompt.startsWith(previous)) return next + prompt.slice(previous.length)
  if (previous) return prompt
  return prompt.trim() ? `${next} ${prompt}` : next
}

export function studioVideoOperationUserPrompt(prompt: string, lead?: string): string {
  return lead && prompt.startsWith(lead) ? prompt.slice(lead.length).trim() : prompt.trim()
}
