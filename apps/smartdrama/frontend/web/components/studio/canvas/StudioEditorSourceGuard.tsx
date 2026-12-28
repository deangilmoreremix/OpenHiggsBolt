'use client'

import { Modal } from 'antd'
import { useStudioUiStore } from '@/stores/studioUi'
import { studioEditorSourceChanged } from '@/utils/studio/studioEditorSource'

/** Keep the draft mounted, but never silently apply old coordinates to a newly selected result. */
export function StudioEditorSourceGuard() {
  const session = useStudioUiStore(state => state.imageEditSession ?? state.videoEditSession
    ?? state.videoClipSession ?? state.touchEditSession ?? state.layerSplitSession)
  const node = useStudioUiStore(state => state.nodes.find(item => item.id === session?.nodeId))
  const changed = Boolean(session && node && studioEditorSourceChanged(session.sourceIdentity, node))
  const restart = () => {
    const state = useStudioUiStore.getState()
    if (state.imageEditSession === session && state.imageEditSession) {
      state.openImageEditSession({ ...state.imageEditSession, rect: { x: 0, y: 0, w: 1, h: 1 }, selectedCells: [], regionSelected: false })
    } else if (state.videoEditSession === session && state.videoEditSession) state.openVideoEditSession(state.videoEditSession)
    else if (state.videoClipSession === session && state.videoClipSession) state.openVideoClipSession({ ...state.videoClipSession,
      range: { startSeconds: 0, endSeconds: 0, durationSeconds: 0 }, cropRect: undefined })
    else if (state.touchEditSession === session && state.touchEditSession) state.openTouchEditSession(state.touchEditSession)
    else if (state.layerSplitSession === session && state.layerSplitSession) state.openLayerSplitSession(state.layerSplitSession)
  }
  const close = () => {
    const state = useStudioUiStore.getState()
    if (state.imageEditSession === session) state.closeImageEditSession()
    else if (state.videoEditSession === session) state.closeVideoEditSession()
    else if (state.videoClipSession === session) state.closeVideoClipSession()
    else if (state.touchEditSession === session) state.closeTouchEditSession()
    else if (state.layerSplitSession === session) state.closeLayerSplitSession()
  }
  return <Modal open={changed} title="The asset being edited was updated" getContainer={false} closable={false}
    keyboard={false} mask={{ closable: false }} okText="Re-edit on the new asset" cancelText="Close this edit" onOk={restart} onCancel={close}>
    <p>The task result or asset selection changed. Your draft is kept and not submitted.</p>
    <p>Re-editing clears masks, selections or crop on the old asset; redraw text is kept.</p>
  </Modal>
}
