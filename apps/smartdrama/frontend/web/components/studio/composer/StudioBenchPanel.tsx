'use client'

import { StudioCanvasPopover } from '@/components/studio/canvas/StudioCanvasPopover'
import { useState } from 'react'
import { Slider } from 'antd'
import {
  AppstoreOutlined,
  ExperimentOutlined,
  PictureOutlined,
  SkinOutlined,
  UserOutlined,
  VideoCameraOutlined
} from '@ant-design/icons'
import type { StudioCanvasNode, StudioImagePurpose, StudioNodeData } from '@/types/studio'
import { StudioComposerChip } from './StudioComposerChip'
import { useStudioUiStore } from '@/stores/studioUi'
import { getStudioComposerPopupContainer } from '@/utils/studio/studioComposerPopupContainer'

type BenchTab = 'preset' | 'texture' | 'narrative'

export function StudioBenchPanel({
  node,
  onChange,
  onDerive
}: {
  node: StudioCanvasNode
  onChange: (options: NonNullable<StudioNodeData['generationOptions']>, imagePurpose?: StudioImagePurpose) => void
  onDerive: (options: NonNullable<StudioNodeData['generationOptions']>, imagePurpose: StudioImagePurpose, label: string) => void
}) {
  const [tab, setTab] = useState<BenchTab>('preset')
  const studioMode = useStudioUiStore((state) => state.studioMode)
  const value = node.data.generationOptions ?? {}
  const texture = value.texture ?? { sharpness: 50, contrast: 50, grain: 20 }
  const narrative = value.narrative ?? { moods: [] }
  const sceneLike = node.data.imagePurpose === 'scene' || /场景|环境|空间/.test(node.data.prompt)
  return (
    <StudioCanvasPopover
      trigger="click"
      nodePlacement
      arrow={false}
      getPopupContainer={getStudioComposerPopupContainer}
      classNames={{ root: 'studio-composer-popover studio-composer-popover--canvas' }}
      content={
        <div className="studio-bench-panel">
          <nav>
            <button type="button" className={tab === 'preset' ? 'is-active' : ''} onClick={() => setTab('preset')}>Image settings</button>
            <button type="button" className={tab === 'texture' ? 'is-active' : ''} onClick={() => setTab('texture')}>Look adjustments</button>
            <button type="button" className={tab === 'narrative' ? 'is-active' : ''} onClick={() => setTab('narrative')}>Storytelling</button>
          </nav>
          {tab === 'preset' && studioMode === 'flow' ? (
            <div className="studio-bench-panel__preset-groups">
              <PresetGroup title="Storytelling">
                <PresetChoice icon={<VideoCameraOutlined />} label="Blocking storyboard" description="Create a storyboard group with narrative path" onClick={() => onDerive({ ...value, benchPreset: 'multi_camera' }, 'storyboard', 'Blocking storyboard')} />
                <PresetChoice icon={<AppstoreOutlined />} label="Storyboard" description="Quickly expand key shots" onClick={() => onDerive({ ...value, benchPreset: 'quad_grid' }, 'storyboard', 'Storyboard')} />
              </PresetGroup>
              <PresetGroup title="Space and camera">
                <PresetChoice icon={<VideoCameraOutlined />} label="720° panorama" description="Build the full spatial layout" onClick={() => onDerive({ ...value, narrative: { ...narrative, shotSize: 'Wide shot' } }, 'scene', '720° panorama')} />
                <PresetChoice icon={<AppstoreOutlined />} label="Multi-angle 3x3" description="Expand several viewpoints at once" onClick={() => onDerive({ ...value, benchPreset: 'multi_camera' }, sceneLike ? 'scene' : 'storyboard', 'Multi-angle 3x3')} />
              </PresetGroup>
              <PresetGroup title="Look adjustments">
                <PresetChoice icon={<UserOutlined />} label="Portrait retouch" description="Enhance skin and lighting" onClick={() => onDerive({ ...value, texture: { ...texture, preset: 'Portrait texture' } }, 'character', 'Portrait retouch')} />
                <PresetChoice icon={<SkinOutlined />} label="Cinematic lighting fix" description="Unify tone and depth" onClick={() => onDerive({ ...value, texture: { ...texture, preset: 'Cinematic lighting' } }, node.data.imagePurpose ?? 'generic', 'Cinematic lighting fix')} />
              </PresetGroup>
              <PresetGroup title="Reference sheet">
                <PresetChoice icon={<UserOutlined />} label="Character turnaround" description="Full character sheet: front, side, back" onClick={() => onDerive({ ...value, benchPreset: 'three_view' }, 'character', 'Character turnaround')} />
                <PresetChoice icon={<PictureOutlined />} label="Scene sheet" description="Establish composition and mood" onClick={() => onDerive({ ...value, benchPreset: 'quad_grid' }, 'scene', 'Scene sheet')} />
              </PresetGroup>
            </div>
          ) : tab === 'preset' ? (
            <div className="studio-bench-panel__preset-groups">
              <PresetGroup title="Basics">
                <PresetChoice icon={<UserOutlined />} label="Character turnaround" description="Generate front, side and back" onClick={() => onChange({ ...value, benchPreset: 'three_view' }, 'character')} />
                <PresetChoice icon={<VideoCameraOutlined />} label="Multi-angle" description="Show the same subject from different cameras" onClick={() => onChange({ ...value, benchPreset: 'multi_camera' })} />
                {sceneLike ? <PresetChoice icon={<AppstoreOutlined />} label="Split 2x2 grid" description="Split the scene into four key frames" onClick={() => onChange({ ...value, benchPreset: 'quad_grid' }, 'scene')} /> : null}
              </PresetGroup>
            </div>
          ) : null}
          {tab === 'texture' ? (
            <div className="studio-bench-panel__sliders">
              <div className="studio-bench-panel__choices">
                {['Film', 'Realistic', 'Anime'].map((preset) => <Choice key={preset} active={texture.preset === preset} label={preset} onClick={() => onChange({ ...value, texture: { ...texture, preset } })} />)}
              </div>
              <label>Sharp <Slider value={texture.sharpness} onChange={(sharpness) => onChange({ ...value, texture: { ...texture, sharpness } })} /></label>
              <label>Contrast <Slider value={texture.contrast} onChange={(contrast) => onChange({ ...value, texture: { ...texture, contrast } })} /></label>
              <label>Grain <Slider value={texture.grain} onChange={(grain) => onChange({ ...value, texture: { ...texture, grain } })} /></label>
            </div>
          ) : null}
          {tab === 'narrative' ? (
            <div className="studio-bench-panel__narrative">
              <div><span>Shot size</span>{['Close-up', 'Medium', 'Wide shot'].map((shotSize) => <Choice key={shotSize} active={narrative.shotSize === shotSize} label={shotSize} onClick={() => onChange({ ...value, narrative: { ...narrative, shotSize } })} />)}</div>
              <div><span>Camera</span>{['Low angle', 'Eye level', 'High angle'].map((cameraHeight) => <Choice key={cameraHeight} active={narrative.cameraHeight === cameraHeight} label={cameraHeight} onClick={() => onChange({ ...value, narrative: { ...narrative, cameraHeight } })} />)}</div>
              <div><span>Mood</span>{['Tense', 'Warm', 'Lonely'].map((mood) => <Choice key={mood} active={narrative.moods?.includes(mood)} label={mood} onClick={() => {
                const moods = narrative.moods?.includes(mood) ? narrative.moods.filter((item) => item !== mood) : [...(narrative.moods ?? []), mood]
                onChange({ ...value, narrative: { ...narrative, moods } })
              }} />)}</div>
            </div>
          ) : null}
        </div>
      }
    >
      <StudioComposerChip icon={<ExperimentOutlined />} label="Studio" />
    </StudioCanvasPopover>
  )
}

function Choice({ active, label, onClick }: { active?: boolean; label: string; onClick: () => void }) {
  return <button type="button" className={active ? 'is-active' : ''} onClick={onClick}>{label}</button>
}

function PresetGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><h4>{title}</h4><div>{children}</div></section>
}

function PresetChoice({ icon, label, description, onClick }: { icon: React.ReactNode; label: string; description: string; onClick: () => void }) {
  return <button type="button" onClick={onClick}><i>{icon}</i><span><strong>{label}</strong><small>{description}</small></span></button>
}
