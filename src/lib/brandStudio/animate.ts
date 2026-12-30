/** seedance-lite-i2v only accepts 5 or 10 seconds (checked against MuAPI's OpenAPI schema and a live 422). */
export const DURATIONS = [5, 10] as const
export const DEFAULT_DURATION = 5

/** Any number -> the nearest duration MuAPI accepts. */
export const normalizeDuration = (d: unknown): 5 | 10 => (Number(d) > 7 ? 10 : 5)
export const RESOLUTIONS = ['480p', '720p', '1080p'] as const

/** Default motion prompt per source type (Open-Pomelli's DEFAULT_PROMPTS). */
export const SOURCE_PROMPTS = {
  asset: 'Subtle hero motion: slow camera push-in toward the focal subject, gentle parallax on background elements, ambient light shifts. Brand-consistent mood. Preserve typography and composition.',
  photoshoot: 'Slow rotational camera move around the product, soft light play across the surface, premium reveal feel. Preserve product geometry, color and shadows.',
  image: 'Cinematic motion that suits the image. Subtle camera move, gentle ambient motion in environmental elements. Preserve subject geometry.',
} as const
export type SourceType = keyof typeof SOURCE_PROMPTS
