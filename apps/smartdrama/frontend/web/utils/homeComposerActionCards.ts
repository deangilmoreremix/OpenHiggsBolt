export type HomeComposerActionKind = 'movie' | 'series' | 'studio' | 'tutorial'

export interface HomeComposerActionCardDef {
  kind: HomeComposerActionKind
  title: string
  imageFile: 'moive.png' | 'series.png' | 'studio.png' | 'study.png'
  comingSoon?: boolean
  comingSoonLabel?: string
  onboardingId?: string
}

export function homeComposerActionClickTarget(
  kind: HomeComposerActionKind
): HomeComposerActionKind {
  return kind
}

export const HOME_COMPOSER_ACTION_CARDS: readonly HomeComposerActionCardDef[] = [
  { kind: 'movie', title: 'Make a film', imageFile: 'moive.png' },
  { kind: 'series', title: 'Make a series', imageFile: 'series.png' },
  {
    kind: 'tutorial',
    title: 'Tutorial',
    imageFile: 'study.png',
    onboardingId: 'nav-tutorial'
  },
  {
    kind: 'studio',
    title: 'Infinite canvas',
    imageFile: 'studio.png'
  }
]
