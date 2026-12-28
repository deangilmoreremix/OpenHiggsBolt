'use client'

import { Component, type ErrorInfo, type ReactNode } from 'react'
import { App, Button } from 'antd'
import { CloseOutlined, ReloadOutlined } from '@ant-design/icons'
import { StudioFreeThemeScope } from '../theme/StudioFreeThemeProvider'

export function DirectorStageLoading() {
  return (
    <div className="director-stage-loading" role="status" aria-live="polite" aria-label="Opening 3D previz">
      <div className="director-stage-loading__panel">
        <div className="director-stage-loading__mark" aria-hidden="true"><span>AI·D</span><i /></div>
        <strong>Opening 3D previz</strong>
        <p>Preparing scene, characters and camera controllers</p>
        <div className="director-stage-loading__track" aria-hidden="true"><span /></div>
        <div className="director-stage-loading__steps" aria-hidden="true">
          <span className="is-active">Scenes</span><span>Model</span><span>Camera</span>
        </div>
      </div>
    </div>
  )
}

export function DirectorStageRuntimeError({ reason, onRetry, onClose, title = '3D viewport initialization failed', retryLabel = 'Retry' }: {
  reason: string; onRetry: () => void; onClose: () => void; title?: string; retryLabel?: string
}) {
  return (
    <div className="director-stage-loading director-stage-loading--error" role="alert">
      <div className="director-stage-loading__panel">
        <div className="director-stage-loading__mark is-error" aria-hidden="true"><span>AI·D</span><i /></div>
        <strong>{title}</strong>
        <p>{reason}</p>
        <div className="director-stage-loading__actions">
          <Button icon={<CloseOutlined />} onClick={onClose}>Back to canvas</Button>
          <Button type="primary" icon={<ReloadOutlined />} onClick={onRetry}>{retryLabel}</Button>
        </div>
      </div>
    </div>
  )
}

interface DirectorStageBoundaryProps {
  children: ReactNode
  onClose: () => void
}

interface DirectorStageBoundaryState {
  failed: boolean
}

export function DirectorStageBoundary(props: DirectorStageBoundaryProps) {
  return (
    <StudioFreeThemeScope themeOverride="soft-mist" className="director-theme-scope">
      <App component={false}>
        <DirectorStageErrorBoundary {...props} />
      </App>
    </StudioFreeThemeScope>
  )
}

class DirectorStageErrorBoundary extends Component<DirectorStageBoundaryProps, DirectorStageBoundaryState> {
  state: DirectorStageBoundaryState = { failed: false }

  static getDerivedStateFromError(): DirectorStageBoundaryState {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[Studio Director] Director desk failed to load', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="director-stage-loading director-stage-loading--error" role="alert">
        <div className="director-stage-loading__panel">
          <div className="director-stage-loading__mark is-error" aria-hidden="true"><span>AI·D</span><i /></div>
          <strong>3D director desk failed to load</strong>
          <p>The canvas is unaffected; exit and retry, or reload the page.</p>
          <div className="director-stage-loading__actions">
            <Button icon={<CloseOutlined />} onClick={this.props.onClose}>Back to canvas</Button>
            <Button type="primary" icon={<ReloadOutlined />} onClick={() => window.location.reload()}>Reload</Button>
          </div>
        </div>
      </div>
    )
  }
}
