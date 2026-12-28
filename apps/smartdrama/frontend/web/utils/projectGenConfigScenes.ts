import type { ProjectGenConfigSceneCode } from '~/types/business-api'

export type ProjectGenConfigSceneKind = 'text' | 'image'

export interface ProjectGenConfigSceneMeta {
  sceneCode: ProjectGenConfigSceneCode | string
  label: string
  kind: ProjectGenConfigSceneKind
}

export interface ProjectGenConfigSceneGroup {
  title: string
  scenes: ProjectGenConfigSceneMeta[]
}

/** 固定 16 项，顺序与接口文档一致 */
export const PROJECT_GEN_CONFIG_SCENE_GROUPS: ProjectGenConfigSceneGroup[] = [
  {
    title: 'Asset extraction (text)',
    scenes: [
      { sceneCode: 'main_character_extract', label: 'Character extraction', kind: 'text' },
      { sceneCode: 'main_scene_extract', label: 'Scene extraction', kind: 'text' },
      { sceneCode: 'main_prop_extract', label: 'Prop extraction', kind: 'text' }
    ]
  },
  {
    title: 'Form copy (text)',
    scenes: [
      { sceneCode: 'main_character_form', label: 'Character form', kind: 'text' },
      { sceneCode: 'main_scene_form', label: 'Scene form', kind: 'text' },
      { sceneCode: 'main_prop_form', label: 'Prop form', kind: 'text' }
    ]
  },
  {
    title: 'Form images (image)',
    scenes: [
      { sceneCode: 'main_character_image', label: 'Character image', kind: 'image' },
      { sceneCode: 'main_scene_image', label: 'Scene image', kind: 'image' },
      { sceneCode: 'main_prop_image', label: 'Prop image', kind: 'image' },
      { sceneCode: 'main_character_card_image', label: 'Character sheet', kind: 'image' }
    ]
  },
  {
    title: 'Storyboard (text)',
    scenes: [
      { sceneCode: 'main_storyboard_script', label: 'Storyboard script', kind: 'text' },
      { sceneCode: 'main_storyboard_stylist', label: 'Shot image prompt', kind: 'text' },
      { sceneCode: 'main_storyboard_video_prompt', label: 'Video prompt - multi-ref', kind: 'text' },
      { sceneCode: 'main_storyboard_video_prompt_image', label: 'Video prompt - image-to-video', kind: 'text' },
      { sceneCode: 'main_storyboard_video_prompt_grid', label: 'Video prompt - grid', kind: 'text' }
    ]
  },
  {
    title: 'Storyboard images (image)',
    scenes: [
      { sceneCode: 'main_storyboard_image', label: 'Shot image', kind: 'image' }
    ]
  }
]

export const ALL_PROJECT_GEN_CONFIG_SCENES: ProjectGenConfigSceneMeta[] =
  PROJECT_GEN_CONFIG_SCENE_GROUPS.flatMap((g) => g.scenes)

export function isImageProjectGenScene(sceneCode: string): boolean {
  const hit = ALL_PROJECT_GEN_CONFIG_SCENES.find((s) => s.sceneCode === sceneCode)
  return hit?.kind === 'image'
}
