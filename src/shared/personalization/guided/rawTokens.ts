/**
 * Raw personalization placeholders ({{firstname}}, [[name]], %NAME% ...) that would show as typed in a video.
 * Local, pure and dependency-free; the export gate in AdvancedRenderPanel uses it to hold back an unfilled placeholder.
 */
const TOKEN_RE = /\{\{\s*[\w.\- ]+\s*\}\}|\[\[\s*[\w.\- ]+\s*\]\]|%[A-Z_]{3,}%|\{\s*(?:first|last)?name\s*\}|\[\s*(?:first|last)?name\s*\]|<<\s*[\w. -]+\s*>>/gi

export function findUnresolvedTokens(text: string | undefined | null): string[] {
  if (!text) return []
  return [...new Set(text.match(TOKEN_RE) ?? [])]
}

export interface TokenSource { layers: { text?: string; visible?: boolean }[]; brand?: Partial<Record<string, unknown>>; clientForm?: Record<string, unknown> }

/** Every distinct raw placeholder in visible layer text, brand values or the client form. */
export function collectTokens(src: TokenSource): string[] {
  const texts: string[] = []
  for (const l of src.layers ?? []) if (l.visible !== false && typeof l.text === 'string') texts.push(l.text)
  for (const v of Object.values(src.brand ?? {})) if (typeof v === 'string') texts.push(v)
  for (const v of Object.values(src.clientForm ?? {})) if (typeof v === 'string') texts.push(v)
  return [...new Set(texts.flatMap((t) => findUnresolvedTokens(t)))]
}
