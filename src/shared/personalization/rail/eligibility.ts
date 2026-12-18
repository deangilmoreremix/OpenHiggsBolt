/** Before/after and head-to-head comparison demos are never personalized. */
const COMPARISON = /(^|[^a-z])(vs|versus|comparison|before-?after|before-and-after)([^a-z]|$)/i

export function isComparisonDemo(demo: { slug?: string; title?: string } | null | undefined): boolean {
  return COMPARISON.test(`${demo?.slug ?? ''} ${demo?.title ?? ''}`)
}
