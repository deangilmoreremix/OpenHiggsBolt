/**
 * The Photo Studio's categories and the styles each one offers. One list, read by the studio page and by the MCP
 * (photo_studio_styles), so the tool can never offer a style the page does not.
 */
export const PHOTO_STUDIO_CATEGORIES = [
  'E-commerce', 'Lifestyle', 'Food & Beverage', 'Tech & Electronics', 'Beauty & Fashion', 'Health & Wellness',
] as const

export const PHOTO_STUDIO_STYLES: Record<(typeof PHOTO_STUDIO_CATEGORIES)[number], string[]> = {
  'E-commerce': ['Studio White', 'Marble Clean', 'Dark Moody', 'Gradient Pop', 'Flat Lay'],
  'Lifestyle': ['Urban Street', 'Golden Hour', 'Cozy Interior', 'Scandi Living', 'Café Scene'],
  'Food & Beverage': ['Restaurant Plated', 'Rustic Table', 'Bright & Fresh', 'Dark Kitchen', 'Flat Lay Food'],
  'Tech & Electronics': ['Dark Techy', 'Clean Desk', 'Neon Glow', 'Blueprint', 'Holographic'],
  'Beauty & Fashion': ['Beauty Flat Lay', 'Skin Texture', 'Fashion Editorial', 'Pastel Minimal', 'Gold Luxury'],
  'Health & Wellness': ['Nature Organic', 'Spa Minimal', 'Active Sports', 'Clean Science', 'Sunrise Glow'],
}

/** The styles for a category; an unknown category gets the last group, as the page always did. */
export const stylesForCategory = (category: string): string[] =>
  PHOTO_STUDIO_STYLES[category as keyof typeof PHOTO_STUDIO_STYLES] ?? PHOTO_STUDIO_STYLES['Health & Wellness']
