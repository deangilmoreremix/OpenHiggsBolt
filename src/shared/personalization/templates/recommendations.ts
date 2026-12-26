/**
 * Design recommendations for the Preview step: a goal → a short list (about six) of designs that
 * suit it, instead of a wall of every design. Pure and deterministic (same input → same list).
 *
 * A design is only recommended when it can really render here: it supports the project's aspect ratio and
 * the pictures it REQUIRES exist (`requiredMedia`). Designs that cover the whole frame are ranked below
 * overlays unless the goal asks for a scene. The full library stays one click away (the template browser).
 */
import type { PreviewAspectRatio } from '../preview/types'
import type { RemotionDesignCategory, RemotionDesignMediaRole, RemotionDesignTemplate } from './types'
import { designSupportsAspect } from './aspectSupport'

export type DesignGoalId = 'introduce' | 'promote-offer' | 'show-product' | 'brand-moment' | 'stand-out'

export interface DesignGoal {
  id: DesignGoalId
  label: string
  description: string
  /** Categories that serve the goal, best first. */
  categories: RemotionDesignCategory[]
}

export const DESIGN_GOALS: readonly DesignGoal[] = Object.freeze([
  { id: 'introduce', label: 'Introduce my business', description: 'Name and headline up front.', categories: ['animated-headline', 'lower-third', 'logo-reveal'] },
  { id: 'promote-offer', label: 'Promote an offer', description: 'A clear call to action.', categories: ['promo-cta', 'animated-headline', 'lower-third'] },
  { id: 'show-product', label: 'Show a product', description: 'Pictures and numbers.', categories: ['other', 'data-visualization', 'promo-cta'] },
  { id: 'brand-moment', label: 'A brand moment', description: 'Logo reveal or end sting.', categories: ['logo-reveal', 'transition', 'visual-effect'] },
  { id: 'stand-out', label: 'Stand out', description: 'Bold motion and effects.', categories: ['visual-effect', 'full-scene', 'animated-headline'] },
])

/** Words in a design's name or description that suit a kind of business or a tone. Plain keyword match, nothing learned. */
const CATEGORY_WORDS: Array<[RegExp, string[]]> = [
  [/restaurant|cafe|café|bakery|bar|pizza|food|catering|dining/i, ['menu', 'food', 'dish', 'dining', 'recipe', 'price']],
  [/real estate|realtor|property|homes?\b|listing/i, ['property', 'listing', 'home', 'house', 'tour']],
  [/auto|car|dealer|vehicle|motor/i, ['car', 'vehicle', 'speed', 'drive', 'showcase']],
  [/gym|fitness|yoga|sport|trainer/i, ['fitness', 'energy', 'bold', 'workout', 'sport']],
  [/salon|beauty|spa|barber|cosmetic/i, ['beauty', 'elegant', 'glow', 'style']],
  [/shop|store|retail|boutique|e-?commerce/i, ['shop', 'product', 'sale', 'price', 'offer']],
]
const TONE_WORDS: Array<[RegExp, string[]]> = [
  [/bold|energetic|confident|exciting/i, ['bold', 'energy', 'dynamic', 'impact']],
  [/elegant|luxur|refined|premium/i, ['elegant', 'minimal', 'luxury', 'clean']],
  [/friendly|warm|playful|fun/i, ['playful', 'friendly', 'fun', 'warm']],
  [/professional|trust|reliable|expert/i, ['clean', 'corporate', 'professional', 'minimal']],
]

export interface BusinessHint { category?: string | null; tone?: string | null }

/** Why a design suits the business: the words of the category or tone found in the design's own name or description. */
export function businessAffinity(design: Pick<RemotionDesignTemplate, 'name' | 'description'>, hint?: BusinessHint | null): string | null {
  if (!hint) return null
  const text = `${design.name} ${design.description}`.toLowerCase()
  const find = (table: Array<[RegExp, string[]]>, value?: string | null) => {
    if (!value) return null
    for (const [re, words] of table) {
      if (!re.test(value)) continue
      const hit = words.find((w) => text.includes(w))
      if (hit) return hit
    }
    return null
  }
  const cat = find(CATEGORY_WORDS, hint.category)
  if (cat) return `suits ${hint.category}`
  const tone = find(TONE_WORDS, hint.tone)
  return tone ? `matches a ${hint.tone} tone` : null
}

