import type { StudioMediaKind } from '@/types/studio'

const FALLBACK_COST: Record<StudioMediaKind, number> = {
  image: 6,
  video: 8,
  audio: 4,
  text: 2
}

export function estimateStudioCredits(input: {
  costCredits?: number | null
  count?: number
  durationSeconds?: number
  mediaKind?: StudioMediaKind
}): number {
  const mediaKind = input.mediaKind ?? 'image'
  const base = Math.max(0, input.costCredits ?? FALLBACK_COST[mediaKind])
  const count = Math.max(1, Math.floor(input.count ?? 1))
  const duration = mediaKind === 'video' ? Math.max(1, input.durationSeconds ?? 1) : 1
  return Math.round(base * count * duration * 10_000) / 10_000
}

export function studioCreditPresentation(
  credits: number,
  options?: { isFree?: boolean; authoritative?: boolean }
): { visible: string; ariaLabel: string } {
  if (options?.isFree) {
    return {
      visible: 'No credits',
      ariaLabel: 'No SmartDrama credits'
    }
  }
  const amount = new Intl.NumberFormat('en-US', {
    useGrouping: false,
    maximumFractionDigits: 4
  }).format(Math.max(0, credits))
  if (options?.authoritative) {
    return {
      visible: String(amount),
      ariaLabel: `Server quote ${amount} credits`
    }
  }
  return {
    visible: `About ${amount}`,
    ariaLabel: `Local estimate about ${amount} credits; server quote applies`
  }
}
