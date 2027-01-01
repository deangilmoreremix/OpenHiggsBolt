'use client'

import { DirectorActionsIcon } from './DirectorActionsIcon'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import { DirectorPanelDescription } from './DirectorPanelDescription'
import { useId, useMemo, useRef, useState } from 'react'
import { Button, Input, InputNumber, Modal, message } from 'antd'
import { STUDIO_CANVAS_DROPDOWN_POPOVER_CLASS } from '../canvas/StudioCanvasDropdownMenu'
import { StudioCanvasPopover } from '../canvas/StudioCanvasPopover'
import {
  ApartmentOutlined,
  AppstoreAddOutlined,
  BorderOutlined,
  BulbOutlined,
  CameraOutlined,
  CaretRightOutlined,
  CloseOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  FolderOpenOutlined,
  LoadingOutlined,
  LockOutlined,
  PictureOutlined,
  QuestionCircleOutlined,
  SearchOutlined,
  TeamOutlined,
  UnlockOutlined,
  UserAddOutlined,
  UserOutlined,
  VideoCameraAddOutlined
} from '@ant-design/icons'
import type { DirectorObject, DirectorSceneData } from '@/types/studio'
import {
  DIRECTOR_ASPECT_RATIOS,
  DIRECTOR_CAMERA_PRESETS,
  createDirectorActor,
  createDirectorActorGroup,
  directorCameraPresetName
} from '@/utils/studio/directorScene'
import { uploadImageToOssWithToast } from '@/utils/ossUpload'
import { DirectorAssetLibraryPanel } from './DirectorAssetLibraryPanel'
import { activateDirectorCamera } from './directorCameraState'
import {
  groupDirectorSceneActors,
  isDirectorCrowdGroupFullySelected,
  listDirectorCrowdMemberIds,
  prioritizeUnlockedDirectorSelection
} from './directorCrowdGroup'

export type DirectorSidebarTool = 'scene' | 'actor' | 'asset' | 'camera' | 'panorama' | 'ratio' | 'recognize' | 'actions'

interface DirectorSidebarProps {
  nodeId: string
  scene: DirectorSceneData
  activeTool: DirectorSidebarTool | null
  selectedObjectIds: string[]
  onToolChange: (tool: DirectorSidebarTool | null) => void
  onSelectObject: (id: string | null) => void
  onSelectObjects: (ids: string[]) => void
  onDeleteObjects: (ids: string[]) => void
  onChange: (scene: DirectorSceneData) => void
  onUploadPanorama: (file: File) => Promise<void>
  panoramaUploading: boolean
  onOpenActions: () => void
  onOpenSceneSettings: () => void
  onCreateCameraRequest: (preset: string) => void
  scenePrimitives?: React.ReactNode
  modelingObjects?: { count: number; render: (search: string) => React.ReactNode }
  modelingCameras?: { count: number; render: (search: string) => React.ReactNode }
  assetTools?: React.ReactNode
}

const TOOL_ITEMS: Array<{ key: DirectorSidebarTool; label: string; icon: React.ReactNode }> = [
  { key: 'scene', label: 'Scenes', icon: <ApartmentOutlined /> },
  { key: 'actor', label: 'Add character', icon: <UserAddOutlined /> },
  { key: 'actions', label: 'Action library', icon: <DirectorActionsIcon /> },
  { key: 'asset', label: 'Model assets', icon: <AppstoreAddOutlined /> },
  { key: 'camera', label: 'Add camera', icon: <VideoCameraAddOutlined /> },
  { key: 'panorama', label: 'Panorama', icon: <PictureOutlined /> },
  { key: 'ratio', label: 'Choose aspect ratio', icon: <BorderOutlined /> }
]

