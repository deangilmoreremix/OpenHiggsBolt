import { canonicalTokenKey as canonical } from './tokenSchema'

/** Typed re-export so TS modules share the schema's key resolution instead of duplicating it. */
export const canonicalTokenKey = (name: string): string | null => canonical(name)
