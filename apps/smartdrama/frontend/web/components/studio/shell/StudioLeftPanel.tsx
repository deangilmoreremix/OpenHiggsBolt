'use client'

import { withAppBasePath } from '@/utils/appBasePath'
import { useMemo, useState } from 'react'
import { Button, Collapse, Input, Modal, Tooltip, message } from 'antd'
import {
  ApartmentOutlined,
  AppstoreOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  DoubleLeftOutlined,
  ExportOutlined,
  SaveOutlined,
  SearchOutlined,
  ShareAltOutlined,
  ThunderboltOutlined
} from '@ant-design/icons'
import { STUDIO_NODE_META, STUDIO_SKILLS } from '@/config/studioMeta'
import { useStudioCommands } from '@/hooks/studio/useStudioCommands'
import { useStudioUiStore } from '@/stores/studioUi'
import type { StudioSkill } from '@/types/studio'
import { StudioNodeIcon } from '../canvas/StudioNodeIcon'
import { StudioCanvasTooltip } from '../canvas/StudioCanvasTooltip'
import { StudioStatusBadge } from '../canvas/StudioStatusBadge'
import { STUDIO_PANE_ADD_MENU } from '@/utils/studio/studioPaneMenu'
import { selectStudioFlowStepNode } from '@/utils/studio/studioFlowNodeSelection'
import { useStudioFlowRuntime } from '../flow/StudioFlowRuntimeProvider'
import type { StudioFlowStep } from '@/types/studio'
import { StudioTaskList } from './StudioTaskList'
import { filterStudioFlowCanvasVisibleNodes } from '@/utils/studio/studioFlowCanvasProjection'
import { StudioFlowDeliveryPanel } from '../flow/agent/StudioFlowDeliveryPanel'
import { useStudioPanelPresence, useStudioExitingPanelRef } from '@/hooks/studio/useStudioPanelPresence'

export function StudioLeftPanel({ readOnly = false }: { readOnly?: boolean }) {
  const collapsed = useStudioUiStore((state) => state.leftCollapsed)
  const setCollapsed = useStudioUiStore((state) => state.setLeftCollapsed)
  const studioMode = useStudioUiStore((state) => state.studioMode)
  const { rendered, exiting } = useStudioPanelPresence(!collapsed)

  return rendered ? (
    studioMode === 'flow'
      ? <StudioFlowLeftPanel exiting={exiting} onCollapse={() => setCollapsed(true)} />
      : <StudioFreeLeftPanel readOnly={readOnly} exiting={exiting} onCollapse={() => setCollapsed(true)} />
  ) : null
}

const FLOW_STEPS: Array<{ step: StudioFlowStep; label: string; description: string }> = [
  { step: 'global-setting', label: 'Project settings', description: 'Style, model, ratio and strategy' },
  { step: 'story-script', label: 'Script', description: 'Rich text, import, history and Agent' },
  { step: 'scene-character', label: 'Assets', description: 'Scenes, characters, props and forms' },
  { step: 'storyboard-script', label: 'Storyboard', description: 'Breakdown, script and shot images' },
  { step: 'storyboard-video', label: 'Video generation', description: 'Creation mode and video tasks' },
  { step: 'dubbing', label: 'Audio-video sync', description: 'Lines, voices, voice-over and lip sync' },
  { step: 'preview', label: 'Preview', description: 'Timeline, export and publish' }
]

function StudioFreeLeftPanel({ onCollapse, exiting, readOnly }: { onCollapse: () => void; exiting: boolean; readOnly: boolean }) {
  const panelRef = useStudioExitingPanelRef(exiting)
  return (
    <aside
      ref={panelRef}
      className={`studio-left-panel${exiting ? ' is-exiting' : ''}`}
      data-studio-guide="planning"
      aria-hidden={exiting}
      inert={exiting || readOnly}
      aria-label="Canvas tools"
    >
      <div className="studio-left-panel__content">
        <div className="studio-panel-scroll studio-start-panel">
          <AddNodePanel onCollapse={onCollapse} exiting={exiting} />
          <Collapse
            ghost
            size="small"
            className="studio-left-collapse"
            items={[
              { key: 'tasks', label: <span><ClockCircleOutlined /> Task</span>, children: <StudioTaskList limit={14} /> },
              { key: 'skills', label: <span><ThunderboltOutlined /> Skill</span>, children: <SkillPanel /> },
              { key: 'nodes', label: <span><ApartmentOutlined /> Node</span>, children: <NodeListPanel /> }
            ]}
          />
        </div>
      </div>
    </aside>
  )
}

