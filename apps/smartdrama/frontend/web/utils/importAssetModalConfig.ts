import { CREATION_FLOW_STEP_TITLE_MAP } from '~/utils/createFlowStepMeta';

/** 素材库左侧/网格：与 ImportScriptModal materialCategories 一致 */
export const MATERIAL_CATEGORY_ROWS: Array<{ key: string; label: string; apiType: string }> = [
  { key: 'scene', label: 'Scene library', apiType: 'reference_scene' },
  { key: 'character', label: 'Character library', apiType: 'reference_character' },
  { key: 'prop', label: 'Prop library', apiType: 'reference_prop' },
  { key: 'file', label: 'File library', apiType: 'file' },
  { key: 'pose', label: 'Pose library', apiType: 'pose' },
  { key: 'effect', label: 'Effects library', apiType: 'effect' },
  { key: 'expression', label: 'Expression library', apiType: 'expression' },
  /** 接口暂无独立类型时与 file 共用统计 */
  { key: 'draft', label: 'Sketch library', apiType: 'file' },
  { key: 'misc', label: 'Other assets', apiType: 'file' },
  { key: 'style', label: 'Style library', apiType: 'style' }
]

/** 本作品资产：文档节点 → center/list 的 categoryCode / assetType */
export const DOCUMENT_STRUCTURE: Array<{ key: string; label: string; apiType: string }> = [
  { key: 'global-setting', label: CREATION_FLOW_STEP_TITLE_MAP['global-setting'], apiType: 'file' },
  { key: 'story-script', label: CREATION_FLOW_STEP_TITLE_MAP['story-script'], apiType: 'file' },
  { key: 'scene-setting', label: 'Scene setting', apiType: 'scene' },
  { key: 'character-setting', label: 'Character setting', apiType: 'character' },
  { key: 'prop-setting', label: 'Prop setting', apiType: 'prop' },
  { key: 'scene-image', label: 'Scene image', apiType: 'scene' },
  { key: 'character-image', label: 'Character image', apiType: 'character' },
  { key: 'prop-image', label: 'Prop image', apiType: 'prop' },
  { key: 'storyboard-script', label: CREATION_FLOW_STEP_TITLE_MAP['storyboard-script'], apiType: 'file' },
  { key: 'storyboard-image', label: 'Shot image', apiType: 'file' },
  { key: 'storyboard-video', label: CREATION_FLOW_STEP_TITLE_MAP['storyboard-video'], apiType: 'file' },
  { key: 'dubbing', label: CREATION_FLOW_STEP_TITLE_MAP.dubbing, apiType: 'file' },
  { key: 'preview', label: CREATION_FLOW_STEP_TITLE_MAP.preview, apiType: 'file' }
]

/** 资产中心 categoryCode → center/list 可选 assetType */
export const CENTER_CATEGORY_TO_ASSET_TYPE: Record<string, string> = {
  script: 'file',
  role: 'character',
  scene: 'scene',
  prop: 'prop',
  role_setting: 'character',
  scene_setting: 'scene',
  prop_setting: 'prop',
  role_image: 'character',
  scene_image: 'scene',
  prop_image: 'prop',
  storyboard_script: 'file',
  storyboard_image: 'file',
  storyboard_video: 'file',
  dubbing: 'file',
  preview_video: 'file',
  global_setting: 'file'
}

/** 接口分类兜底（与 center/category/tree 出参 categoryCode 对齐） */
export const CENTER_CATEGORY_FALLBACK: Array<{ categoryCode: string; categoryName: string }> = [
  { categoryCode: 'script', categoryName: 'Script' },
  { categoryCode: 'role', categoryName: 'Characters' },
  { categoryCode: 'scene', categoryName: 'Scenes' },
  { categoryCode: 'prop', categoryName: 'Props' },
  { categoryCode: 'role_setting', categoryName: 'Character setting' },
  { categoryCode: 'scene_setting', categoryName: 'Scene setting' },
  { categoryCode: 'prop_setting', categoryName: 'Prop setting' },
  { categoryCode: 'role_image', categoryName: 'Character image' },
  { categoryCode: 'scene_image', categoryName: 'Scene image' },
  { categoryCode: 'prop_image', categoryName: 'Prop image' },
  { categoryCode: 'storyboard_script', categoryName: 'Storyboard script' },
  { categoryCode: 'storyboard_image', categoryName: '分镜图' },
  { categoryCode: 'storyboard_video', categoryName: 'Shot video' },
  { categoryCode: 'dubbing', categoryName: 'Voice-over' },
  { categoryCode: 'preview_video', categoryName: 'Preview video' }
]

/** 文档节点 key → API assetType */
export const DOCUMENT_KEY_TO_API_TYPE: Record<string, string> = Object.fromEntries(
  DOCUMENT_STRUCTURE.map((d) => [d.key, d.apiType])
)
