/**
 * 业务枚举常量定义
 * 与后端 com.ruoyi.enums 包下的枚举对应
 * 来自原 aid-manager/src/utils/enums.js
 */

export interface EnumOption<V = string | number> {
  label: string;
  value: V;
  elTagType?: string;
}

// ==================== 项目相关枚举 ====================

export const PROJECT_TYPE_OPTIONS: EnumOption<string>[] = [
  { label: 'Series', value: 'series' },
  { label: 'Movie', value: 'movie' }
];

export const SCRIPT_TYPE_OPTIONS: EnumOption<string>[] = [
  { label: 'Drama', value: 'plot' },
  { label: 'Live-action narrated comic', value: 'monologue' }
];

export const ASPECT_RATIO_OPTIONS: EnumOption<string>[] = [
  { label: '16:9 landscape', value: '16:9' },
  { label: '9:16 portrait', value: '9:16' },
  { label: '4:3 ratio', value: '4:3' },
  { label: '3:4 ratio', value: '3:4' },
  { label: '1:1 square', value: '1:1' },
  { label: '4:5 ratio', value: '4:5' },
  { label: '2.35:1 cinematic widescreen', value: '2.35:1' }
];

export const VIDEO_STYLE_TYPE_OPTIONS: EnumOption<string>[] = [
  { label: 'Custom', value: 'custom' },
  { label: 'AI generated', value: 'ai_gen' },
  { label: 'Official preset', value: 'official' }
];

export const GEN_MODE_OPTIONS: EnumOption<string>[] = [
  { label: 'Economy mode', value: 'economy' },
  { label: 'Performance mode', value: 'performance' }
];

export const STORYBOARD_MODE_OPTIONS: EnumOption<string>[] = [
  { label: 'Single storyboard', value: 'single' },
  { label: '3x3 grid', value: 'grid' }
];

export const CREATION_MODE_OPTIONS: EnumOption<string>[] = [
  { label: 'Image to video', value: 'i2v' },
  { label: 'Multi-reference video', value: 'multi' }
];

// ==================== 步骤枚举 ====================

export const CURRENT_STEP_OPTIONS: EnumOption<number>[] = [
  { label: 'Project setup', value: 1, elTagType: 'info' },
  { label: 'Script writing', value: 2, elTagType: 'primary' },
  { label: 'Asset preparation', value: 3, elTagType: 'primary' },
  { label: 'Storyboard design', value: 4, elTagType: 'warning' },
  { label: 'Video generation', value: 5, elTagType: 'warning' },
  { label: 'Audio-video sync', value: 6, elTagType: 'success' },
  { label: 'Final preview', value: 7, elTagType: 'success' }
];

export const CURRENT_STEP_WITH_MOVIE_OPTIONS: EnumOption<number>[] = [
  { label: 'Series mode', value: -1, elTagType: 'info' },
  ...CURRENT_STEP_OPTIONS
];

// ==================== 状态类枚举 ====================

export const PROJECT_STATUS_OPTIONS: EnumOption<number>[] = [
  { label: 'Draft', value: 0, elTagType: 'info' },
  { label: 'In production', value: 1, elTagType: 'warning' },
  { label: 'Completed, not submitted', value: 2, elTagType: 'primary' },
  { label: 'Under review', value: 3, elTagType: 'primary' },
  { label: 'Approved', value: 4, elTagType: 'success' },
  { label: 'Rejected', value: 5, elTagType: 'danger' }
];

export const EPISODE_STATUS_OPTIONS: EnumOption<number>[] = [
  { label: 'Draft', value: 0, elTagType: 'info' },
  { label: 'In production', value: 1, elTagType: 'warning' },
  { label: 'Completed, not reviewed', value: 2, elTagType: 'primary' },
  { label: 'Under review', value: 3, elTagType: 'primary' },
  { label: 'Approved', value: 4, elTagType: 'success' },
  { label: 'Rejected', value: 5, elTagType: 'danger' }
];

export const SCRIPT_STATUS_OPTIONS: EnumOption<number>[] = [
  { label: 'Draft', value: 0, elTagType: 'info' },
  { label: 'In use', value: 1, elTagType: 'success' },
  { label: 'History version', value: 2, elTagType: 'warning' }
];

// ==================== 资产 ====================

export const ASSET_TYPE_OPTIONS: EnumOption<string>[] = [
  { label: 'Style', value: 'style' },
  { label: 'Scene', value: 'scene' },
  { label: 'Character', value: 'character' },
  { label: 'Prop', value: 'prop' },
  { label: 'File', value: 'file' },
  { label: 'Pose', value: 'pose' },
  { label: 'Effect', value: 'effect' },
  { label: 'Expression', value: 'expression' }
];

