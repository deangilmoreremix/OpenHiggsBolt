'use client'

import { Modal } from 'antd'

const DUBBING_GENERATION_CONFIRM_CONTENT = 'Check whether this shot video already has voice-over!'

/** 配音生成的统一前置确认，onOk 返回 Promise 时由 Ant Design 自动维持确认按钮 loading。 */
export function confirmDubbingGeneration(
  onConfirm: () => void | Promise<void>,
  options?: { useRecording?: boolean }
): void {
  Modal.confirm({
    title: options?.useRecording ? 'Start lip sync' : 'Confirm voice-over',
    content: options?.useRecording
      ? 'Lip sync this shot with the uploaded recording.'
      : DUBBING_GENERATION_CONFIRM_CONTENT,
    okText: 'OK',
    cancelText: 'Cancel',
    onOk: onConfirm
  })
}
