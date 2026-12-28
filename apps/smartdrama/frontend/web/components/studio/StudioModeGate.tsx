'use client'

import { ApartmentOutlined, LoadingOutlined } from '@ant-design/icons'
import type { StudioMode } from '@/types/studio'

export function StudioModeGate({
  onChoose,
  enteringMode = null,
  error = ''
}: {
  onChoose: (mode: StudioMode) => void
  enteringMode?: StudioMode | null
  error?: string
}) {
  const entering = enteringMode !== null
  return (
    <main className="studio-mode-gate">
      <div className="studio-mode-gate__panel">
        <span className="studio-mode-gate__eyebrow">AID Studio · Workspace</span>
        <h1>Enter free canvas</h1>
        <p>Start from any node and organize assets and content freely.</p>
        {error ? <p className="studio-mode-gate__error" role="alert">{error}</p> : null}
        <div className="studio-mode-gate__choices" style={{ gridTemplateColumns:'1fr' }}>
          <button type="button" disabled={entering} onClick={() => onChoose('free')}>
            {enteringMode === 'free' ? <LoadingOutlined spin /> : <ApartmentOutlined />}
            <strong>Free canvas</strong>
            <span>{enteringMode === 'free' ? 'Entering…' : 'Start from any node; nothing is written to the step workflow.'}</span>
          </button>
        </div>
      </div>
    </main>
  )
}
