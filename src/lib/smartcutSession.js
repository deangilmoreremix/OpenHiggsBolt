// The SmartChat editor keeps its own session cookie on its own origin, so signing out of SmartVideo GO has to end that one too, whether
// or not SmartChat is on screen. The editor's address is remembered in this browser when a session is opened; the next time Clerk reports
// nobody (or somebody else), on this page load or a later one, the editor is told to log that session out
// (components/SmartCutSignOut.jsx, mounted on every page).

const KEY = 'sv_smartcut_session'; // {origin, user}
let pending = null;

function read() {
  try { return JSON.parse(globalThis.localStorage.getItem(KEY)); } catch { return null; }
}

/** `userId` is Clerk's: an id, null when signed out, or undefined while Clerk is between the two. */
export function smartcutUserChanged(userId) {
  const session = read();
  if (userId === undefined || !session?.origin || session.user === userId) return pending ?? Promise.resolve();
  // keepalive: signing out reloads the page, which must not cancel this.
  pending ??= fetch(`${session.origin}/_gate/logout`, { method: 'POST', credentials: 'include', mode: 'no-cors', keepalive: true })
    .then(() => { if (read()?.user === session.user) globalThis.localStorage.removeItem(KEY); })
    .catch(() => { /* kept, so it is tried again */ })
    .finally(() => { pending = null; });
  return pending;
}

export function rememberSmartcutSession(origin, userId) {
  try { globalThis.localStorage.setItem(KEY, JSON.stringify({ origin, user: userId })); } catch { /* private mode: nothing to remember it in */ }
}
