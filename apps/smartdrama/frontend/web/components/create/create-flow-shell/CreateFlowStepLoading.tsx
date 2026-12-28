import { AppLoadingIndicator } from '~/components/common/AppLoadingIndicator'

interface CreateFlowStepLoadingProps {
  label?: string
}

export function CreateFlowStepLoading({
  label = 'Preparing the workflow page…'
}: CreateFlowStepLoadingProps) {
  return (
    <div
      className="create-step-swap-placeholder"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <AppLoadingIndicator label={label} inline />
    </div>
  )
}
