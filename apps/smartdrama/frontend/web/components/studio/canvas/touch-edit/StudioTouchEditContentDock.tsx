'use client'

import { UnorderedListOutlined } from '@ant-design/icons'
import { useStudioUiStore } from '@/stores/studioUi'
import { canSubmitTouchEdit } from '@/utils/studio/touchEditSessionModel'
import { studioRegionThumbStyle } from '@/utils/studio/studioRegionThumbStyle'
import { useStudioTouchEditActions } from '@/hooks/studio/useStudioTouchEditActions'
import { StudioCreditSendButton } from '@/components/studio/composer/StudioCreditSendButton'
import { StudioComposerChip } from '@/components/studio/composer/StudioComposerChip'
import { StudioCanvasDropdownPopover } from '@/components/studio/canvas/StudioCanvasDropdownMenu'
import { useCanvasImageEdit } from '@/hooks/studio/useCanvasImageEdit'
import { useCanvasImageQuote } from '@/hooks/studio/useCanvasImageQuote'
import { useCanvasProjectRuntime } from '@/components/studio/free/CanvasProjectRuntimeContext'
import type { StudioCanvasNode, StudioTouchEditRegion } from '@/types/studio'
import { useEffect, useState } from 'react'
import { message } from 'antd'
import { studioCanvasQuoteCredits } from '@/utils/studio/studioCanvasQuoteDisplay'

