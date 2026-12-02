/** Scroll distance from the top before the header may hide. */
export const HEADER_HIDE_AFTER = 120;
/** Ignore scroll jitter smaller than this (px per update). */
const DEADBAND = 4;

/**
 * Whether the landing header should be hidden after a scroll update.
 * It hides while scrolling down past HEADER_HIDE_AFTER and comes back on any
 * scroll up; it always shows near the top and while `pinned` (an in-page jump
 * is running, or focus is inside the header).
 */
export function nextHeaderHidden({
  y,
  dy,
  hidden,
  pinned,
}: {
  /** Current scroll position. */
  y: number;
  /** Change since the last update (positive = down). */
  dy: number;
  /** Whether it is hidden now. */
  hidden: boolean;
  pinned: boolean;
}): boolean {
  if (pinned || y < HEADER_HIDE_AFTER) return false;
  if (dy > DEADBAND) return true;
  if (dy < -DEADBAND) return false;
  return hidden;
}
