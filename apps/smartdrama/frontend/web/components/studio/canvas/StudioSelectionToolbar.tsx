'use client'

import { forwardRef, memo, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { message } from 'antd'
import {
  AppstoreOutlined,
  BorderOuterOutlined,
  CopyOutlined,
  GroupOutlined,
  RobotOutlined,
  SaveOutlined
} from '@ant-design/icons'
import { useStudioUiStore } from '@/stores/studioUi'
import type { SelectionScreenRect, StudioArrangement } from '@/utils/studio/studioSelectionLayout'
import { placeStudioSelectionToolbar } from '@/utils/studio/studioSelectionLayout'
import {
  STUDIO_FLOW_BATCH_INTENT_LABELS,
  inferStudioFlowBatchIntent
} from '@/utils/studio/studioFlowBatchSelection'
import {
  STUDIO_GRID_STORYBOARD_MERGE_TOOLTIP,
  canMergeNodesToGridStoryboard
} from '@/utils/studio/studioGroupStoryboardBridge'
import { StudioCanvasDropdownPopover } from './StudioCanvasDropdownMenu'
import { StudioCanvasToolbarButton } from './StudioCanvasToolbarButton'

export interface StudioSelectionToolbarHandle {
  reposition: (selectionRect: SelectionScreenRect, viewportRect: SelectionScreenRect) => void
}

export const StudioSelectionToolbar = memo(forwardRef<StudioSelectionToolbarHandle>(
  function StudioSelectionToolbar(_, ref) {
    const elementRef = useRef<HTMLDivElement>(null)
    const selectedNodeIds = useStudioUiStore((state) => state.selectedNodeIds)
    const studioMode = useStudioUiStore((state) => state.studioMode)
    const setRightCollapsed = useStudioUiStore((state) => state.setRightCollapsed)
    const nodes = useStudioUiStore((state) => state.nodes)
    const selectedNodes = useMemo(() => {
      const selectedIdSet = new Set(selectedNodeIds)
      return nodes.filter((node) => selectedIdSet.has(node.id))
    }, [nodes, selectedNodeIds])
    const arrangeNodes = useStudioUiStore((state) => state.arrangeNodes)
    const duplicateNodes = useStudioUiStore((state) => state.duplicateNodes)
    const groupNodes = useStudioUiStore((state) => state.groupNodes)
    const mergeNodesToGridStoryboard = useStudioUiStore((state) => state.mergeNodesToGridStoryboard)
    const saveNodesToAssets = useStudioUiStore((state) => state.saveNodesToAssets)
    const hasFlowBinding = selectedNodes.some((node) => Boolean(node.data.flowBinding))
    const mergeCheck = useMemo(() => canMergeNodesToGridStoryboard(selectedNodes), [selectedNodes])
    const batchIntent = useMemo(
      () => (studioMode === 'flow' ? inferStudioFlowBatchIntent(selectedNodes) : null),
      [selectedNodes, studioMode]
    )
    const [arrangeOpen, setArrangeOpen] = useState(false)
    const [groupOpen, setGroupOpen] = useState(false)

    const openAgentBatchPanel = () => {
      if (!batchIntent) {
        message.warning('Selection doesn\'t fit batch rules; select workflow entity nodes of one type')
        return
      }
      setRightCollapsed(false)
      message.info(`Ready in the Agent panel: ${STUDIO_FLOW_BATCH_INTENT_LABELS[batchIntent]}`)
    }

    useImperativeHandle(ref, () => ({
      reposition(selectionRect, viewportRect) {
        const element = elementRef.current
        if (!element) return
        const measured = element.getBoundingClientRect()
        const size = { width: Math.max(measured.width, 220), height: Math.max(measured.height, 40) }
        const position = placeStudioSelectionToolbar(selectionRect, viewportRect, size)
        element.style.left = `${position.left}px`
        element.style.top = `${position.top}px`
        element.dataset.placement = position.placement
      }
    }), [])

    const arrangementItems = useMemo(
      () => [
        { key: 'grid', label: 'Grid layout' },
        { key: 'horizontal', label: 'Horizontal layout' },
        { key: 'vertical', label: 'Vertical layout' }
      ],
      []
    )

    const groupItems = useMemo(
      () => [
        {
          key: 'group',
          label: 'Group',
          icon: <GroupOutlined aria-hidden />,
          disabled: selectedNodeIds.length < 2
        },
        {
          key: 'merge',
          label: 'Merge storyboard groups',
          icon: <BorderOuterOutlined aria-hidden />,
          disabled: !mergeCheck.ok,
          disabledHint: mergeCheck.ok ? undefined : STUDIO_GRID_STORYBOARD_MERGE_TOOLTIP
        }
      ],
      [mergeCheck.ok, selectedNodeIds.length]
    )

    const saveAssets = () => {
      const count = saveNodesToAssets(selectedNodeIds)
      if (count) message.success(`Saved ${count} items to assets`)
      else message.info('No media to save')
    }

    return (
      <div
        ref={elementRef}
        className="studio-selection-toolbar studio-canvas-glass-toolbar nodrag nowheel"
        role="toolbar"
        aria-label={`${selectedNodeIds.length} nodes selected`}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <StudioCanvasDropdownPopover
          placement="bottom"
          open={arrangeOpen}
          onOpenChange={setArrangeOpen}
          ariaLabel="Arrangement"
          items={arrangementItems}
          onSelect={(key) => arrangeNodes(selectedNodeIds, key as StudioArrangement)}
          trigger={
            <StudioCanvasToolbarButton
              showLabel
              caret
              expanded={arrangeOpen}
              label="Arrange"
              icon={<AppstoreOutlined aria-hidden />}
            />
          }
        />
        <StudioCanvasToolbarButton
          label={hasFlowBinding ? 'Operate workflow entities in the original editor' : 'Save to assets'}
          icon={<SaveOutlined aria-hidden />}
          disabled={hasFlowBinding}
          onClick={saveAssets}
        />
        <StudioCanvasToolbarButton
          label={hasFlowBinding ? 'Workflow entities can\'t be pseudo-copied on canvas' : 'Duplicate'}
          icon={<CopyOutlined aria-hidden />}
          disabled={hasFlowBinding}
          onClick={() => duplicateNodes(selectedNodeIds)}
        />
        <StudioCanvasDropdownPopover
          placement="bottom"
          open={groupOpen}
          onOpenChange={setGroupOpen}
          ariaLabel="Group options"
          items={groupItems}
          onSelect={(key) => {
            if (key === 'group') {
              groupNodes(selectedNodeIds)
              return
            }
            if (key === 'merge') {
              const id = mergeNodesToGridStoryboard(selectedNodeIds)
              if (!id) message.warning(STUDIO_GRID_STORYBOARD_MERGE_TOOLTIP)
            }
          }}
          trigger={
            <StudioCanvasToolbarButton
              showLabel
              caret
              expanded={groupOpen}
              label="Group"
              icon={<GroupOutlined aria-hidden />}
            />
          }
        />
        {studioMode === 'flow' && selectedNodeIds.length >= 2 ? (
          <StudioCanvasToolbarButton
            label={batchIntent ? `Send to Agent: ${STUDIO_FLOW_BATCH_INTENT_LABELS[batchIntent]}` : 'Mixed selection types'}
            icon={<RobotOutlined aria-hidden />}
            disabled={!batchIntent}
            onClick={openAgentBatchPanel}
          />
        ) : null}
      </div>
    )
  }
))
