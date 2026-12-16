// Console logging for the App Router error boundaries (app/error.tsx and
// app/global-error.tsx).
//
// The boundaries show visitors a generic screen and never render the error. That
// leaves nothing to diagnose from, so we write a short line to the visitor's own
// browser console instead. It carries the error's name, a truncated message, the
// Next.js digest (which matches the server log entry for a server-render failure)
// and the page's pathname.
//
// What this logs, so nobody is surprised by it: the message and the pathname are
// the parts that make a report diagnosable, and either can contain identifiers
// (a record id in a path, a value in a message). They stay in the visitor's own
// browser console, which only that visitor (or a tool they have installed that
// captures the console) can read. Nothing is sent over the network.
//
// Deliberately left out: the stack trace, and the query string and hash.
//
// Logging must never make a failure worse: this runs inside an error boundary, so
// it swallows its own errors.

const MAX_MESSAGE_LENGTH = 300;

export function logBoundaryError(
  boundary: 'page' | 'global',
  error: (Error & { digest?: string }) | null | undefined,
): void {
  try {
    if (!error || typeof console === 'undefined' || typeof console.error !== 'function') return;

    const name = typeof error.name === 'string' && error.name ? error.name : 'Error';
    const message = String(error.message ?? '').slice(0, MAX_MESSAGE_LENGTH);

    // Separate arguments, not one interpolated string: the browser treats the first
    // string as a format string, so a message containing "%s" or "%o" would swallow
    // or mangle the arguments after it.
    console.error(`[${boundary} error boundary]`, name, message, {
      digest: error.digest ?? null,
      path: typeof window !== 'undefined' ? window.location.pathname : null,
    });
  } catch {
    // Nothing to do: a logging failure must not become a second error.
  }
}
