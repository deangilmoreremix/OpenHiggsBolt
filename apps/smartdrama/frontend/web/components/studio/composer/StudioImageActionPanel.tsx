'use client'

import { StudioCanvasPopover } from '@/components/studio/canvas/StudioCanvasPopover'
import { StudioChromeIcon } from '@/components/studio/theme/StudioChromeIcon'
import { useEffect, useMemo, useState } from 'react'
import {
  AppstoreOutlined,
  BgColorsOutlined,
  EditOutlined,
  GlobalOutlined,
  PictureOutlined,
  ReloadOutlined,
  RotateRightOutlined,
  ThunderboltOutlined
} from '@ant-design/icons'
import { Button, Input, Modal, Select, Tooltip } from 'antd'
import { BillingQuoteHint } from '@/components/common/BillingQuoteHint'
import { useBillingQuote } from '@/hooks/useBillingQuote'
import type { StudioImageActions } from '@/hooks/studio/useStudioImageActions'
import { useStudioUiStore } from '@/stores/studioUi'
import type { StudioCanvasNode } from '@/types/studio'
import type { BillingQuoteRequest } from '@/types/business-api'
import { getStudioComposerPopupContainer } from '@/utils/studio/studioComposerPopupContainer'
import { StudioComposerChip } from './StudioComposerChip'

type DialogKind = 'edit' | 'multiView' | 'setting' | null
type StudioSettingSubject = 'scene' | 'character' | 'prop'
type StudioSettingLayout = 'single' | 'grid4'