export function DirectorSidebar({
  scene,
  activeTool,
  selectedObjectIds,
  onToolChange,
  onSelectObject,
  onSelectObjects,
  onDeleteObjects,
  onChange,
  onUploadPanorama,
  panoramaUploading,
  onCreateCameraRequest,
  onOpenActions,
  onOpenSceneSettings,
  scenePrimitives,
  modelingObjects,
  modelingCameras,
  assetTools,
}: DirectorSidebarProps) {
  const panelId = useId()
  const rail = useRef<HTMLElement>(null)
  const collapsed = activeTool === null
  const closePanel = () => {
    rail.current?.querySelector<HTMLButtonElement>(`[data-previz-step="${activeTool}"]`)?.focus()
    onToolChange(null)
  }
  return (
    <aside className={`director-sidebar${collapsed ? ' is-collapsed' : ''}`} aria-label="Director desk toolbar">
      <nav ref={rail} className="director-sidebar__rail" aria-label="Director desk features">
        {TOOL_ITEMS.map((item) => (
          <StudioCanvasTooltip key={item.key} title={item.label} placement="right">
            <button
              type="button"
              className={activeTool === item.key ? 'is-active' : ''}
              data-previz-step={item.key}
              aria-label={item.label}
              aria-pressed={activeTool === item.key}
              aria-expanded={activeTool === item.key}
              aria-controls={item.key !== 'actions' ? panelId : undefined}
              onClick={() => {
                if (item.key === 'actions') { onToolChange(null); onOpenActions(); return }
                onToolChange(activeTool === item.key ? null : item.key)
              }}
            >
              {item.icon}
            </button>
          </StudioCanvasTooltip>
        ))}
        <StudioCanvasPopover trigger="click" placement="rightBottom" arrow={false} autoAdjustOverflow
          classNames={{ root: STUDIO_CANVAS_DROPDOWN_POPOVER_CLASS }} content={<DirectorShortcutHelp />}>
          <button type="button" className="director-sidebar__help" aria-label="View director desk shortcuts"><QuestionCircleOutlined /></button>
        </StudioCanvasPopover>
      </nav>
      <section id={panelId} className="director-sidebar__panel" aria-label={TOOL_ITEMS.find(item => item.key === activeTool)?.label ?? 'Tool content'} aria-hidden={collapsed} inert={collapsed || undefined}
        onKeyDown={event => { if (event.key === 'Escape' && !event.defaultPrevented) { event.stopPropagation(); closePanel() } }}>
        <header className="director-sidebar__panel-head">
          <strong>{TOOL_ITEMS.find((item) => item.key === activeTool)?.label ?? 'Tools'}</strong>
          <StudioCanvasTooltip title="Collapse tool panel"><button type="button" className="director-sidebar__dismiss" aria-label="Collapse tool panel" onClick={closePanel}><CloseOutlined /></button></StudioCanvasTooltip>
        </header>
        <div key={activeTool ?? 'closed'} className="director-sidebar__panel-body">
        {activeTool === 'scene' ? (
          <ScenePanel scene={scene} selectedObjectIds={selectedObjectIds} onSelectObject={onSelectObject} onSelectObjects={onSelectObjects} onChange={onChange} onDeleteObjects={onDeleteObjects}
            modelingObjects={modelingObjects} modelingCameras={modelingCameras} onOpenSceneSettings={onOpenSceneSettings} />
        ) : null}
        {activeTool === 'actor' ? (
          <ActorPanel scene={scene} onChange={onChange} onSelectObject={onSelectObject} onSelectObjects={onSelectObjects} />
        ) : null}
        {activeTool === 'asset' ? (
          <DirectorAssetLibraryPanel scene={scene} onChange={onChange} onSelectObject={onSelectObject} primitives={scenePrimitives}>{assetTools}</DirectorAssetLibraryPanel>
        ) : null}
        {activeTool === 'camera' ? <CameraPanel onCreateCameraRequest={onCreateCameraRequest} /> : null}
        {activeTool === 'panorama' ? <PanoramaPanel scene={scene} onChange={onChange} onUpload={onUploadPanorama} uploading={panoramaUploading} /> : null}
        {activeTool === 'ratio' ? <AspectPanel scene={scene} onChange={onChange} /> : null}
        </div>
      </section>
    </aside>
  )
}

