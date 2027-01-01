'use client'

import { withAppBasePath } from '@/utils/appBasePath'
import { useState } from 'react'
import { Button } from 'antd'
import { PublicationBadge } from './PublicationStatus'

export interface PublicationHistoryVersion {
  publicationId: string
  projectName: string
  reviewStatus: string
  reviewReason?: string
  isPublic: boolean
  visibility?: string
}

export function PublicationHistory({ versions, loading, error, onRetry, versionHref }: {
  versions: PublicationHistoryVersion[] | null
  loading: boolean
  error: string
  onRetry: () => void
  versionHref: (id: string) => string
}) {
  const [limit, setLimit] = useState(20)
  return <section className="studio-publication-history" aria-label="Publication history" aria-busy={loading}>
    <p className="studio-publication__hint">Each record is the fixed version at submission time; viewing history does not change the current draft.</p>
    {error ? <div role="alert" className="studio-publication__error">{error}<Button onClick={onRetry}>Reload</Button></div> : null}
    {loading && !versions ? <p role="status">Loading publication history…</p> : null}
    {!loading && versions?.length === 0 ? <div className="studio-publication-history__empty">No publication records</div> : null}
    {versions?.slice(0, limit).map(version => {
      const href = versionHref(version.publicationId)
      const internalHref = href.startsWith('/') && !href.startsWith('//') ? href : undefined
      return <article className="studio-publication-history__item" key={version.publicationId}>
        <div className="studio-publication-history__heading"><strong>{version.projectName}</strong>
          <PublicationBadge status={version.reviewStatus} label={({ PENDING: 'Pending review', APPROVED: 'Approved', REJECTED: 'Rejected', CANCELLED: 'Canceled' } as Record<string, string>)[version.reviewStatus] || 'Not submitted'} />
        </div>
        <div className="studio-publication-history__meta"><span>Version {version.publicationId}</span>
          <span>{version.isPublic ? 'Currently public' : version.visibility === 'ADMIN_OFFLINE' ? 'Unpublished' : version.reviewStatus === 'APPROVED' ? 'Past version · not public' : 'Not public'}</span>
        </div>
        {version.reviewReason ? <details className={`studio-publication-history__reason is-${version.reviewStatus === 'REJECTED' ? 'danger' : 'neutral'}`} open={version.reviewStatus === 'REJECTED'}><summary>Review notes</summary><p>{version.reviewReason}</p></details> : null}
        {internalHref ? <a className="studio-publication-history__link" href={withAppBasePath(internalHref)} target="_blank" rel="noopener noreferrer">View fixed version ↗</a> : null}
      </article>
    })}
    {versions && versions.length > limit ? <Button block onClick={() => setLimit(value => value + 20)}>Load more records</Button> : null}
  </section>
}