function StudioFlowLeftPanel({ onCollapse, exiting }: { onCollapse: () => void; exiting: boolean }) {
  const runtime = useStudioFlowRuntime()
  const nodes = useStudioUiStore((state) => state.nodes)
  const selectNodes = useStudioUiStore((state) => state.selectNodes)
  const selectedNodeIds = useStudioUiStore((state) => state.selectedNodeIds)
  const activeNodeId = useStudioUiStore((state) => state.activeNodeId)
  const visibleItems = useMemo(
    () => filterStudioFlowCanvasVisibleNodes(nodes).filter((node) => node.data.flowBinding?.role === 'item'),
    [nodes]
  )
  const activeStep = useMemo(() => {
    const id = activeNodeId ?? selectedNodeIds[0]
    return nodes.find((node) => node.id === id)?.data.flowBinding?.step
  }, [activeNodeId, nodes, selectedNodeIds])
  const panelRef = useStudioExitingPanelRef(exiting)

  const openFlowStep = (step: StudioFlowStep) => {
    if (step === 'global-setting') {
      runtime?.openEditor('global-setting')
      return
    }
    if (!selectStudioFlowStepNode(step)) {
      message.info('No content nodes for this step; generate in the Agent on the right')
    }
  }
  return (
    <aside
      ref={panelRef}
      className={`studio-left-panel${exiting ? ' is-exiting' : ''}`}
      data-studio-guide="planning"
      aria-hidden={exiting}
      inert={exiting}
    >
      <div className="studio-panel-heading">
        <div><strong>Workflow navigation</strong><span>Steps · entities · tasks · delivery</span></div>
        <Tooltip title="Collapse panel">
          <Button size="small" type="text" icon={<DoubleLeftOutlined />} aria-label="Collapse panel" aria-expanded={!exiting} onClick={onCollapse} />
        </Tooltip>
      </div>
      <div className="studio-left-panel__content">
        <div className="studio-panel-scroll studio-flow-step-panel">
          <p className="studio-panel-help studio-panel-help--lead">The Agent on the right creates; use the left to jump to steps and nodes.</p>
          <Collapse
            ghost
            size="small"
            className="studio-left-collapse"
            defaultActiveKey={['steps', 'entities', 'tasks', 'delivery']}
            items={[
              {
                key: 'steps',
                label: <span><ApartmentOutlined /> Creation steps</span>,
                children: (
                  <div className="studio-flow-step-list">
                    {FLOW_STEPS.map((item, index) => (
                      <button
                        key={item.step}
                        type="button"
                        className={activeStep === item.step ? 'is-active' : ''}
                        onClick={() => openFlowStep(item.step)}
                      >
                        <i>{String(index + 1).padStart(2, '0')}</i>
                        <span><strong>{item.label}</strong><small>{item.description}</small></span>
                      </button>
                    ))}
                  </div>
                )
              },
              {
                key: 'entities',
                label: <span><AppstoreOutlined /> Canvas entities · {visibleItems.length}</span>,
                children: !visibleItems.length ? (
                  <p className="studio-panel-help">No visible nodes. After generating and bringing in a script, assets and storyboards appear here.</p>
                ) : (
                  <div className="studio-node-list">
                    {visibleItems.slice(0, 120).map((node) => (
                      <button key={node.id} type="button" onClick={() => selectNodes([node.id])}>
                        <span className="studio-node-list__icon"><StudioNodeIcon kind={node.data.kind} /></span>
                        <span>
                          <strong>{node.data.title}</strong>
                          <small>{FLOW_STEPS.find((item) => item.step === node.data.flowBinding?.step)?.label ?? node.data.flowBinding?.step}</small>
                        </span>
                        <StudioStatusBadge status={node.data.status} />
                      </button>
                    ))}
                  </div>
                )
              },
              {
                key: 'tasks',
                label: <span><ThunderboltOutlined /> Generation tasks</span>,
                children: (
                  <>
                    <p className="studio-panel-help">Background task progress for extraction, images and storyboards; same source as "Running" in the top bar.</p>
                    <StudioTaskList limit={14} />
                  </>
                )
              },
              {
                key: 'delivery',
                label: <span><ExportOutlined /> Delivery</span>,
                children: <StudioFlowDeliveryPanel />
              }
            ]}
          />
        </div>
      </div>
    </aside>
  )
}

