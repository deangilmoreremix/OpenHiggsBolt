// Console logging for the App Router error boundaries (app/error.tsx and
// app/global-error.tsx).
//
// The boundaries show visitors a generic screen and never render the error. That
// leaves nothing to diagnose from, so we write a short line to the visitor's own
// browser console instead. It carries the error's name, a truncated message and the
// Next.js digest (which matches the server log entry for a server-render failure).
//
// Deliberately left out: the stack trace, and anything from the URL (query string,
// hash) that could hold personal data. Nothing is sent over the network.

const MAX_MESSAGE_LENGTH = 300;

export function logBoundaryError(
  boundary: 'page' | 'global',
  error: (Error & { digest?: string }) | null | undefined,
): void {
  if (typeof console === 'undefined' || !error) return;

  const name = typeof error.name === 'string' && error.name ? error.name : 'Error';
  const message = String(error.message ?? '').slice(0, MAX_MESSAGE_LENGTH);

  console.error(`[${boundary} error boundary] ${name}: ${message}`, {
    digest: error.digest ?? null,
    path: typeof window !== 'undefined' ? window.location.pathname : null,
  });
}
