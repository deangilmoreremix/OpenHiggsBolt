import type { CanvasPublicationState } from '@/types/canvas-api'
export function canvasPublicationStateLabel(
  state?: CanvasPublicationState,
): string {
  if (!state) return 'Unpublished'
  if (state.visibility === 'ADMIN_OFFLINE') return 'Unpublished'
  if (state.pendingId)
    return state.isPublic ? 'Old version public · new in review' : 'Pending review'
  if (state.reviewStatus === 'REJECTED')
    return state.isPublic ? 'Old version public · new rejected' : 'Rejected'
  if (state.isPublic)
    return state.hasUnpublishedChanges ? 'Public · unpublished changes' : 'Public'
  return state.hasApprovedVersion ? 'Withdrawn' : 'Unpublished'
}