export function StudioTouchEditContentDock({ nodeId }: { nodeId: string }) {
  const session = useStudioUiStore((state) => state.touchEditSession)
  const patchTouchEditSession = useStudioUiStore((state) => state.patchTouchEditSession)
  const closeTouchEditSession = useStudioUiStore((state) => state.closeTouchEditSession)
  const mediaUrl = useStudioUiStore((state) => state.nodes.find((item) => item.id === nodeId)?.data.mediaUrl || '')
  const node = useStudioUiStore((state) => state.nodes.find((item) => item.id === nodeId))
  const { generate, busy } = useStudioTouchEditActions(nodeId)

  if (!session || session.nodeId !== nodeId) return null

  const edits = session.edits
  const canSubmit = canSubmitTouchEdit(edits) && !busy

  return (
    <div className="studio-touch-edit-content" role="region" aria-label="Edit content">
      <div className="studio-touch-edit-content__head">
        <span>
          <UnorderedListOutlined style={{ marginRight: 6 }} />
          Edit content
        </span>
        <span>{edits.length > 0 ? `${edits.length} edits` : 'Pending'}</span>
      </div>
      {edits.length > 0 ? (
        <div className="studio-touch-edit-content__list">
          {edits.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`studio-touch-edit-content__row${session.activeRegionId === item.id ? ' is-active' : ''}`}
              onClick={() => patchTouchEditSession({ activeRegionId: item.id })}
            >
              <div
                className="studio-touch-edit-region-menu__thumb"
                style={studioRegionThumbStyle(mediaUrl, item.rect, 28)}
              />
              <span className="studio-touch-edit-content__tag">
                {item.detectLabel?.trim() || 'Selection'}
              </span>
              <span className="studio-touch-edit-content__text">{item.instruction}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="studio-touch-edit-content__actions">
        <button
          type="button"
          className="studio-touch-edit-content__cancel"
          onClick={() => closeTouchEditSession()}
        >
          Cancel
        </button>
        {node ? <TouchEditGenerate node={node} edits={edits} canSubmit={canSubmit} busy={busy} onDemoGenerate={generate} /> : null}
      </div>
    </div>
  )
}

function TouchEditGenerate({ node, edits, canSubmit, busy, onDemoGenerate }: {
  node: StudioCanvasNode
  edits: StudioTouchEditRegion[]
  canSubmit: boolean
  busy: boolean
  onDemoGenerate: () => Promise<boolean>
}) {
  const canvasEdit = useCanvasImageEdit(node)
  const ensureSourceResource = canvasEdit.ensureSourceResource
  const runtime = useCanvasProjectRuntime()
  const [modelCode, setModelCode] = useState('')
  const [modelOpen, setModelOpen] = useState(false)
  const [sourceResource, setSourceResource] = useState<{ url: string; id: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const selection = canvasEdit.select('canvas.image.touch_edit', 'image_edit', modelCode)
  const model = selection.model
  const sourceResourceId = sourceResource && sourceResource.url === node.data.mediaUrl ? sourceResource.id : ''
  const sourceVersion = runtime?.getNodeVersion(node.id) ?? undefined
  useEffect(() => {
    if (!canvasEdit.active || !node.data.mediaUrl) return
    let active = true
    void ensureSourceResource().then((resource) => {
      if (active) setSourceResource({ url: node.data.mediaUrl!, id: String(resource.resourceId) })
    }).catch(() => { if (active) setSourceResource(null) })
    return () => { active = false }
  }, [canvasEdit.active, ensureSourceResource, node.data.mediaUrl])
  const selections = edits.slice(0, 8).map((item) => ({
    x: item.rect.x, y: item.rect.y, width: item.rect.w, height: item.rect.h,
    instruction: item.instruction.trim()
  }))
  const quoteRequest = canvasEdit.active && canvasEdit.project && model && sourceResourceId && sourceVersion && canSubmit
    && edits.length <= 8 && !edits.some((item) => item.kind === 'move') ? {
    modelName: model.modelCode, funcCode: 'canvas.image.touch_edit', capabilityCode: 'image_edit',
    projectId: String(canvasEdit.project.projectId), workspaceId: String(canvasEdit.project.workspace.workspaceId),
    clientRequestId: 'touch-edit-quote', prompt: '', expectedImageCount: 1,
    imageEdit: { operation: 'TOUCH_EDIT' as const, sourceResourceId, sourceObjectId: node.id,
      sourceExpectedVersion: sourceVersion, selections }
  } : null
  const quote = useCanvasImageQuote(quoteRequest)
  const quotedCredits = studioCanvasQuoteCredits(quote.quote)
  const reason = canvasEdit.active
    ? canvasEdit.disabledReason || (edits.some((item) => item.kind === 'move')
      ? 'The canvas image API supports area edits only; moving elements isn\'t supported'
      : edits.length > 8 ? 'Up to 8 areas at once' : !model ? canvasEdit.error || 'No element editing model' : !sourceResourceId || !sourceVersion ? 'Saving source image' : !edits.length ? 'Add an edit first' : quote.error || (quote.quote?.matched === false ? 'No billing rule for these parameters' : !quote.quote ? 'Getting quote' : ''))
    : ''
  const submit = async () => {
    if (!canSubmit || submitting || reason) return
    const submittedSession = useStudioUiStore.getState().touchEditSession
    setSubmitting(true)
    try {
      const ok = canvasEdit.active && model
        ? await canvasEdit.submit({ modelCode: model.modelCode, funcCode: 'canvas.image.touch_edit', capabilityCode: 'image_edit',
          imageEdit: { operation: 'TOUCH_EDIT', sourceObjectId: node.id,
            sourceExpectedVersion: sourceVersion, selections },
          expectedImageCount: 1, label: 'Element edit', purpose: node.data.imagePurpose ?? 'generic', prompt: '' })
        : await onDemoGenerate()
      if (ok && canvasEdit.active) useStudioUiStore.getState().closeTouchEditSession(submittedSession)
    } catch (error: unknown) {
      message.error(error instanceof Error ? error.message : 'Element edit submission failed')
    } finally { setSubmitting(false) }
  }
  return <>
    {canvasEdit.active && <StudioCanvasDropdownPopover open={modelOpen} onOpenChange={setModelOpen} placement="top"
      ariaLabel={'Element editing model'} modelKind="image" activeKey={model?.modelCode || ''}
      items={selection.models.map((item) => ({ key: item.modelCode, label: item.modelName }))}
      onSelect={setModelCode}
      trigger={<StudioComposerChip label={model?.modelName || 'Choose model'} active={modelOpen} />} />}
    <StudioCreditSendButton
      credits={canvasEdit.active ? quotedCredits ?? 0 : 16}
      isFree={canvasEdit.active && quote.quote?.isFree === true}
      authoritative={canvasEdit.active && quotedCredits != null}
      pendingQuote={canvasEdit.active && quotedCredits == null}
      estimateLoading={canvasEdit.active && quote.loading}
      estimateError={quote.error || (canvasEdit.active && quote.quote?.matched === false ? 'No billing rule for these parameters' : '')}
      quoteStatus={canvasEdit.active ? quote.status : undefined}

      hasContent={canSubmit}
      mode="agent"
      loading={busy || submitting}
      disabled={!canSubmit || busy || submitting || Boolean(reason)}
      disabledReason={reason || ''}
      className="studio-touch-edit-content__generate"
      onSend={() => { void submit() }}
    />
  </>
}