export function StudioImageActionPanel({ node, actions }: { node: StudioCanvasNode; actions: StudioImageActions }) {
  const openImageLighting = useStudioUiStore((state) => state.openImageLighting)
  const [dialog, setDialog] = useState<DialogKind>(null)
  const [input, setInput] = useState('')
  const [gridSize, setGridSize] = useState<2 | 3>(3)
  const [submitting, setSubmitting] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  const [settingSubject, setSettingSubject] = useState<StudioSettingSubject>('character')
  const [settingLayout, setSettingLayout] = useState<StudioSettingLayout>('single')

  useEffect(() => {
    const handleHeaderRequest = (event: Event) => {
      const requestedNodeId = (event as CustomEvent<{ nodeId?: string }>).detail?.nodeId
      if (requestedNodeId === node.id) setPanelOpen(true)
    }
    window.addEventListener('studio:open-image-tools', handleHeaderRequest)
    return () => window.removeEventListener('studio:open-image-tools', handleHeaderRequest)
  }, [node.id])

  const openDialog = (kind: Exclude<DialogKind, null>, initial: string) => {
    setInput(initial)
    setDialog(kind)
  }

  const submitDialog = async () => {
    setSubmitting(true)
    try {
      const ok = dialog === 'multiView'
        ? await actions.multiView(input)
        : dialog === 'setting'
          ? await actions.edit(buildStudioSettingPrompt(input, settingSubject, settingLayout), 'Reference sheet', node.data.imagePurpose)
          : await actions.edit(input, 'Image editing', node.data.imagePurpose)
      if (ok) setDialog(null)
    } finally {
      setSubmitting(false)
    }
  }
  const reason = dialog === 'multiView' ? actions.reasonFor('multiView') : actions.reasonFor('edit')
  const taskPrompt = useMemo(() => dialog === 'setting'
    ? buildStudioSettingPrompt(input, settingSubject, settingLayout)
    : input.trim(), [dialog, input, settingLayout, settingSubject])
  const quoteRequest = useMemo<BillingQuoteRequest | null>(() => {
    const prompt = taskPrompt
    if (!dialog || !prompt || reason || !node.data.mediaUrl) return null
    if (dialog === 'multiView') {
      const model = actions.pools.multiView[0]
      if (!model || !actions.binding.storyboardId) return null
      return {
        quoteType: 'STORYBOARD_MULTI_VIEW_IMAGE',
        payload: {
          storyboardId: actions.binding.storyboardId,
          imageUrl: node.data.mediaUrl,
          angles: [prompt],
          modelCode: model.modelCode,
          aspectRatio: node.data.generationOptions?.aspectRatio || model.defaultAspectRatio || '1:1'
        }
      }
    }
    const model = actions.pools.edit[0]
    if (!model || !actions.binding.storyboardId) return null
    return {
      quoteType: 'STORYBOARD_EDIT_IMAGE',
      payload: {
        storyboardId: actions.binding.storyboardId,
        referenceImage: node.data.mediaUrl,
        prompt,
        modelCode: model.modelCode,
        aspectRatio: node.data.generationOptions?.aspectRatio || model.defaultAspectRatio || '1:1',
        size: model.defaultSizeCode || node.data.generationOptions?.quality || '2K',
        imageCount: 1
      }
    }
  }, [actions.binding.storyboardId, actions.pools.edit, actions.pools.multiView, dialog, node.data.generationOptions?.aspectRatio, node.data.generationOptions?.quality, node.data.mediaUrl, reason, taskPrompt])
  const quote = useBillingQuote(quoteRequest)

  const panelContent = (
    <div className="studio-image-actions">
      <header><strong>Image tools</strong><span>Real tasks are submitted by function model pool</span></header>
      <ActionButton icon={<StudioChromeIcon name="imageEdit" fallback={<EditOutlined />} />} label="Edit" description="Enter changes and create a new node" reason={actions.reasonFor('edit')} onClick={() => openDialog('edit', node.data.prompt)} />
      <ActionButton icon={<StudioChromeIcon name="sun" fallback={<BgColorsOutlined />} />} label="Lighting" description="Local preview of brightness, color temperature, direction and rim light" reason={node.data.mediaUrl ? null : 'Upload or generate a source image first'} onClick={() => openImageLighting(node.id)} />
      <GridActionRow
        gridSize={gridSize}
        busy={actions.localGridBusy}
        reason={actions.reasonFor('grid')}
        onGridSizeChange={setGridSize}
        onRun={() => { void actions.splitGrid(gridSize) }}
      />
      <ActionButton icon={<StudioChromeIcon name="angle" fallback={<RotateRightOutlined />} />} label="Multi-angle" description="New viewpoints with the real multi-angle model" reason={actions.reasonFor('multiView')} onClick={() => openDialog('multiView', 'Keep the subject, switch to a three-quarter front-right camera')} />
      <ActionButton icon={<StudioChromeIcon name="imageUpscale" fallback={<ThunderboltOutlined />} />} label="Upscale image" description="Submit upscale from a real generation record" reason={actions.reasonFor('upscale')} onClick={() => { void actions.upscale() }} />
      <ActionButton icon={<StudioChromeIcon name="imageGlobalLight" fallback={<GlobalOutlined />} />} label="Global lighting" description="Adjust global fill light and build an edit prompt" reason={node.data.mediaUrl ? null : 'Upload or generate a source image first'} onClick={() => openImageLighting(node.id)} />
      <ActionButton icon={<StudioChromeIcon name="imageSetting" fallback={<PictureOutlined />} />} label="Reference sheet" description="Keep the subject consistent and generate a standardized sheet" reason={actions.reasonFor('edit')} onClick={() => openDialog('setting', 'Keep identity and appearance consistent, generate a standardized sheet with clean background, accurate proportions and sharp detail')} />
      <ActionButton icon={<StudioChromeIcon name="imageRegenerate" fallback={<ReloadOutlined />} />} label="Regenerate" description="Reuses the real shot image task and unified SSE" reason={actions.reasonFor('storyboard')} onClick={() => { void actions.regenerate() }} />
    </div>
  )

  return (
    <>
      <StudioCanvasPopover
        open={panelOpen}
        onOpenChange={setPanelOpen}
        trigger="click"
        nodePlacement
        arrow={false}
        getPopupContainer={getStudioComposerPopupContainer}
        classNames={{ root: 'studio-composer-popover studio-composer-popover--canvas' }}
        content={panelContent}
      >
        <StudioComposerChip icon={<StudioChromeIcon name="sparkle" fallback={<EditOutlined />} />} label="Image tools" />
      </StudioCanvasPopover>
      <Modal
        open={Boolean(dialog)}
        title={dialog === 'multiView' ? 'Multi-angle generation' : dialog === 'setting' ? 'Reference sheet' : 'Image editing'}
        footer={null}
        className="create-flow-modal studio-image-action-modal"
        onCancel={() => setDialog(null)}
      >
        <div className="studio-image-action-dialog">
          {dialog === 'setting' ? (
            <div className="studio-image-setting-options">
              <label><span>Sheet type</span><Select<StudioSettingSubject> value={settingSubject} onChange={setSettingSubject} options={[
                { value: 'scene', label: 'Scene sheet' },
                { value: 'character', label: 'Character sheet' },
                { value: 'prop', label: 'Prop sheet' }
              ]} /></label>
              <label><span>Layout</span><Select<StudioSettingLayout> value={settingLayout} onChange={setSettingLayout} options={[
                { value: 'single', label: 'Single image' },
                { value: 'grid4', label: '2x2 sheet' }
              ]} /></label>
            </div>
          ) : null}
          <Input.TextArea value={input} rows={6} maxLength={1800} showCount onChange={(event) => setInput(event.target.value)} />
          <p>{reason || `A real task will be submitted with ${dialog === 'multiView' ? actions.pools.multiView[0]?.modelName : actions.pools.edit[0]?.modelName}.`}</p>
          {dialog === 'setting' && settingLayout === 'grid4' ? <p>This edit task creates one 2x2 image only. To split it into nodes, run "Grid split" in image tools.</p> : null}
          <BillingQuoteHint quote={quote.quote} loading={quote.loading} error={quote.error} active={Boolean(quoteRequest)} idleText="Server quote shows once parameters are complete" />
          <div><Button onClick={() => setDialog(null)}>Cancel</Button><Button type="primary" disabled={Boolean(reason) || !input.trim()} loading={submitting} onClick={() => { void submitDialog() }}>{dialog === 'setting' && settingLayout === 'grid4' ? 'Create 2x2 sheet node' : 'Create new node'}</Button></div>
        </div>
      </Modal>
    </>
  )
}

