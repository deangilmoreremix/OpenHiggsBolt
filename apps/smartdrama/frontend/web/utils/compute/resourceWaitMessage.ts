export interface ComputeResourceStatus {
  errorCode?: string
  safeMessage?: string
  providerAcceptanceState?: string
}

/** Queue positions belong to the server; never infer them from client timing or retries. */
export function computeResourceStatusMessage(step?: ComputeResourceStatus): string | undefined {
  if (step?.providerAcceptanceState !== 'NOT_SUBMITTED') return undefined
  if (step.errorCode === 'COMPUTE_RESOURCE_MAINTENANCE') return 'Build resources under maintenance, try later'
  if (step.errorCode === 'TOOL_WAITING_RESOURCE') return step.safeMessage?.trim() || 'Checking queue status'
  return undefined
}
