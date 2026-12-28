import type {
  DirectorSceneData,
  StudioNodeKind,
  StudioSkill,
  StudioTemplate,
  StudioZone
} from '@/types/studio'
import { DEFAULT_DIRECTOR_OBSERVER_CAMERA } from '@/utils/studio/directorCameraPose'
import { createDirectorEnvironmentLights, DIRECTOR_ENVIRONMENT_COLORS } from '@/utils/studio/directorEnvironment'

export interface StudioNodeMeta {
  label: string
  shortLabel: string
  description: string
  color: string
  generatable: boolean
  defaultPrompt: string
}

export const STUDIO_NODE_META: Record<StudioNodeKind, StudioNodeMeta> = {
  image: {
    label: 'Image',
    shortLabel: 'Image',
    description: 'Characters, scenes, props and storyboard frames',
    color: '#72a6ba',
    generatable: true,
    defaultPrompt: ''
  },
  video: {
    label: 'Video',
    shortLabel: 'Video',
    description: 'Camera motion and moving footage results',
    color: '#7d91c7',
    generatable: true,
    defaultPrompt: 'Generate a cinematic video with coherent action, steady camera and a consistent subject.'
  },
  smart_edit: {
    label: 'Edit film',
    shortLabel: 'Cut',
    description: 'Cut existing shots into a film',
    color: '#6b8f71',
    generatable: false,
    defaultPrompt: 'Describe the edit you want'
  },
  frame_breakdown: {
    label: 'Shot-by-shot breakdown',
    shortLabel: 'Analyze',
    description: 'Reverse-engineer a film by storyboard, motion and music',
    color: '#5da7b2',
    generatable: false,
    defaultPrompt: ''
  },
  text: {
    label: 'Text',
    shortLabel: 'Text',
    description: 'Text you can organize and generate',
    color: '#8f8bd9',
    generatable: true,
    defaultPrompt: 'Organize and expand this content so it is accurate and well structured.'
  },
  storyboard_script: {
    label: 'Storyboard script',
    shortLabel: 'Shot',
    description: 'Shot breakdown, blocking and narrative structure',
    color: '#8f8bd9',
    generatable: true,
    defaultPrompt: 'Break the story into a clear, executable storyboard script.'
  },
  director: {
    label: '3D previz',
    shortLabel: 'Previz',
    description: '3D blockout previz, camera, skeleton and lighting',
    color: '#b98270',
    generatable: true,
    defaultPrompt: 'Generate a director composition preview from the uploaded reference.'
  },
  style_library: {
    label: 'Style library',
    shortLabel: 'Style',
    description: 'Provides style reference to image nodes',
    color: '#9b85b3',
    generatable: false,
    defaultPrompt: ''
  },
  official_asset: {
    label: 'Official assets',
    shortLabel: 'Asset',
    description: 'Provides asset reference to image nodes',
    color: '#b59a6f',
    generatable: false,
    defaultPrompt: ''
  },
  voice: {
    label: 'Audio',
    shortLabel: 'Audio',
    description: 'Dialogue, narration, music and sound assets',
    color: '#6fa99e',
    generatable: true,
    defaultPrompt: 'Generate natural, clear audio with accurate emotion.'
  },
  note: {
    label: 'Notes',
    shortLabel: 'Note',
    description: 'Creative tips and collaboration notes',
    color: '#818b99',
    generatable: true,
    defaultPrompt: 'Organize this note into clear, actionable text.'
  }
}

export const DEFAULT_STUDIO_ZONES: StudioZone[] = [
  {
    id: 'global-setting',
    title: '01 Project setup',
    caption: 'Creative constraints and global settings',
    color: '#8d96a5',
    position: { x: 0, y: 0 },
    width: 330,
    height: 690,
    collapsed: false
  },
  {
    id: 'story-script',
    title: '02 Script',
    caption: 'Story and dialogue',
    color: '#8d96a5',
    position: { x: 370, y: 0 },
    width: 330,
    height: 690,
    collapsed: false
  },
  {
    id: 'scene-character',
    title: '03 Assets',
    caption: 'Characters, scenes and props',
    color: '#8d96a5',
    position: { x: 740, y: 0 },
    width: 620,
    height: 690,
    collapsed: false
  },
  {
    id: 'storyboard-script',
    title: '04 Storyboard script',
    caption: 'Directing and shot breakdown',
    color: '#8d96a5',
    position: { x: 1400, y: 0 },
    width: 620,
    height: 690,
    collapsed: false
  },
  {
    id: 'storyboard-video',
    title: '05 Shot videos',
    caption: 'Frames and video results',
    color: '#8d96a5',
    position: { x: 2060, y: 0 },
    width: 620,
    height: 690,
    collapsed: false
  },
  {
    id: 'dubbing',
    title: '06 Audio-video sync',
    caption: 'Voice-over, subtitles and sound',
    color: '#8d96a5',
    position: { x: 2720, y: 0 },
    width: 330,
    height: 690,
    collapsed: false
  },
  {
    id: 'preview',
    title: '07 Final preview',
    caption: 'Delivery check and final assembly',
    color: '#8d96a5',
    position: { x: 3090, y: 0 },
    width: 330,
    height: 690,
    collapsed: false
  }
]

