'use client'

import { CloseOutlined, LoadingOutlined, PlayCircleOutlined } from '@ant-design/icons'
import type { StudioFlowAutoPipelineState } from '@/hooks/studio/useStudioFlowAutoPipeline'
import { studioFlowAutoPipelineStageTitle } from '@/utils/studio/studioFlowAutoPipelineRunner'

export function StudioFlowAutoPipelineBanner({
  state,
  onCancel,
  onDismiss,
  onExpand,
  onAbandon,
  onResume,
  onStart
}: {
  state: StudioFlowAutoPipelineState
  onCancel: () => void
  onDismiss: () => void
  onExpand?: () => void
  onAbandon?: () => void
  onResume?: () => void
  onStart?: () => void
}) {
  if (
    !state.running
    && !state.awaitingConfirmation
    && !state.progress
    && !state.errorMessage
    && !state.canResume
  ) return null

  if (state.awaitingConfirmation) {
    return (
      <article className="studio-flow-auto-pipeline is-awaiting-confirmation" role="status">
        <header>
          <strong>The Agent is ready for the full pipeline</strong>
          <button type="button" className="studio-flow-auto-pipeline__icon-btn" aria-label="Not yet" onClick={onDismiss}>
            <CloseOutlined />
          </button>
        </header>
        <p>The script is on the canvas. Start and I'll keep existing nodes and results and only fill the missing steps.</p>
        {onStart ? (
          <div className="studio-flow-auto-pipeline__footer">
            <button type="button" className="studio-flow-auto-pipeline__resume" onClick={onStart}>
              <PlayCircleOutlined />
              Start full auto creation
            </button>
          </div>
        ) : null}
      </article>
    )
  }

  const progress = state.progress
  const isDone = progress?.stage === 'done' && !state.running
  const resumeStage = state.failedStage
    ? studioFlowAutoPipelineStageTitle(state.failedStage)
    : ''
  const bodyMessage = progress?.message
    ?? state.errorMessage
    ?? (state.running ? 'Advancing the pipeline…' : '')

  if (state.dismissed && state.canResume && !state.running) {
    return (
      <div className="studio-flow-auto-pipeline studio-flow-auto-pipeline--compact" role="status">
        <div className="studio-flow-auto-pipeline__compact-copy">
          <strong>Auto creation can continue</strong>
          <span>{resumeStage ? `Resume from "${resumeStage}"` : 'Continue from the break after topping up'}</span>
        </div>
        <div className="studio-flow-auto-pipeline__compact-actions">
          {onExpand ? (
            <button type="button" className="studio-flow-auto-pipeline__text-btn" onClick={onExpand}>
              Details
            </button>
          ) : null}
          {onResume ? (
            <button type="button" className="studio-flow-auto-pipeline__resume studio-flow-auto-pipeline__resume--compact" onClick={onResume}>
              <PlayCircleOutlined />
              Continue
            </button>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <article
      className={[
        'studio-flow-auto-pipeline',
        state.running ? 'is-running' : '',
        isDone ? 'is-done' : '',
        state.canResume && !state.running ? 'is-interrupted' : ''
      ].filter(Boolean).join(' ')}
    >
      <header>
        {state.running ? <LoadingOutlined spin /> : null}
        <strong>{progress?.title ?? (state.canResume ? 'Auto creation interrupted' : 'Auto creation')}</strong>
        {!state.running ? (
          <button type="button" className="studio-flow-auto-pipeline__icon-btn" aria-label="Collapse" title="Still resumable from the entry below after collapsing" onClick={onDismiss}>
            <CloseOutlined />
          </button>
        ) : (
          <button type="button" className="studio-flow-auto-pipeline__text-btn" onClick={onCancel}>Cancel</button>
        )}
      </header>
      {bodyMessage ? (
        <p className={state.errorMessage && !state.running && !progress?.message ? 'studio-flow-auto-pipeline__error' : undefined}>
          {bodyMessage}
        </p>
      ) : null}
      {resumeStage && state.canResume && !state.running ? (
        <p className="studio-flow-auto-pipeline__meta">Next: {resumeStage}</p>
      ) : null}
      {typeof progress?.percent === 'number' ? (
        <div className="studio-flow-auto-pipeline__bar" aria-hidden>
          <span style={{ width: `${Math.max(0, Math.min(100, progress.percent))}%` }} />
        </div>
      ) : null}
      {state.canResume && !state.running && onResume ? (
        <div className="studio-flow-auto-pipeline__footer">
          <button type="button" className="studio-flow-auto-pipeline__resume" onClick={onResume}>
            <PlayCircleOutlined />
            Continue from break
          </button>
          {onAbandon ? (
            <button type="button" className="studio-flow-auto-pipeline__text-btn" onClick={onAbandon}>
              Abandon resume
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}
