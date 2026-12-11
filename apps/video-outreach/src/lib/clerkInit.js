// Host adapter: Next (ClerkProvider) already loads Clerk, so this only reads window.Clerk.
export function getClerkInstance() {
  return typeof window === 'undefined' ? null : window.Clerk || null;
}

export function isClerkReady() {
  return !!(getClerkInstance()?.loaded);
}

export async function ensureClerkLoaded() {
  if (typeof window === 'undefined') return null;
  for (let i = 0; i < 100; i += 1) {
    if (window.Clerk?.loaded) return window.Clerk;
    await new Promise((r) => setTimeout(r, 100));
  }
  return window.Clerk || null;
}

/**
 * Call `onUser(clerk)` once, as soon as a signed-in SmartVid (Clerk) user is available: right away if there
 * already is one, otherwise when Clerk reports a sign-in. If Clerk cannot be loaded, retry a few times.
 * Returns a cancel function that removes the listener and any pending retry (call it when the page closes).
 */
export function whenClerkUser(onUser, { tries = 10, retryMs = 3000 } = {}) {
  const state = { done: false, stop: null, timer: null };
  const cancel = () => {
    state.done = true;
    if (typeof state.stop === 'function') state.stop();
    state.stop = null;
    if (state.timer) clearTimeout(state.timer);
    state.timer = null;
  };
  const fire = (clerk) => { if (state.done) return; cancel(); onUser(clerk); };
  const attempt = async (left) => {
    if (state.done) return;
    let clerk = null;
    try { clerk = (await ensureClerkLoaded()) || window.Clerk || null; } catch { clerk = null; }
    if (state.done) return;
    if (clerk?.user?.id) { fire(clerk); return; }
    if (clerk?.addListener) {
      state.stop = clerk.addListener(({ user }) => { if (user?.id) fire(clerk); });
      // Clerk may call the listener synchronously, before `state.stop` was set.
      if (state.done && typeof state.stop === 'function') { state.stop(); state.stop = null; }
      return;
    }
    if (left > 1) state.timer = setTimeout(() => attempt(left - 1), retryMs);
  };
  attempt(tries);
  return cancel;
}

export const Clerk = null;