export const STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: 'short-drama',
    name: 'Short drama standard pipeline',
    description: 'Storyboard script → characters/scenes → director desk → shot images → video',
    nodes: [
      { kind: 'storyboard_script', title: 'Story outline', zoneId: 'story-script', position: { x: 405, y: 84 } },
      { kind: 'image', imagePurpose: 'character', title: 'Main characters', zoneId: 'scene-character', position: { x: 778, y: 84 } },
      { kind: 'image', imagePurpose: 'scene', title: 'Core scenes', zoneId: 'scene-character', position: { x: 1030, y: 84 } },
      { kind: 'director', title: 'Director desk · main scene', zoneId: 'storyboard-script', position: { x: 1438, y: 360 } },
      { kind: 'image', imagePurpose: 'reference', title: 'Director composition reference', zoneId: 'scene-character', position: { x: 1030, y: 360 } },
      {
        kind: 'image',
        imagePurpose: 'storyboard',
        title: 'Shot 01 · main image',
        zoneId: 'storyboard-video',
        position: { x: 1732, y: 84 },
        mediaKind: 'image'
      },
      {
        kind: 'video',
        title: 'Shot 01 · video',
        zoneId: 'storyboard-video',
        position: { x: 1732, y: 360 },
        mediaKind: 'video'
      }
    ],
    edges: [
      { sourceIndex: 0, targetIndex: 1, kind: 'reference' },
      { sourceIndex: 0, targetIndex: 2, kind: 'reference' },
      { sourceIndex: 1, targetIndex: 3, kind: 'reference' },
      { sourceIndex: 2, targetIndex: 3, kind: 'reference' },
      { sourceIndex: 3, targetIndex: 4, kind: 'reference' },
      { sourceIndex: 4, targetIndex: 5, kind: 'reference' },
      { sourceIndex: 5, targetIndex: 6, kind: 'sequence' }
    ]
  },
  {
    id: 'asset-board',
    name: 'Character and scene asset board',
    description: 'Quickly set up a structure of characters, scenes, props and style references',
    nodes: [
      { kind: 'image', imagePurpose: 'character', title: 'Character A', zoneId: 'scene-character', position: { x: 778, y: 84 } },
      { kind: 'image', imagePurpose: 'scene', title: 'Scene A', zoneId: 'scene-character', position: { x: 1030, y: 84 } },
      { kind: 'image', imagePurpose: 'prop', title: 'Key prop', zoneId: 'scene-character', position: { x: 778, y: 360 } },
      { kind: 'style_library', title: 'Style reference', zoneId: 'scene-character', position: { x: 1030, y: 360 } }
    ],
    edges: [
      { sourceIndex: 3, targetIndex: 0, kind: 'reference' },
      { sourceIndex: 3, targetIndex: 1, kind: 'reference' },
      { sourceIndex: 3, targetIndex: 2, kind: 'reference' }
    ]
  }
]

export const STUDIO_SKILLS: StudioSkill[] = [
  {
    id: 'skill-story-structure',
    name: 'Script breakdown',
    description: 'Build an editable shot structure from text; no automatic billed generation',
    action: 'structure_only',
    source: 'preset'
  },
  {
    id: 'skill-assets',
    name: 'Asset preparation',
    description: 'Generate character, scene and prop node structure',
    action: 'gen_assets',
    source: 'preset'
  },
  {
    id: 'skill-unit-chain',
    name: 'Chain shots',
    description: 'Create the shot image and video result chain',
    action: 'gen_unit_chain',
    source: 'preset'
  },
  {
    id: 'skill-diagnose',
    name: 'Canvas health check',
    description: 'Find empty nodes, failed results and broken production chains',
    action: 'diagnose',
    source: 'preset'
  }
]

export const DEFAULT_DIRECTOR_SCENE: DirectorSceneData = {
  id: 'director-scene-default',
  name: 'Main scene blocking',
  environmentColor: DIRECTOR_ENVIRONMENT_COLORS.studio,
  environmentPreset: 'studio',
  gridVisible: true,
  groundVisible: false,
  groundOpacity: 0.4,
  cameraBookmarks: [],
  sourceNodeIds: [],
  camera: {
    position: [0, 1.55, 5.4],
    target: [0, 1.05, 0],
    fov: 50
  },
  directorCamera: {
    ...DEFAULT_DIRECTOR_OBSERVER_CAMERA,
    position: [...DEFAULT_DIRECTOR_OBSERVER_CAMERA.position],
    target: [...DEFAULT_DIRECTOR_OBSERVER_CAMERA.target]
  },
  mainCameraPresent: false,
  objects: [],
  lights: createDirectorEnvironmentLights('studio'),
  updatedAt: new Date(0).toISOString()
}
