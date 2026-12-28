'use client'

import { AssistantRunBudgetEditor } from '@/components/assistant/AssistantRunBudgetEditor'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'
import type { AssistantRunBudgetInput, AssistantRunBudgetPolicy, AssistantRunBudgetScope } from '@/types/assistant-budget'

/** Compatibility entry; all assistant hosts share budget drafts and validation. */
export function StudioCanvasAssistantBudget(props: {
  renewal?: boolean; settings?: boolean
  scope: AssistantRunBudgetScope; policy?: AssistantRunBudgetPolicy; preferredMode?: 'MANUAL' | 'AUTO'; quoteUpperBound?: string
  disabled: boolean; onSubmit: (input: AssistantRunBudgetInput) => Promise<unknown>; onCancel?: () => void
}) {
  return <AssistantRunBudgetEditor {...props} submitLabel={props.renewal ? 'Update fee confirmation' : props.settings ? 'Save generation budget' : props.policy ? 'Confirm authorization change' : 'Confirm quota and continue'}
    renderDisabledHint={(control, reason) => reason ? <StudioCanvasTooltip title={reason}>{control}</StudioCanvasTooltip> : control} />
}