function ScenePanel({
  scene,
  selectedObjectIds,
  onSelectObject,
  onSelectObjects,
  onDeleteObjects,
  onChange,
  modelingObjects,
  modelingCameras,
  onOpenSceneSettings,
}: {
  scene: DirectorSceneData
  selectedObjectIds: string[]
  onSelectObject: (id: string | null) => void
  onSelectObjects: (ids: string[]) => void
  onDeleteObjects: (ids: string[]) => void
  onChange: (scene: DirectorSceneData) => void
  modelingObjects?: DirectorSidebarProps['modelingObjects']
  modelingCameras?: DirectorSidebarProps['modelingCameras']
  onOpenSceneSettings: () => void
}) {
  const [modal, modalHolder] = Modal.useModal()
  const [keyword, setKeyword] = useState('')
  const objects = useMemo(() => {
    const value = keyword.trim().toLowerCase()
    return value
      ? scene.objects.filter((item) => item.name.toLowerCase().includes(value) || Boolean(item.crowdGroupId) && 'Crowd list'.includes(value))
      : scene.objects
  }, [keyword, scene.objects])
  const actors = objects.filter((item) => item.kind === 'actor')
  const actorTree = useMemo(() => groupDirectorSceneActors(actors), [actors])
  const props = objects.filter((item) => item.kind === 'prop')
  const cameras = scene.cameraBookmarks ?? []
  const selectSceneObject = (id: string) => {
    onSelectObject(id)
    onChange(touchScene({ ...scene, viewMode: 'director' }))
  }
  const selectSceneObjects = (ids: string[]) => {
    onSelectObjects(ids)
    onChange(touchScene({ ...scene, viewMode: 'director' }))
  }
  const patchObjects = (ids: string[], patch: (item: DirectorObject) => DirectorObject) => {
    const idSet = new Set(ids)
    onChange(touchScene({
      ...scene,
      objects: scene.objects.map((item) => idSet.has(item.id) ? patch(item) : item)
    }))
  }

  return (
    <div className="director-tool-panel director-tool-panel--scene">
      {modalHolder}
      <DirectorPanelDescription>{`${scene.objects.length + (modelingObjects?.count ?? 0)} scene objects · ${cameras.length + Number(scene.mainCameraPresent !== false)} director cameras`}</DirectorPanelDescription>
      <div className="director-scene-actions"><Button size="small" onClick={onOpenSceneSettings}>Scene settings</Button></div>
      <Input
        value={keyword}
        onChange={(event) => setKeyword(event.target.value)}
        prefix={<SearchOutlined />}
        placeholder="Search scene objects"
        allowClear
      />
      <div className="director-scene-tree">

        <SceneGroup icon={<AppstoreAddOutlined />} title="Scene blockout" count={objects.filter(o => o.kind === 'scenery').length} defaultOpen>
          <Button size="small" disabled={!objects.some(o => o.kind === 'scenery' && o.locked)} onClick={() => modal.confirm({ title: 'Unlock scene blockout?', content: 'Unlocking lets you move scene parts in the chosen range.', onOk: () => patchObjects(objects.filter(o => o.kind === 'scenery').map(o => o.id), o => ({ ...o, locked: false })) })}>Unlock all blockout</Button>
          {objects.filter(o => o.kind === 'scenery').map(object => <SceneObjectRow key={object.id} object={object} active={selectedObjectIds.includes(object.id)} onClick={() => selectSceneObject(object.id)} onDelete={() => onDeleteObjects([object.id])} onToggleVisible={() => patchObjects([object.id], o => ({ ...o, visible: o.visible === false }))} onToggleLocked={() => patchObjects([object.id], o => ({ ...o, locked: !o.locked }))} />)}
        </SceneGroup>
        <SceneGroup icon={<UserOutlined />} title="Characters" count={actors.length} defaultOpen={actors.length <= 8 || actorTree.crowds.length > 0}>
          {actorTree.leads.map((object) => (
            <SceneObjectRow
              key={object.id}
              object={object}
              active={selectedObjectIds.includes(object.id)}
              onClick={() => selectSceneObject(object.id)}
              onDelete={() => onDeleteObjects([object.id])}
              onToggleVisible={() => patchObjects([object.id], (item) => ({ ...item, visible: item.visible === false }))}
              onToggleLocked={() => patchObjects([object.id], (item) => ({ ...item, locked: !item.locked }))}
            />
          ))}
          {actorTree.crowds.map((crowd) => {
            const memberIds = listDirectorCrowdMemberIds(scene.objects, crowd.id)
            const groupActive = isDirectorCrowdGroupFullySelected(memberIds, selectedObjectIds)
            const groupPartial = !groupActive && crowd.members.some((item) => selectedObjectIds.includes(item.id))
            const anyHidden = crowd.members.some((item) => item.visible === false)
            const anyLocked = crowd.members.some((item) => item.locked)
            return (
              <CrowdGroupBlock
                key={crowd.id}
                label={crowd.label}
                members={crowd.members}
                selectedObjectIds={selectedObjectIds}
                groupActive={groupActive}
                groupPartial={groupPartial}
                hidden={anyHidden}
                locked={anyLocked}
                onSelectGroup={() => selectSceneObjects(prioritizeUnlockedDirectorSelection(scene.objects, memberIds))}
                onSelectMember={selectSceneObject}
                onDeleteMember={(id) => onDeleteObjects([id])}
                onDeleteGroup={() => onDeleteObjects(memberIds)}
                onToggleGroupVisible={() => patchObjects(memberIds, (item) => ({ ...item, visible: anyHidden }))}
                onToggleGroupLocked={() => patchObjects(memberIds, (item) => ({ ...item, locked: !anyLocked }))}
                onToggleMemberVisible={(id) => patchObjects([id], (item) => ({ ...item, visible: item.visible === false }))}
                onToggleMemberLocked={(id) => patchObjects([id], (item) => ({ ...item, locked: !item.locked }))}
              />
            )
          })}
        </SceneGroup>
        <SceneGroup icon={<AppstoreAddOutlined />} title="Object" count={props.length} defaultOpen={props.length <= 6}>
          {props.map((object) => (
            <SceneObjectRow
              key={object.id}
              object={object}
              active={selectedObjectIds.includes(object.id)}
              onClick={() => selectSceneObject(object.id)}
              onDelete={() => onDeleteObjects([object.id])}
              onToggleVisible={() => onChange(touchScene({
                ...scene,
                objects: scene.objects.map((item) => item.id === object.id ? { ...item, visible: item.visible === false } : item)
              }))}
              onToggleLocked={() => onChange(touchScene({
                ...scene,
                objects: scene.objects.map((item) => item.id === object.id ? { ...item, locked: !item.locked } : item)
              }))}
            />
          ))}
        </SceneGroup>
        {modelingObjects && modelingObjects.count > 0 ? (
          <SceneGroup icon={<AppstoreAddOutlined />} title="Models and primitives" count={modelingObjects.count} defaultOpen>
            {modelingObjects.render(keyword)}
          </SceneGroup>
        ) : null}
        <SceneGroup icon={<CameraOutlined />} title="Camera" count={cameras.length + Number(scene.mainCameraPresent !== false) + (modelingCameras?.count ?? 0)} defaultOpen>
          {modelingCameras?.render(keyword)}
          {scene.mainCameraPresent !== false && <SceneCameraRow
            name="Main camera"
            active={selectedObjectIds.includes('main-camera')}
            visible={scene.mainCameraVisible !== false}
            locked={scene.mainCameraLocked === true}
            onClick={() => {
              onSelectObject('main-camera')
              onChange(touchScene({ ...activateDirectorCamera(scene, 'main-camera'), viewMode: 'camera' }))
            }}
            onDelete={() => onDeleteObjects(['main-camera'])}
            onToggleVisible={() => onChange(touchScene({ ...scene, mainCameraVisible: scene.mainCameraVisible === false }))}
            onToggleLocked={() => onChange(touchScene({ ...scene, mainCameraLocked: !scene.mainCameraLocked }))}
          />}
          {cameras.map((camera) => (
            <SceneCameraRow
              key={camera.id}
              name={camera.name}
              active={selectedObjectIds.includes(camera.id)}
              visible={camera.visible !== false}
              locked={camera.locked === true}
              onClick={() => {
                onSelectObject(camera.id)
                onChange(touchScene({ ...activateDirectorCamera(scene, camera.id), viewMode: 'camera' }))
              }}
              onDelete={() => onDeleteObjects([camera.id])}
              onToggleVisible={() => onChange(touchScene({
                ...scene,
                cameraBookmarks: cameras.map((item) => item.id === camera.id ? { ...item, visible: item.visible === false } : item)
              }))}
              onToggleLocked={() => onChange(touchScene({
                ...scene,
                cameraBookmarks: cameras.map((item) => item.id === camera.id ? { ...item, locked: !item.locked } : item)
              }))}
            />
          ))}
        </SceneGroup>
        <SceneGroup icon={<BorderOutlined />} title="Lighting" count={scene.lights.length} defaultOpen={false}>
          {scene.lights.map(light => <SceneTreeRow key={light.id} name={light.name} icon={<BulbOutlined aria-hidden />} kind="light"
            active={selectedObjectIds.includes(light.id)} onClick={() => onSelectObject(light.id)} actions={<div className="director-tree-row__actions">
              <StudioCanvasTooltip title={`${light.enabled ? 'Hide' : 'Show'}${light.name}`}>
                <button type="button" aria-label={`${light.enabled ? 'Hide' : 'Show'}${light.name}`} onClick={() => onChange(touchScene({ ...scene, lights: scene.lights.map(item => item.id === light.id ? { ...item, enabled: !item.enabled } : item) }))}>
                  {light.enabled ? <EyeOutlined aria-hidden /> : <EyeInvisibleOutlined aria-hidden />}
                </button>
              </StudioCanvasTooltip>
            </div>} />)}
        </SceneGroup>
      </div>
    </div>
  )
}

