'use client'

import { GlobalOutlined, LinkOutlined, ShareAltOutlined } from '@ant-design/icons'
import { message } from 'antd'
import { lazy, Suspense, useState } from 'react'
import { StudioCanvasPopover } from '@/components/studio/canvas/StudioCanvasPopover'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import type { CanvasProjectWorkspaceRuntime } from '@/hooks/studio/useCanvasProjectWorkspace'
import { apiErrorMessage } from '@/utils/apiError'
import { withAppBasePath } from '@/utils/appBasePath'
import { canvasShareCreate, canvasShareList } from '@/utils/business/canvas'
import { canvasAccessUncertaintyStore, createCanvasAccessLinkSafely } from '@/utils/canvas/canvasAccessCreation'
import { copyPlainText } from '@/utils/clipboard'
import './studio-publish-share.css'

const StudioCanvasPublicationModal = lazy(() => import('./StudioCanvasPublicationModal'))

/** 与协作面板「创建分享」的默认有效期一致。 */
const CANVAS_SHARE_VALID_DAYS = 7

export function StudioCanvasPublishShare({
  canvasRuntime
}: {
  canvasRuntime?: CanvasProjectWorkspaceRuntime | null
}) {
  const [open, setOpen] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  const [sharing, setSharing] = useState(false)
  const canvasProjectId = canvasRuntime?.project ? String(canvasRuntime.project.projectId) : ''

  const publish = () => {
    setOpen(false)
    if (!canvasProjectId) {
      message.warning('The canvas isn\'t saved as a project yet; can\'t publish')
      return
    }
    if (canvasRuntime?.role !== 'OWNER') {
      message.warning('Only the canvas owner can publish')
      return
    }
    setPublishOpen(true)
  }

  const share = async () => {
    if (sharing) return
    if (!canvasProjectId) {
      message.warning('The canvas isn\'t saved as a project yet; can\'t share')
      return
    }
    if (canvasRuntime?.role !== 'OWNER') {
      message.warning('Only the canvas owner can share')
      return
    }
    if (canvasAccessUncertaintyStore.read(canvasProjectId, 'share')) {
      message.warning('The last share may have been created; check the collaboration panel first')
      return
    }
    setSharing(true)
    try {
      const result = await createCanvasAccessLinkSafely(
        async () => (await canvasShareList(canvasProjectId)).items || [],
        () => canvasShareCreate({ projectId: canvasProjectId, validDays: CANVAS_SHARE_VALID_DAYS })
      )
      if (result.status === 'created') {
        const token = result.value.shareToken || ''
        if (!token) {
          message.error('Share created but no copyable link returned')
          return
        }
        const link = `${window.location.origin}${withAppBasePath('/canvas/share')}#token=${encodeURIComponent(token)}`
        const copied = await copyPlainText(link)
        if (!copied) {
          message.error('Share link created but copy failed, try later')
          return
        }
        setOpen(false)
        message.success('Share link copied')
        return
      }
      if (result.status === 'uncertain') {
        canvasAccessUncertaintyStore.write(canvasProjectId, 'share', {
          beforeIds: result.beforeIds,
          newActiveIds: result.newActiveIds
        })
        message.warning('Share creation result uncertain; check the collaboration panel before creating again')
        return
      }
      message.error(apiErrorMessage(result.error, 'Failed to create share'))
    } finally {
      setSharing(false)
    }
  }

  const panel = (
    <section className="studio-publish-share" aria-label="Publish and share">
      <h2>Publish and share</h2>
      <button type="button" className="studio-publish-share__action" onClick={publish}>
        <span className="studio-publish-share__icon" aria-hidden><GlobalOutlined /></span>
        <span>
          <strong>Publish to showcase</strong>
          <small>Publish your work and process so more creators can see it.</small>
        </span>
      </button>
      <button type="button" className="studio-publish-share__action" disabled={sharing} onClick={() => void share()}>
        <span className="studio-publish-share__icon" aria-hidden><LinkOutlined /></span>
        <span>
          <strong>Share link</strong>
          <small>Anyone with this link can view and copy your canvas.</small>
        </span>
      </button>
    </section>
  )

  return (
    <>
      <StudioCanvasTooltip title="Publish and share" open={open ? false : undefined}>
        <StudioCanvasPopover
          open={open}
          onOpenChange={setOpen}
          trigger="click"
          placement="bottomRight"
          arrow={false}
          content={panel}
          classNames={{ root: 'studio-publish-share-popover' }}
        >
          <button
            type="button"
            className="studio-topbar__icon-trigger"
            aria-label="Publish and share"
            aria-haspopup="dialog"
            aria-expanded={open}
          >
            <ShareAltOutlined />
          </button>
        </StudioCanvasPopover>
      </StudioCanvasTooltip>
      <Suspense fallback={null}>
        {canvasRuntime && <StudioCanvasPublicationModal
          open={publishOpen}
          runtime={canvasRuntime}
          onOpenChange={setPublishOpen}
          onSuccess={() => { void canvasRuntime?.refreshProject() }}
        />}
      </Suspense>
    </>
  )
}