// ==================== 提示词 / 模型 ====================

export const PROMPT_TYPE_OPTIONS: EnumOption<string>[] = [
  { label: 'Composition', value: 'composition' },
  { label: 'Shot size', value: 'shot_size' },
  { label: 'Camera angle', value: 'camera_angle' },
  { label: 'Focal length', value: 'focal_length' },
  { label: 'Color tone', value: 'color_tone' },
  { label: 'Lighting', value: 'lighting' },
  { label: 'Exposure & bokeh', value: 'exposure_blur' },
  { label: 'Camera movement', value: 'camera_movement' },
  { label: 'Shooting technique', value: 'shooting_technique' },
  { label: 'Quality base words', value: 'quality_base' },
  { label: 'Negative base words', value: 'negative_base' }
];

export const MODEL_TYPE_OPTIONS: EnumOption<string>[] = [
  { label: 'Image generation', value: 'image', elTagType: 'primary' },
  { label: 'Video generation', value: 'video', elTagType: 'success' },
  { label: 'Audio', value: 'audio', elTagType: 'warning' },
  { label: 'Text', value: 'text', elTagType: '' }
];

export const BILLING_MODE_OPTIONS: EnumOption<string>[] = [
  { label: 'Fixed price', value: 'FIXED', elTagType: 'primary' },
  { label: 'SKU rules', value: 'SKU', elTagType: 'warning' }
];

export const METER_TYPE_OPTIONS: EnumOption<string>[] = [
  { label: 'Billed by tokens', value: 'TOKEN', elTagType: 'primary' },
  { label: 'Billed per image', value: 'PER_IMAGE', elTagType: 'success' },
  { label: 'Billed per second', value: 'PER_SECOND', elTagType: 'warning' },
  { label: 'Billed by provider credits', value: 'PER_CREDIT', elTagType: 'warning' },
  { label: 'Billed by package', value: 'SKU_PACKAGE', elTagType: 'danger' },
  { label: 'Billed per character', value: 'PER_CHAR', elTagType: 'info' }
];

export const IMAGE_REFINE_OPTIONS: EnumOption<number>[] = [
  { label: 'Text to image', value: 1, elTagType: 'primary' },
  { label: 'Image to image', value: 2, elTagType: 'success' },
  { label: 'Image upscaling', value: 3, elTagType: 'warning' },
  { label: 'Image editing', value: 4, elTagType: 'danger' }
];

export const GENERATE_MODE_OPTIONS: EnumOption<string>[] = [
  { label: 'Text LLM', value: 'text', elTagType: '' },
  { label: 'Text to image', value: 'text_to_image', elTagType: 'primary' },
  { label: 'Image to image', value: 'image_to_image', elTagType: 'success' },
  { label: 'Image editing', value: 'image_edit', elTagType: 'warning' },
  { label: 'Region editing', value: 'image_inpainting', elTagType: 'warning' },
  { label: 'Image outpainting', value: 'image_outpainting', elTagType: 'primary' },
  { label: 'Image upscaling', value: 'image_upscale', elTagType: 'danger' },
  { label: 'Text to video', value: 'text_to_video', elTagType: 'primary' },
  { label: 'Image to video', value: 'image_to_video', elTagType: 'success' },
  { label: 'First/last frame video', value: 'start_end_to_video', elTagType: 'primary' },
  { label: 'Reference-image video', value: 'reference_to_video', elTagType: 'success' },
  { label: 'Multi-frame video', value: 'multi_frame', elTagType: 'warning' },
  { label: 'Video to video', value: 'video_to_video', elTagType: 'warning' },
  { label: 'Audio', value: 'audio', elTagType: 'info' }
];

/**
 * 模型「输入要求」标签（后端 ModelInputRequirementResolver 统一推导，非库表字段）。
 * 用于后台模型列表展示与模型池选择器筛选：
 * 同为图片模型时可区分「文字+图片(必传)→生图」与「文字+图片(可选)→生图」两类。
 */
export const INPUT_REQUIREMENT_OPTIONS: EnumOption<string>[] = [
  { label: 'Text only', value: 'text_only', elTagType: '' },
  { label: 'Image optional', value: 'image_optional', elTagType: 'primary' },
  { label: 'Image required', value: 'image_required', elTagType: 'danger' },
  { label: 'Video required', value: 'video_required', elTagType: 'warning' },
  { label: 'Materials by capability', value: 'by_capability', elTagType: 'default' }
];