function AddNodePanel({ onCollapse, exiting }: { onCollapse: () => void; exiting: boolean }) {
  const addUserNode = useStudioUiStore((state) => state.addUserNode)

  return (
    <section className="studio-panel-section studio-start-grid">
      <header className="studio-start-grid__heading">
        <h3>Add node</h3>
        <StudioCanvasTooltip title="Collapse canvas tools">
          <Button size="small" type="text" icon={<DoubleLeftOutlined />} aria-label="Collapse canvas tools" aria-expanded={!exiting} onClick={onCollapse} />
        </StudioCanvasTooltip>
      </header>
      <div>
        {STUDIO_PANE_ADD_MENU.map(({ kind, label }) => (
          <button key={kind} type="button" onClick={() => addUserNode(kind)}>
            <StudioNodeIcon kind={kind} /><span>{label}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

function SkillPanel() {
  const [query, setQuery] = useState('')
  const [saveOpen, setSaveOpen] = useState(false)
  const [name, setName] = useState('My shot production Skills')
  const personalSkills = useStudioUiStore((state) => state.personalSkills)
  const savePersonalSkill = useStudioUiStore((state) => state.savePersonalSkill)
  const deletePersonalSkill = useStudioUiStore((state) => state.deletePersonalSkill)
  const { runSkill } = useStudioCommands()
  const items = [...STUDIO_SKILLS, ...personalSkills].filter((item) =>
    `${item.name}${item.description}`.toLowerCase().includes(query.trim().toLowerCase())
  )

  return (
    <div className="studio-embedded-panel">
      <Input allowClear prefix={<SearchOutlined />} placeholder="Search Skills" value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="studio-library-actions">
        <Button icon={<SaveOutlined />} onClick={() => setSaveOpen(true)}>Save personal Skill</Button>
        <Button icon={<AppstoreOutlined />} onClick={() => message.info('The Skill plaza uses mock data; copying creates an independent copy')}>Browse plaza</Button>
      </div>
      <div className="studio-library-list">
        {items.map((skill) => (
          <SkillCard key={skill.id} skill={skill} onRun={() => runSkill(skill)} onDelete={skill.source === 'personal' ? () => deletePersonalSkill(skill.id) : undefined} />
        ))}
      </div>
      <Modal
        open={saveOpen}
        title="Save as personal Skill"
        okText="Save"
        cancelText="Cancel"
        className="create-flow-modal"
        onCancel={() => setSaveOpen(false)}
        onOk={() => { savePersonalSkill(name, 'Personal recipe saved from the current successful pipeline'); setSaveOpen(false); message.success('Saved to My Skills') }}
      >
        <Input value={name} onChange={(event) => setName(event.target.value)} />
      </Modal>
    </div>
  )
}

function SkillCard({ skill, onRun, onDelete }: { skill: StudioSkill; onRun: () => void; onDelete?: () => void }) {
  const share = async () => {
    const link = `${window.location.origin}${withAppBasePath('/create/studio')}?skill=${encodeURIComponent(skill.id)}`
    await navigator.clipboard?.writeText(link)
    message.success('Share link copied; recipients get an independent copy')
  }
  return (
    <article className="studio-library-card">
      <header><strong>{skill.name}</strong><span>{skill.source === 'preset' ? 'Preset' : 'Mine'}</span></header>
      <p>{skill.description}</p>
      <div>
        <Button size="small" type="primary" onClick={onRun}>Local pipeline</Button>
        <Button size="small" icon={<ShareAltOutlined />} onClick={() => void share()}>Share</Button>
        {onDelete ? <Button size="small" danger icon={<DeleteOutlined />} onClick={onDelete} /> : null}
      </div>
    </article>
  )
}

function NodeListPanel() {
  const [query, setQuery] = useState('')
  const nodes = useStudioUiStore((state) => state.nodes)
  const selectNodes = useStudioUiStore((state) => state.selectNodes)
  const activeNodeId = useStudioUiStore((state) => state.activeNodeId)
  const filtered = useMemo(() => nodes.filter((node) =>
    `${node.data.title}${STUDIO_NODE_META[node.data.kind].label}`.toLowerCase().includes(query.trim().toLowerCase())
  ), [nodes, query])
  const visible = filtered.slice(0, 250)

  return (
    <div className="studio-embedded-panel">
      <Input allowClear prefix={<SearchOutlined />} placeholder={`Search ${nodes.length} nodes`} value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="studio-node-list">
        {visible.map((node) => (
          <button key={node.id} type="button" className={node.id === activeNodeId ? 'is-active' : ''} onClick={() => selectNodes([node.id])}>
            <span className="studio-node-list__icon">
              <StudioNodeIcon kind={node.data.kind} />
            </span>
            <span><strong>{node.data.title}</strong><small>{STUDIO_NODE_META[node.data.kind].label}</small></span>
            <StudioStatusBadge status={node.data.status} />
          </button>
        ))}
        {!filtered.length ? <div className="studio-panel-empty">No matching nodes</div> : null}
        {filtered.length > visible.length ? <div className="studio-panel-empty">Showing first  {visible.length} ; search to find the rest</div> : null}
      </div>
    </div>
  )
}
