/** Cards that play real footage: the plain full-frame video clip, and the clip card (upstream ClipCard). */
export const FOOTAGE_CARDS = ['video-clip', 'clip-card'] as const;
export const isFootage = (cardId: string): boolean => (FOOTAGE_CARDS as readonly string[]).includes(cardId);

/** Upstream ClipCard is used inside one camera move per piece of footage; two in a row never share one (rule P4). */
export const FOOTAGE_CAMERAS = ['spotlight', 'orbit'] as const;
export type FootageCamera = (typeof FOOTAGE_CAMERAS)[number];
export const footageCamera = (n: number): FootageCamera => FOOTAGE_CAMERAS[n % FOOTAGE_CAMERAS.length];