export function buildStudioSettingPrompt(input: string, subject: StudioSettingSubject, layout: StudioSettingLayout): string {
  const subjectInstruction: Record<StudioSettingSubject, string> = {
    scene: 'Scene sheet: keep layout, era, materials, light and style consistent; add no unrelated characters',
    character: 'Character sheet: keep identity, face, hairstyle, outfit, build and colors strictly consistent',
    prop: 'Prop sheet: keep structure, material, proportions, functional details and wear strictly consistent'
  }
  const layoutInstruction = layout === 'grid4'
    ? '2x2 sheet layout: four clear panels in one image showing front, side, back and detail views; one image only, no splitting or faked results'
    : 'Single image layout: full subject, clear composition, proper margins, suitable as a standard reference'
  return `${subjectInstruction[subject]}. ${layoutInstruction}. Edit request: ${input.trim()}`
}

function ActionButton({ icon, label, description, reason, onClick }: { icon: React.ReactNode; label: string; description: string; reason: string | null; onClick: () => void }) {
  return (
    <Tooltip title={reason || ''} placement="right">
      <span className="studio-image-actions__button-wrap">
        <button type="button" className="studio-image-actions__row studio-image-actions__row--button" disabled={Boolean(reason)} onClick={onClick}>
          <i>{icon}</i><span className="studio-image-actions__copy"><strong>{label}</strong><small>{reason || description}</small></span>
        </button>
      </span>
    </Tooltip>
  )
}

function GridActionRow({
  gridSize,
  busy,
  reason,
  onGridSizeChange,
  onRun
}: {
  gridSize: 2 | 3
  busy: boolean
  reason: string | null
  onGridSizeChange: (value: 2 | 3) => void
  onRun: () => void
}) {
  return (
    <div className="studio-image-actions__row studio-image-actions__grid-row">
      <i><StudioChromeIcon name="gridSplit" fallback={<AppstoreOutlined />} /></i>
      <span className="studio-image-actions__copy">
        <strong>Grid split</strong>
        <small>{reason || 'The browser splits into 4 or 9 deterministically; no SSE'}</small>
      </span>
      <Select
        value={gridSize}
        disabled={busy}
        onChange={onGridSizeChange}
        options={[{ value: 2, label: '2x2' }, { value: 3, label: '3x3' }]}
      />
      <Tooltip title={reason || ''} placement="right">
        <span className="studio-image-actions__disabled-trigger">
          <Button type="primary" size="small" disabled={Boolean(reason)} loading={busy} onClick={onRun}>Split</Button>
        </span>
      </Tooltip>
    </div>
  )
}
