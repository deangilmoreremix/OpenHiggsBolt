/**
 * Canvas plumbing shared by the designer's renderer and its render worker: a normal <canvas> on the page, an OffscreenCanvas
 * inside a Web Worker, so the same drawing code runs in both and a bulk run does not freeze the page.
 */
type Surface2d = HTMLCanvasElement | OffscreenCanvas

const hasDom = () => typeof document !== 'undefined' && typeof document.createElement === 'function'

/** A drawing surface of w x h: a <canvas> where there is a page, an OffscreenCanvas in a worker. */
export function makeCanvas(width: number, height: number): Surface2d {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  if (!hasDom() && typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h)
  if (!hasDom()) throw new Error('Drawing is not supported here.')
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

/** The 2D context of a surface, or an error that says so in plain words. */
export function get2d(canvas: Surface2d): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | null
  if (!ctx) throw new Error('Drawing is not supported in this browser.')
  return ctx
}

/** The surface as an image file; null when the browser cannot make that type (the caller then tries another). */
export function canvasToBlob(canvas: Surface2d, type = 'image/png', quality?: number): Promise<Blob | null> {
  const off = canvas as OffscreenCanvas
  if (typeof off.convertToBlob === 'function') return off.convertToBlob({ type, quality }).catch(() => null)
  return new Promise((resolve) => { try { (canvas as HTMLCanvasElement).toBlob((b) => resolve(b || null), type, quality) } catch { resolve(null) } })
}