export interface RecommendInput {
  designs: readonly RemotionDesignTemplate[]
  aspectRatio: PreviewAspectRatio
  goal: DesignGoalId
  /** Which pictures the customer has assigned. */
  available: Partial<Record<RemotionDesignMediaRole, boolean>>
  /** Designs the aspect ratio rules out, already filtered by the caller's support check. */
  isSupported?: (design: RemotionDesignTemplate) => boolean
  limit?: number
  /** The business's own category and tone, when known: a small nudge among designs that already fit the goal. */
  business?: BusinessHint | null
}

export interface DesignRecommendation { design: RemotionDesignTemplate; score: number; reason: string }

export function recommendDesigns(input: RecommendInput): DesignRecommendation[] {
  const { designs, aspectRatio, goal, available, limit = 6 } = input
  const goalDef = DESIGN_GOALS.find((g) => g.id === goal) ?? DESIGN_GOALS[0]
  const scored: DesignRecommendation[] = []
  for (const design of designs) {
    if (input.isSupported && !input.isSupported(design)) continue
    if (!designSupportsAspect(design.aspectRatios, aspectRatio)) continue
    if (design.previewCompatible === false) continue
    // A design that needs a picture the customer does not have would render empty.
    if ((design.requiredMedia ?? []).some((role) => !available[role])) continue
    const rank = goalDef.categories.indexOf(design.category)
    if (rank < 0) continue
    let score = 100 - rank * 20
    // overlays sit on the customer's footage; whole-frame scenes replace it
    if (design.category === 'full-scene' && goal !== 'stand-out') score -= 30
    // using the customer's own pictures/logo is a plus
    if ((design.media ?? []).some((m) => available[m.role])) score += 5
    const fit = businessAffinity(design, input.business)
    if (fit) score += 8
    scored.push({ design, score, reason: fit ? `${goalDef.label} · ${fit}` : goalDef.label })
  }
  // deterministic: score desc, then name, then id
  scored.sort((a, b) => b.score - a.score || a.design.name.localeCompare(b.design.name) || a.design.id.localeCompare(b.design.id))
  return scored.slice(0, limit)
}

export interface GoalSuggestion { goal: DesignGoalId; reason: string }

/**
 * Which goal to preselect, and why. Uses only what is really known: an offer the customer entered,
 * a booking link the business's own site publishes, product pictures the customer assigned.
 * With none of those it falls back to "introduce" with no claim.
 */
export function suggestGoal(input: {
  hasOffer: boolean
  hasProductImages: boolean
  booking?: { sourceUrl: string; provider?: string } | null
  /** Facts the business published and the person has not typed themselves. Only ever named in the reason when true. */
  published?: { offer?: boolean; event?: boolean; products?: boolean }
}): GoalSuggestion {
  if (input.hasOffer) return { goal: 'promote-offer', reason: 'You added an offer, so a clear call to action fits.' }
  if (input.published?.offer) return { goal: 'promote-offer', reason: 'Their website publishes a current offer, so a clear call to action fits.' }
  if (input.published?.event) return { goal: 'promote-offer', reason: 'Their website lists an upcoming event, so a clear call to action fits.' }
  if (input.booking) {
    const via = input.booking.provider ? ` (${input.booking.provider})` : ''
    return { goal: 'promote-offer', reason: `Their website has online booking${via}, so a "book now" call to action fits.` }
  }
  if (input.hasProductImages) return { goal: 'show-product', reason: 'You have product pictures to show.' }
  if (input.published?.products) return { goal: 'show-product', reason: 'Their website lists products, so showing them fits.' }
  return { goal: 'introduce', reason: 'A good first video: who you are and what you do.' }
}
