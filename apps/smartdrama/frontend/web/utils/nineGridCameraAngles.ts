/** 九宫格默认机位提示词（与接口文档示例一致，格1~格9 对应 3×3 从左到右、从上到下） */
export const DEFAULT_NINE_GRID_ANGLE_PROMPTS: readonly string[] = [
  'Front eye level, half-body close shot, centered',
  'Left 30°, half-body close shot',
  'Right 30°, half-body close shot',
  'Front eye level, full-body wide shot',
  'Front eye level, head close-up',
  'High angle 45°, half body',
  'Low angle 30°, half body',
  'Back eye level, full body',
  'Side 90°, full body'
] as const

export const NINE_GRID_CELL_LABELS = [
  'Cell 1',
  'Cell 2',
  'Cell 3',
  'Cell 4',
  'Cell 5',
  'Cell 6',
  'Cell 7',
  'Cell 8',
  'Cell 9'
] as const

export function createDefaultNineGridAngles(): string[] {
  return [...DEFAULT_NINE_GRID_ANGLE_PROMPTS]
}

/**
 * 九宫格 3D 预览：球面上 9 个固定机位（yaw 绕 Y、pitch 仰角，单位度）
 * 布局：上 2、中上 2、水平 2、下 3（与固定九宫格示意图一致）
 */
export const NINE_GRID_SPHERE_CAMERA_POSITIONS: ReadonlyArray<{
  yaw: number
  pitch: number
}> = [
  { yaw: 38, pitch: 32 },
  { yaw: -38, pitch: 32 },
  { yaw: 55, pitch: 14 },
  { yaw: -55, pitch: 14 },
  { yaw: 88, pitch: 0 },
  { yaw: -88, pitch: 0 },
  { yaw: 36, pitch: -34 },
  { yaw: 0, pitch: -38 },
  { yaw: -36, pitch: -34 }
]