export const DISPATCH_MODE_OPTIONS: EnumOption<string>[] = [
  { label: 'Synchronous return', value: 'DIRECT', elTagType: 'info' },
  { label: 'Callback preferred', value: 'CALLBACK_FIRST', elTagType: 'success' },
  { label: 'Polling only', value: 'POLL_ONLY', elTagType: 'warning' }
];

// ==================== 任务状态（v2.59 任务排队 + 多维并发调度） ====================

/**
 * aid_extract_task.status 取值。
 * v2.59 新增 QUEUED（排队中）：已预冻结、等待并发名额。
 */
export const TASK_STATUS_OPTIONS: EnumOption<string>[] = [
  { label: 'Queued', value: 'QUEUED', elTagType: 'info' },
  { label: 'Waiting to run', value: 'PENDING', elTagType: 'info' },
  { label: 'Running', value: 'PROCESSING', elTagType: 'primary' },
  { label: 'Completed', value: 'SUCCEEDED', elTagType: 'success' },
  { label: 'Partially completed', value: 'PARTIAL_FAILED', elTagType: 'warning' },
  { label: 'Failed', value: 'FAILED', elTagType: 'danger' },
  { label: 'Cancelled', value: 'CANCELLED', elTagType: 'info' }
];

export const TASK_STATUS_MAP = getEnumMap(TASK_STATUS_OPTIONS);

export const GEN_TYPE_OPTIONS: EnumOption<string>[] = [
  { label: 'Single image', value: 'image' },
  { label: '3x3 grid', value: 'grid' },
  { label: 'Image to video', value: 'i2v' },
  { label: 'Multi-reference video', value: 'multi' },
  { label: 'First/last frame video', value: 'edge' }
];

// ==================== 音频 ====================

export const AUDIO_SOURCE_OPTIONS: EnumOption<number>[] = [
  { label: 'AI text dubbing', value: 1 },
  { label: 'User upload', value: 2 }
];

// ==================== 通用 ====================

export const SYSTEM_PROMPT_TYPE_OPTIONS: EnumOption<string>[] = [
  { label: 'Tutorial prompt', value: 'main_teacher_prompt' }
];

export const ENABLE_STATUS_OPTIONS: EnumOption<string>[] = [
  { label: 'Active', value: '0', elTagType: 'success' },
  { label: 'Disabled', value: '1', elTagType: 'danger' }
];

export const YES_NO_OPTIONS: EnumOption<string>[] = [
  { label: 'No', value: '0', elTagType: 'danger' },
  { label: 'Yes', value: '1', elTagType: 'success' }
];

// ==================== 工具函数 ====================

/** 值转 antd Tag 颜色 */
const tagColorMap: Record<string, string> = {
  primary: 'blue',
  success: 'green',
  warning: 'orange',
  danger: 'red',
  info: 'default'
};

export function getLabelByValue<V>(options: EnumOption<V>[], value: V, defaultLabel = '--'): string {
  const hit = options.find((o) => String(o.value) === String(value));
  return hit ? hit.label : defaultLabel;
}

export function getTagTypeByValue<V>(options: EnumOption<V>[], value: V, defaultType = 'info'): string {
  const hit = options.find((o) => String(o.value) === String(value));
  return hit && hit.elTagType ? hit.elTagType : defaultType;
}

/** 给 antd Tag 用：把 elTagType 转成 antd 颜色 */
export function getAntdTagColor<V>(options: EnumOption<V>[], value: V): string | undefined {
  const type = getTagTypeByValue(options, value, '');
  return tagColorMap[type];
}

export function getEnumMap<V extends string | number>(options: EnumOption<V>[]): Record<string, string> {
  const map: Record<string, string> = {};
  options.forEach((opt) => {
    map[String(opt.value)] = opt.label;
  });
  return map;
}

export const PROJECT_STATUS_MAP = getEnumMap(PROJECT_STATUS_OPTIONS);
export const EPISODE_STATUS_MAP = getEnumMap(EPISODE_STATUS_OPTIONS);
export const SCRIPT_STATUS_MAP = getEnumMap(SCRIPT_STATUS_OPTIONS);
export const AUDIO_SOURCE_MAP = getEnumMap(AUDIO_SOURCE_OPTIONS);
export const ENABLE_STATUS_MAP = getEnumMap(ENABLE_STATUS_OPTIONS);
export const YES_NO_MAP = getEnumMap(YES_NO_OPTIONS);
export const CURRENT_STEP_MAP = getEnumMap(CURRENT_STEP_OPTIONS);
export const CURRENT_STEP_WITH_MOVIE_MAP = getEnumMap(CURRENT_STEP_WITH_MOVIE_OPTIONS);
