import type {
  PublicProjectAccessReasonCode,
  PublicProjectDetailRow
} from '~/types/business-api'

const VIEW_REASON_TEXT: Record<string, string> = {
  PROJECT_UNAVAILABLE: 'Project removed',
  NO_APPROVED_SNAPSHOT: 'Nothing published',
  PROJECT_CONTENT_SHARING_DISABLED: 'Project not open',
  RIGHTS_RESTRICTED: 'Content unavailable',
  PUBLISHED_SNAPSHOT_UNAVAILABLE: 'Published content unavailable'
}

const COPY_REASON_TEXT: Record<string, string> = {
  PROJECT_UNAVAILABLE: 'Project removed',
  NO_APPROVED_SNAPSHOT: 'Nothing published',
  PROJECT_CONTENT_NOT_VIEWABLE: 'Project not viewable',
  PROJECT_COPY_DISABLED: 'Copy not allowed',
  PROJECT_TYPE_UNSUPPORTED: 'Copy not supported',
  RIGHTS_RESTRICTED: 'Content can\'t be copied',
  PUBLISHED_SNAPSHOT_UNAVAILABLE: 'Published content unavailable'
}

export function publicProjectAccessReasonText(
  reasonCode: PublicProjectAccessReasonCode | null | undefined,
  operation: 'view' | 'copy'
): string {
  const code = String(reasonCode || '').trim()
  if (!code) return operation === 'view' ? 'Not viewable' : 'Not copyable'
  return (operation === 'view' ? VIEW_REASON_TEXT : COPY_REASON_TEXT)[code]
    || (operation === 'view' ? 'Not viewable' : 'Not copyable')
}

export function resolvePublicProjectAccess(detail: PublicProjectDetailRow | null) {
  const canView = typeof detail?.canViewProjectContent === 'boolean'
    ? detail.canViewProjectContent
    : detail?.allowPreview === true
  const canCopy = typeof detail?.canCopyProject === 'boolean'
    ? detail.canCopyProject
    : canView && detail?.allowCopy === true && detail?.projectType === 'movie'
  return {
    canView,
    canCopy,
    viewReasonText: canView
      ? ''
      : publicProjectAccessReasonText(detail?.viewProjectContentReasonCode, 'view'),
    copyReasonText: canCopy
      ? ''
      : publicProjectAccessReasonText(detail?.copyProjectReasonCode, 'copy'),
    copyRequiresLogin: detail?.copyRequiresLogin !== false
  }
}
