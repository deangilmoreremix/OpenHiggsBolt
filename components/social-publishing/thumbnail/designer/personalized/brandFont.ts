import type { DesignProject, Layer, TextLayer } from '../model'

export const FONT_TYPES = /\.(woff2?|ttf|otf)$/i
/** Largest font file accepted. */
export const MAX_FONT_BYTES = 3 * 1048576

/** Font files loaded this session, as data URLs, so a saved design can carry the font it uses and register it again when reopened. */
const loaded = new Map<string, string>()
/** The face registered by restoreBrandFonts for a family, so a different font saved under the same name can replace it. */
const restored = new Map<string, FontFace>()
const readAsDataUrl = (file: Blob): Promise<string> => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(file) })

/** The font format a file really is (from its first bytes, not its name), or '' when it is not a font. */
export function sniffFontFormat(buf: ArrayBuffer): 'woff' | 'woff2' | 'ttf' | 'otf' | '' {
  const b = new Uint8Array(buf.slice(0, 4))
  const tag = String.fromCharCode(...b)
  if (tag === 'wOFF') return 'woff'
  if (tag === 'wOF2') return 'woff2'
  if (tag === 'OTTO') return 'otf'
  if (tag === 'true' || (b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0)) return 'ttf'
  return ''
}

/** The reason a chosen file cannot be used as a brand font before it is even read, or null when it can. */
export function checkFontUpload(file: { name: string; size: number }, confirmed: boolean): string | null {
  if (!FONT_TYPES.test(file.name)) return 'Use a WOFF, WOFF2, TTF or OTF font file.'
  if (file.size > MAX_FONT_BYTES) return 'That font file is larger than 3 MB.'
  if (file.size < 16) return 'That font file is empty.'
  if (!confirmed) return 'Tick the box to confirm you may use this font.'
  return null
}

/** The CSS family name a brand font file is registered under. */
export const brandFamilyFor = (fileName: string): string => `Brand ${fileName.replace(FONT_TYPES, '').replace(/[^\w ]+/g, ' ').trim().slice(0, 30) || 'font'}`

/**
 * Registers a brand font from a file the user owns, using the browser's FontFace API. Returns the CSS family name.
 * `confirmed` must be true: the person has said they may use this font. A file that is not really a font (wrong first bytes, or the
 * browser cannot parse it) is refused with a message instead of being used silently.
 */
export async function loadBrandFont(file: File, doc: Document = document, opts: { confirmed: boolean }): Promise<string> {
  const problem = checkFontUpload(file, opts?.confirmed === true)
  if (problem) throw new Error(problem)
  const bytes = await file.arrayBuffer()
  if (!sniffFontFormat(bytes)) throw new Error('That file is not a usable font (it is damaged or a different kind of file). The default font is used instead.')
  const family = brandFamilyFor(file.name)
  try {
    const face = new FontFace(family, bytes)
    await face.load()
    doc.fonts.add(face)
    // Make sure the browser can use it for canvas text right now, so the preview and the export draw the same letters.
    await doc.fonts.load?.(`16px "${family}"`)
  } catch {
    throw new Error('That font file could not be read by the browser (it may be damaged). The default font is used instead.')
  }
  try { loaded.set(family, await readAsDataUrl(file)) } catch { /* the font still works this session; it just cannot be saved with a design */ }
  return family
}

/** Whether a brand font family is registered in this page right now. */
export const brandFontReady = (family: string): boolean => loaded.has(family)

/** The data URL of a brand font loaded this session (for keeping it on this device), or '' when unknown. */
export const brandFontData = (family: string): string => loaded.get(family) ?? ''

/** The brand-font families (those uploaded here) named by the text layers of a design. */
export function brandFamiliesIn(p: DesignProject): string[] {
  const out = new Set<string>()
  for (const l of p.layers) if (l.kind === 'text') for (const m of String((l as TextLayer).fontFamily || '').matchAll(/"(Brand [^"]+)"/g)) out.add(m[1])
  return [...out]
}

/**
 * Waits until every brand font a design uses can be drawn (document.fonts.load), so a preview and an export made from the same design
 * use the same letters. Returns the families that could not be loaded: those text layers are drawn in the fallback font, and the caller
 * must say so.
 */
export async function waitForBrandFonts(p: DesignProject, docArg?: Document): Promise<string[]> {
  const failed: string[] = []
  // Looked up only when a brand font is used, so a design without one also exports where there is no document (tests, workers).
  const doc = docArg ?? (typeof document !== 'undefined' ? document : undefined)
  for (const family of brandFamiliesIn(p)) {
    let ok = loaded.has(family) && !!doc
    if (ok && doc) { try { await doc.fonts.load?.(`16px "${family}"`); ok = doc.fonts.check ? doc.fonts.check(`16px "${family}"`) : true } catch { ok = false } }
    if (!ok) failed.push(family)
  }
  return failed
}

/** The uploaded fonts a design uses (family -> data URL), for saving with the design. Empty when it uses none. */
export function fontsUsedBy(p: DesignProject): Record<string, string> {
  const out: Record<string, string> = {}
  for (const l of p.layers) {
    if (l.kind !== 'text') continue
    for (const m of String((l as TextLayer).fontFamily || '').matchAll(/"(Brand [^"]+)"/g)) { const d = loaded.get(m[1]); if (d) out[m[1]] = d }
  }
  return out
}

const dataUrlToBytes = (u: string): ArrayBuffer => {
  const bin = atob(u.slice(u.indexOf(',') + 1))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

/** Registers fonts saved with a design again (after a reload). A family already registered with the same bytes is skipped; one registered with DIFFERENT bytes is replaced, so a design (or a bulk batch) always draws with its own saved font. A font that cannot load is left to the fallback. */
export async function restoreBrandFonts(fonts: Record<string, string> | undefined, doc: Document = document): Promise<void> {
  if (!fonts) return
  for (const [family, dataUrl] of Object.entries(fonts)) {
    if (loaded.get(family) === dataUrl || !/^data:/i.test(dataUrl)) continue
    try {
      const buf = dataUrlToBytes(dataUrl)
      const face = new FontFace(family, buf)
      await face.load()
      const old = restored.get(family)
      if (old) { try { doc.fonts.delete(old) } catch { /* already gone */ } }
      doc.fonts.add(face)
      restored.set(family, face)
      loaded.set(family, dataUrl)
    } catch { /* the fallback font is used */ }
  }
}

/** Uses the brand font for every text layer except the play icon. Other properties stay as they are. */
export function applyBrandFont(p: DesignProject, family: string): DesignProject {
  if (!family) return p
  const stack = `"${family}", Inter, system-ui, sans-serif`
  return { ...p, layers: p.layers.map((l: Layer) => (l.kind === 'text' && l.name !== 'Play icon' ? ({ ...(l as TextLayer), fontFamily: stack } as Layer) : l)) }
}
