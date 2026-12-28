import type { ReactNode } from 'react'
import { DeleteOutlined } from '@ant-design/icons'
import type { AssistantSessionPickerProps } from '@/components/assistant/AssistantSessionPanel'
import type { StudioCanvasDropdownItem } from './StudioCanvasDropdownMenu'

export const ASSISTANT_HISTORY_MORE_KEY = '__assistant_more_sessions__'

/** Shared history rendering for conversation and node shells; paging never changes the selected session. */
export function studioAssistantHistoryItems(picker: AssistantSessionPickerProps, icon: ReactNode,
  additionalItems: StudioCanvasDropdownItem[] = []): StudioCanvasDropdownItem[] {
  const items: StudioCanvasDropdownItem[] = [
    ...picker.options.map(item => ({ key: item.value, label: item.label, icon, disabled: picker.disabled,
      action: picker.onDelete ? { label: `Delete chat: ${item.label}`, icon: <DeleteOutlined />, disabled: picker.disabled || picker.deleteDisabled,
        onClick: () => picker.onDelete?.(item.value) } : undefined })),
    ...additionalItems,
  ]
  if (picker.hasMore && picker.onLoadMore) items.push({
    key: ASSISTANT_HISTORY_MORE_KEY,
    label: picker.loading ? 'Loading…' : picker.error ? 'Retry loading earlier chats' : 'Load earlier chats',
    description: picker.error ? 'Failed to load chat history, please retry.' : undefined,
    icon,
    disabled: picker.disabled,
    keepOpenOnSelect: true,
  })
  return items
}