function CrowdGroupBlock({
  label,
  members,
  selectedObjectIds,
  groupActive,
  groupPartial,
  hidden,
  locked,
  onSelectGroup,
  onSelectMember,
  onDeleteGroup,
  onDeleteMember,
  onToggleGroupVisible,
  onToggleGroupLocked,
  onToggleMemberVisible,
  onToggleMemberLocked
}: {
  label: string
  members: DirectorObject[]
  selectedObjectIds: string[]
  groupActive: boolean
  groupPartial: boolean
  hidden: boolean
  locked: boolean
  onSelectGroup: () => void
  onSelectMember: (id: string) => void
  onDeleteGroup: () => void
  onDeleteMember: (id: string) => void
  onToggleGroupVisible: () => void
  onToggleGroupLocked: () => void
  onToggleMemberVisible: (id: string) => void
  onToggleMemberLocked: (id: string) => void
}) {
  const [open, setOpen] = useState(true)
  return (
    <div className={`director-tree-crowd${open ? ' is-open' : ''}${groupActive ? ' is-active' : ''}${groupPartial ? ' is-partial' : ''}`}>
      <div className="director-tree-crowd__head">
        <button
          type="button"
          className="director-tree-crowd__caret"
          aria-label={open ? 'Collapse crowd list' : 'Expand crowd list'}
          onClick={() => setOpen((value) => !value)}
        >
          <CaretRightOutlined className={open ? 'is-expanded' : ''} />
        </button>
        <button type="button" className="director-tree-row director-tree-crowd__row" onClick={onSelectGroup}>
          <TeamOutlined />
          <span>{label}</span>
          <em>{members.length}</em>
        </button>
        <SceneTreeActions name={label} visible={!hidden} locked={locked}
          onToggleVisible={onToggleGroupVisible} onToggleLocked={onToggleGroupLocked} onDelete={onDeleteGroup} />
      </div>
      {open ? (
        <div className="director-tree-crowd__body">
          {members.map((object) => (
            <SceneObjectRow
              key={object.id}
              object={object}
              active={selectedObjectIds.includes(object.id)}
              onClick={() => onSelectMember(object.id)}
              onDelete={() => onDeleteMember(object.id)}
              onToggleVisible={() => onToggleMemberVisible(object.id)}
              onToggleLocked={() => onToggleMemberLocked(object.id)}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function SceneGroup({
  icon,
  title,
  count,
  defaultOpen = true,
  children
}: {
  icon: React.ReactNode
  title: string
  count: number
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className={`director-tree-group${open ? ' is-open' : ' is-collapsed'}`}>
      <header role="button" tabIndex={0} onClick={() => setOpen((value) => !value)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setOpen((value) => !value) } }}>
        <CaretRightOutlined className={`director-tree-group__caret${open ? ' is-expanded' : ''}`} />
        {icon}
        <strong>{title}</strong>
        <span>{count}</span>
      </header>
      <div className="director-tree-group__body-wrap">
        <div className="director-tree-group__body">{children || <small>No content</small>}</div>
      </div>
    </section>
  )
}

/** Identical hit area, selection and actions layout for objects, cameras and lights. */
function SceneTreeRow({ name, icon, active, onClick, actions, kind }: {
  name: string; icon: React.ReactNode; active: boolean; onClick: () => void; actions: React.ReactNode; kind?: 'camera' | 'light'
}) {
  return <div className={`director-tree-row-wrap${active ? ' is-active' : ''}${kind ? ` is-${kind}` : ''}`}>
    <button type="button" className={`director-tree-row${kind ? ` is-${kind}` : ''}`} aria-pressed={active} onClick={onClick}>
      {icon}<span>{name}</span>
    </button>
    {actions}
  </div>
}

function SceneObjectRow({
  object,
  active,
  onClick,
  onDelete,
  onToggleVisible,
  onToggleLocked
}: {
  object: DirectorObject
  active: boolean
  onClick: () => void
  onDelete: () => void
  onToggleVisible: () => void
  onToggleLocked: () => void
}) {
  return (
    <SceneTreeRow name={object.name} icon={<i style={{ background: object.color }} />} active={active} onClick={onClick}
      actions={<SceneTreeActions name={object.name} visible={object.visible !== false} locked={object.locked === true}
        onToggleVisible={onToggleVisible} onToggleLocked={onToggleLocked} onDelete={onDelete} />} />
  )
}

function SceneCameraRow({
  name,
  active,
  visible,
  locked,
  onClick,
  onDelete,
  onToggleVisible,
  onToggleLocked
}: {
  name: string
  active: boolean
  visible: boolean
  locked: boolean
  onClick: () => void
  onDelete: () => void
  onToggleVisible: () => void
  onToggleLocked: () => void
}) {
  return (
    <SceneTreeRow name={name} icon={<CameraOutlined aria-hidden />} kind="camera" active={active} onClick={onClick}
      actions={<SceneTreeActions name={name} visible={visible} locked={locked}
        onToggleVisible={onToggleVisible} onToggleLocked={onToggleLocked} onDelete={onDelete} />} />
  )
}

function SceneTreeActions({ name, visible, locked, onToggleVisible, onToggleLocked, onDelete }: {
  name: string
  visible: boolean
  locked: boolean
  onToggleVisible: () => void
  onToggleLocked: () => void
  onDelete: () => void
}) {
  return (
    <div className="director-tree-row__actions">
      <button type="button" aria-label={`${visible ? 'Hide' : 'Show'}${name}`} onClick={onToggleVisible}>
        {visible ? <EyeOutlined /> : <EyeInvisibleOutlined />}
      </button>
      <button type="button" aria-label={`${locked ? 'Unlock' : 'Lock'}${name}`} onClick={onToggleLocked}>
        {locked ? <LockOutlined /> : <UnlockOutlined />}
      </button>
      <StudioCanvasTooltip title={locked ? 'Unlock before deleting' : `Delete ${name}`} placement="top">
        <button type="button" className="director-tree-row__delete" aria-label={`Delete ${name}`}
          aria-disabled={locked || undefined} onClick={onDelete}>
          <DeleteOutlined />
        </button>
      </StudioCanvasTooltip>
    </div>
  )
}

function ActorPanel({
  scene,
  onChange,
  onSelectObject,
  onSelectObjects
}: {
  scene: DirectorSceneData
  onChange: (scene: DirectorSceneData) => void
  onSelectObject: (id: string | null) => void
  onSelectObjects: (ids: string[]) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState(3)
  const [columns, setColumns] = useState(3)
  const [spacing, setSpacing] = useState(1.2)
  const [crowdOpen, setCrowdOpen] = useState(false)
  const actorCount = scene.objects.filter((item) => item.kind === 'actor').length

  const addActor = (preset: string, referenceImageUrl?: string) => {
    const actor = createDirectorActor(actorCount + 1, preset)
    actor.referenceImageUrl = referenceImageUrl
    onChange(touchScene({ ...scene, objects: [...scene.objects, actor] }))
    onSelectObject(actor.id)
  }
  const upload = async (file?: File) => {
    if (!file) return
    const url = await uploadImageToOssWithToast(file)
    if (url) addActor('Custom character', url)
  }
  const addGroup = () => {
    const group = createDirectorActorGroup(actorCount + 1, rows, columns, spacing)
    onChange(touchScene({ ...scene, objects: [...scene.objects, ...group], viewMode: 'director' }))
    onSelectObjects(group.map((item) => item.id))
    setCrowdOpen(false)
  }

  return (
    <div className="director-tool-panel director-tool-panel--scroll">
      <DirectorPanelDescription>Character presets, styling references and crowd arrays</DirectorPanelDescription>
      <button type="button" className="director-tool-upload" onClick={() => inputRef.current?.click()}>
        <CloudUploadOutlined /><span><strong>Local upload</strong><small>The image is used as character styling reference</small></span>
      </button>
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = '' }} />
      <ToolSection title="Character presets">
        <div className="director-choice-list">
          {['Standard male', 'Standard female', 'Muscular', 'Slim', 'Teen', 'Child', 'Broad', 'Chibi'].map((name) => (
            <button key={name} type="button" onClick={() => addActor(name)}><UserOutlined /><span>{name}</span><em>+</em></button>
          ))}
        </div>
      </ToolSection>
      <button type="button" className="director-crowd-trigger" onClick={() => setCrowdOpen(true)}>
        <TeamOutlined />
        <span><strong>Crowd array</strong><small>{rows}×{columns} · click to configure and add</small></span>
        <em>+</em>
      </button>
      {crowdOpen ? (
        <>
          <button type="button" className="director-crowd-backdrop" aria-label="Close crowd array panel" onClick={() => setCrowdOpen(false)} />
          <aside className="director-crowd-drawer" aria-label="Crowd array settings">
            <header>
              <strong>Crowd array</strong>
              <button type="button" aria-label="Close" onClick={() => setCrowdOpen(false)}><CloseOutlined /></button>
            </header>
            <div className="director-group-config">
              <label>Rows<InputNumber min={1} max={8} value={rows} onChange={(value) => setRows(Number(value ?? 1))} /></label>
              <label>Columns<InputNumber min={1} max={8} value={columns} onChange={(value) => setColumns(Number(value ?? 1))} /></label>
              <label>Spacing<InputNumber min={0.6} max={4} step={0.1} value={spacing} onChange={(value) => setSpacing(Number(value ?? 1.2))} /></label>
              <Button type="primary" block onClick={addGroup}>Add {rows * columns}  people</Button>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  )
}

function CameraPanel({ onCreateCameraRequest }: { onCreateCameraRequest: (preset: string) => void }) {
  return (
    <div className="director-tool-panel director-tool-panel--scroll">
      <DirectorPanelDescription>Set body, lens and pose, then add to the scene</DirectorPanelDescription>
      <div className="director-camera-grid">
        {['Current view', ...Object.keys(DIRECTOR_CAMERA_PRESETS).filter(name => !['当前视角', 'Current view'].includes(String(name)))].map((name) => (
          <button key={name} type="button" onClick={() => onCreateCameraRequest(name)}><CameraOutlined aria-hidden="true" /><span>{directorCameraPresetName(name)}</span></button>
        ))}
      </div>
    </div>
  )
}

function PanoramaPanel({ scene, onChange, onUpload, uploading }: {
  scene: DirectorSceneData
  onChange: (scene: DirectorSceneData) => void
  onUpload: (file: File) => Promise<void>
  uploading: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div className="director-tool-panel director-panorama-panel">
      <button type="button" className="director-panorama-upload" disabled={uploading} onClick={() => inputRef.current?.click()}>
        <span className="director-panorama-upload__icon" aria-hidden="true">{uploading ? <LoadingOutlined /> : <CloudUploadOutlined />}</span>
        <span><strong>{uploading ? 'Uploading panorama' : 'Upload panorama'}</strong><small>Equirectangular image · 2:1 recommended</small></span>
      </button>
      <input ref={inputRef} type="file" aria-label="Upload panorama file" hidden accept="image/*" onChange={(event) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void onUpload(file)
      }} />
      <ToolSection title="Recently used">
        {(scene.panoramaHistory ?? []).length ? (
          <div className="director-panorama-history">
            {(scene.panoramaHistory ?? []).map((url, index) => (
              <button key={`${url}-${index}`} type="button" aria-pressed={scene.panoramaUrl === url} disabled={uploading} onClick={() => {
                onChange(touchScene({ ...scene, panoramaUrl: url, panoramaHistory: [url, ...(scene.panoramaHistory ?? []).filter(item => item !== url)] }))
              }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" loading="lazy" />
                <span><strong>Wide shot {index + 1}</strong>{scene.panoramaUrl === url ? <small>In use</small> : null}</span>
              </button>
            ))}
          </div>
        ) : <p className="director-panorama-empty">Recently used panoramas show here after upload.</p>}
      </ToolSection>
    </div>
  )
}

function AspectPanel({ scene, onChange }: { scene: DirectorSceneData; onChange: (scene: DirectorSceneData) => void }) {
  return (
    <div className="director-tool-panel">
      <DirectorPanelDescription>Camera view and captures use the frame</DirectorPanelDescription>
      <div className="director-aspect-grid">
        {DIRECTOR_ASPECT_RATIOS.map((item) => (
          <button
            key={item.value}
            type="button"
            className={(scene.aspectRatio ?? '16:9') === item.value ? 'is-active' : ''}
            onClick={() => onChange(touchScene({ ...scene, aspectRatio: item.value }))}
          >
            <i style={{ aspectRatio: item.ratio ?? 16 / 10 }} />
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function ToolSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="director-tool-section"><h3>{title}</h3>{children}</section>
}



function DirectorShortcutHelp() {
  const shortcuts = [
    ['Top view', 'T'], ['Front view', 'Y'], ['Reset view', 'H'], ['Grid snap', 'X'],
    ['Play/pause', 'Space'], ['Insert waypoint', 'I'], ['Finish path', 'Enter'], ['Exit drawing', 'Esc'], ['Move', 'V'], ['Rotate', 'R'], ['Scale', 'F'], ['Revoke', '⌘ Z'], ['Delete', '⌫']
  ]
  return <div className="director-shortcut-help studio-canvas-popover-scroll"><strong>Shortcuts</strong><div>{shortcuts.map(([label, key]) => <span key={label}><em>{label}</em><kbd>{key}</kbd></span>)}</div></div>
}

function touchScene(scene: DirectorSceneData): DirectorSceneData {
  return { ...scene, updatedAt: new Date().toISOString() }
}
