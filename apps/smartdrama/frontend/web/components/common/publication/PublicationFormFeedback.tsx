'use client'

import './publication-feedback.css'

/** Keep submission failures visible beside the action, outside a scrolling form body. */
export function PublicationFormFeedback({ error, pending }: { error: string; pending: boolean }) {
  return (
    <div className="publication-form-feedback">
      {error ? <p role="alert">{error}</p> : pending ? (
        <p role="status">The last submission result is unconfirmed. Retry to verify the original request and avoid publishing twice.</p>
      ) : null}
    </div>
  )
}
