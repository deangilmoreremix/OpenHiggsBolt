'use client'

import { CloseOutlined, RedoOutlined, UndoOutlined } from '@ant-design/icons'
import { useStudioUiStore } from '@/stores/studioUi'
import {
  redoLayerSplitSession,
  undoLayerSplitSession
} from '@/utils/studio/studioLayerSplit'
import '@/components/studio/composer/studio-image-ai-tools.css'

export function StudioLayerSplitTopToolbar({ projectMode = false }: { projectMode?: boolean }) {
  const session = useStudioUiStore((state) => state.layerSplitSession)
  const closeLayerSplitSession = useStudioUiStore((state) => state.closeLayerSplitSession)
  const patchLayerSplitSession = useStudioUiStore((state) => state.patchLayerSplitSession)

  if (!session) return null

  return (
    <div className="studio-layer-split-top" role="toolbar" aria-label="Layer separation">
      <button type="button" aria-label="Close layer separation" onClick={() => closeLayerSplitSession()}>
        <CloseOutlined />
        <span>Layer separation</span>
      </button>
      {!projectMode ? <>
        <span className="studio-layer-split-top__divider" aria-hidden />
        <button type="button" aria-label="Revoke" disabled={session.historyPast.length === 0}
          onClick={() => patchLayerSplitSession(undoLayerSplitSession(session))}>
          <UndoOutlined />
        </button>
        <button type="button" aria-label="Redo" disabled={session.historyFuture.length === 0}
          onClick={() => patchLayerSplitSession(redoLayerSplitSession(session))}>
          <RedoOutlined />
        </button>
      </> : null}
    </div>
  )
}
