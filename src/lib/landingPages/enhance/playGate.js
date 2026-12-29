/**
 * The "play" gate: loading is not a play, and only genuine viewing counts.
 *
 * A video that starts by itself (autoplay, muted) is not a visitor watching. A `play` (and the 25/50/75/complete milestones that follow it) is
 * credited only once the VISITOR has interacted with the player: a click, tap or key press on the player or its controls, unmuting, a seek by
 * gesture, fullscreen, or pressing an embed's facade. A play that begins before that is held (`play(fn)` returns null) and released by the first
 * `touch()` while it is still playing. Pausing or ending drops the held play. A video the visitor starts is always preceded by a gesture,
 * so a page without autoplay behaves exactly as before.
 */
export function createPlayGate() {
  let touched = false;
  let pending = null;
  return {
    get touched() { return touched; },
    /** Playback began. Returns `fn` when it may be recorded now, else holds it and returns null. */
    play(fn) { if (touched) return fn; pending = fn; return null; },
    /** The visitor interacted. Returns the held play (to record now) or null. */
    touch() { touched = true; const p = pending; pending = null; return p; },
    /** Paused or ended before any interaction: nothing is owed. */
    stop() { pending = null; },
  };
}
