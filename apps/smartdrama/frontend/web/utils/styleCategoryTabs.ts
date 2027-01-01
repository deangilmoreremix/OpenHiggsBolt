type StyleCategoryLike = {
  code?: string | null
  label?: string | null
}

const ALL_STYLE_CATEGORY_CODE = 'all'
const ALL_STYLE_CATEGORY_LABEL = 'All'

export function isAllStyleCategory(category: StyleCategoryLike): boolean {
  const code = String(category.code || '').trim().toLowerCase()
  if (code === ALL_STYLE_CATEGORY_CODE) return true
  return String(category.label || '').trim() === ALL_STYLE_CATEGORY_LABEL
}

export function visibleStyleCategories<T extends StyleCategoryLike>(rows: T[]): T[] {
  return rows.filter((row) => !isAllStyleCategory(row))
}

export function resolveActiveStyleCategoryCode(
  visible: Array<Pick<StyleCategoryLike, 'code'>>,
  currentCode: string
): string {
  const current = String(currentCode || '').trim()
  if (visible.some((row) => String(row.code || '').trim() === current)) return current
  return String(visible[0]?.code || '').trim() || current
}

/** The category labels come from the backend; its codes are stable, so older backends are shown in English too. */
const STYLE_CATEGORY_NAMES: Record<string, string> = {
  all: 'All',
  comic_drama: 'Comic drama',
  live_action: 'Live action',
  three_d: '3D',
  chinese: 'Chinese style',
  two_d: '2D',
  chibi: 'Chibi',
  game: 'Game',
  japanese: 'Anime',
  western: 'Western',
  korean: 'Korean'
}

export function withStyleCategoryNames<T extends StyleCategoryLike>(rows: T[]): T[] {
  return rows.map((row) => {
    const name = STYLE_CATEGORY_NAMES[String(row.code || '').trim().toLowerCase()]
    return name ? { ...row, label: name } : row
  })
}
