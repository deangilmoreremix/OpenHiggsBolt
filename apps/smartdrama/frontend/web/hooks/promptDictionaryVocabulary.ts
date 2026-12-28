/** 原从 `~/components/steps/SettingSelectField.vue` 导出；组件迁移前由本文件承载同一类型契约 */
export interface SettingSelectOption {
  key: string
  value: string
  image?: string
  description?: string
}

export const NONE: SettingSelectOption = { key: 'none', value: 'None', image: '' }

/** 与接口文档 `promptType` 一致；UI「摄影技法」对应 exposure_blur，「特殊拍摄手法」对应 shooting_technique */
export const PROMPT_TYPE = {
  style: 'style',
  composition: 'composition',
  shot_size: 'shot_size',
  camera_angle: 'camera_angle',
  focal_length: 'focal_length',
  color_tone: 'color_tone',
  lighting: 'lighting',
  exposure_blur: 'exposure_blur',
  camera_movement: 'camera_movement',
  shooting_technique: 'shooting_technique'
} as const

/**
 * 仅用于旧数据迁移：根据旧版英文 key 得到展示名，再与接口返回的 promptName 匹配。
 * 不在 UI 中作为选项列表展示。
 */
const LEGACY_LABEL_BY_PROMPT_TYPE: Record<string, Record<string, string>> = {
  [PROMPT_TYPE.composition]: {
    none: 'None',
    rule_of_thirds: 'Rule of thirds',
    centered: 'Centered',
    diagonal: 'Diagonal',
    framing: 'Frame within frame',
    leading_lines: 'Leading lines',
    symmetrical: 'Symmetry',
    golden_ratio: 'Golden ratio',
    triangular: 'Triangle'
  },
  [PROMPT_TYPE.shot_size]: {
    none: 'None',
    extreme_close_up: 'Extreme close-up',
    close_up: 'Close-up',
    medium_close_up: 'Close',
    medium_shot: 'Medium',
    medium_full: 'Medium wide',
    full_shot: 'Wide shot',
    long_shot: 'Wide',
    extreme_long_shot: 'Extreme wide'
  },
  [PROMPT_TYPE.camera_angle]: {
    none: 'None',
    eye_level: 'Eye level',
    high_angle: 'High angle',
    low_angle: 'Low angle',
    bird_eye: 'Bird\'s eye',
    worm_eye: 'Worm\'s eye',
    over_shoulder: 'Over shoulder',
    side_shot: 'Side shot',
    dutch_angle: 'Dutch angle',
    third_person: 'Third person'
  },
  [PROMPT_TYPE.focal_length]: {
    none: 'None',
    fish_eye: 'Fisheye',
    wide: 'Wide angle',
    standard: 'Standard',
    portrait: 'Portrait',
    telephoto: 'Telephoto',
    super_telephoto: 'Super telephoto',
    macro: 'Macro',
    zoom: 'Zoom'
  },
  [PROMPT_TYPE.color_tone]: {
    none: 'None',
    warm: 'Warm',
    cool: 'Cool',
    neutral: 'Neutral',
    high_saturation: 'High saturation',
    low_saturation: 'Low saturation',
    monochrome: 'Monochrome',
    complementary: 'Complementary',
    analogous: 'Analogous'
  },
  [PROMPT_TYPE.lighting]: {
    none: 'None',
    natural: 'Natural light',
    soft: 'Soft',
    hard: 'Hard light',
    backlight: 'Backlight',
    side_light: 'Side light',
    rim_light: 'Rim light',
    dramatic: 'Dramatic light',
    golden_hour: 'Golden hour'
  },
  [PROMPT_TYPE.exposure_blur]: {
    none: 'None',
    long_exposure: 'Long exposure',
    multiple_exposure: 'Multiple exposure',
    macro: 'Macro photography',
    tilt_shift: 'Tilt-shift',
    high_speed: 'High-speed freeze',
    shallow_dof: 'Shallow depth of field',
    reflection: 'Reflection/mirror',
    silhouette: 'Silhouette'
  },
  [PROMPT_TYPE.camera_movement]: {
    none: 'None',
    fixed: 'Fixed camera',
    follow: 'Follow',
    orbit: 'Orbit',
    zoom_in: 'Zoom in',
    zoom_out: 'Zoom out',
    pan_left: 'Pan left',
    pan_right: 'Pan right',
    tilt_up: 'Tilt up',
    tilt_down: 'Tilt down',
    dolly_in: 'Move shot earlier',
    dolly_out: 'Dolly back'
  },
  [PROMPT_TYPE.shooting_technique]: {
    none: 'None',
    hitchcock_zoom: 'Hitchcock zoom',
    time_lapse: 'Time-lapse',
    quick_push: 'Fast push',
    quick_pull: 'Fast pull',
    whip_pan: 'Whip pan',
    bullet_time: 'Bullet time',
    fpv: 'FPV fly-through',
    macro: 'Macro close-up',
    first_person: 'First person',
    slow_motion: 'Slow motion',
    probe: 'Probe lens',
    dutch_roll: 'Dutch rotate'
  }
}

export function legacyLabelForKey(promptType: string, key: string): string | undefined {
  return LEGACY_LABEL_BY_PROMPT_TYPE[promptType]?.[key]
}
