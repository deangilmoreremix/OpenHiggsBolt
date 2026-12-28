// Self-heal for a failed script download.
//
// A page is built from many small script files ("chunks"). If one of them fails to download (the host
// answered 502 during a deploy swap, the connection dropped, or an old chunk no longer exists after a
// redeploy), React throws and the App Router error boundary shows "Something went wrong" until the visitor
// clicks Try again. Reloading the page fetches the current files and almost always fixes it, so the
// boundaries (app/error.tsx and app/global-error.tsx) do that once on their own.
//
// The reload is limited to one per five minutes, kept in sessionStorage. If the reload fails the same
// way, the visitor gets the normal error screen for the rest of that window instead of a reload loop. When sessionStorage is not
// available (some private modes) there is no way to remember a reload happened, so no reload is done.

const STORAGE_KEY = 'chunk-error-reload-at';
const COOLDOWN_MS = 5 * 60_000;

const CHUNK_ERROR_PATTERNS = [
  /Loading chunk [\w-]+ failed/i,
  /Loading CSS chunk [\w-]+ failed/i,
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Refused to execute script.*MIME type/i,
  /A bad HTTP response code \(\d+\) was received when fetching the script/i,
];

export function isChunkLoadError(error: { name?: unknown; message?: unknown } | null | undefined): boolean {
  if (!error) return false;
  if (error.name === 'ChunkLoadError') return true;
  const message = typeof error.message === 'string' ? error.message : '';
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

/** Reloads the page once when `error` is a failed script download. Returns true when it started a reload. */
export function reloadOnceForChunkError(
  error: { name?: unknown; message?: unknown } | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!isChunkLoadError(error)) return false;
  try {
    const last = Number(window.sessionStorage.getItem(STORAGE_KEY));
    if (last && now - last >= 0 && now - last < COOLDOWN_MS) return false;
    window.sessionStorage.setItem(STORAGE_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}
