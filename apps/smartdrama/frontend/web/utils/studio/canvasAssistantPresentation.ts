import type { AssistantSessionSnapshot } from '@/types/assistant-api'

const TERMINAL = new Set(['COMPLETED', 'SUCCEEDED', 'FAILED', 'STOPPED', 'CANCELLED'])
const ACTIVE_STEP = new Set(['PREPARING', 'READY', 'SUBMITTING', 'INFLIGHT', 'RUNNING', 'WAITING_TASK', 'WAITING_SKILL'])

/** 只投影服务端真实状态，不构造模型思考内容或已完成操作。 */
export function canvasAssistantActivity(snapshot: AssistantSessionSnapshot) {
  const run = snapshot.activeRun
  if (!run) return null
  if (run.stopRequested && !TERMINAL.has(run.status)) return { kind: 'notice', label: 'Stopping later steps', detail: 'Accepted task still verifying.' }
  if (run.status === 'PLANNING') return { kind: 'thinking', label: 'Thinking…', detail: 'The assistant is understanding your request.' }
  if (run.status === 'RUNNING') {
    const step = snapshot.steps.find((item) => ACTIVE_STEP.has(item.status))
    if (step?.stepKind === 'MAIN_AGENT' || step?.operationKind === 'ASSISTANT_DECISION') {
      const task = snapshot.tasks.find((item) => item.stepId === step.stepId || item.taskId === step.mediaTaskId)
      if (task?.status === 'QUEUED' || task?.status === 'PENDING') return { kind: 'working', label: 'Assistant queued…', detail: 'Accepted; reply continues when it starts.' }
      return { kind: 'thinking', label: 'Thinking…', detail: 'Assistant is preparing a reply.' }
    }
    return { kind: 'working', label: run.hasActiveTasks ? 'Generating…' : 'Processing…', detail: 'Progress updates with task status.' }
  }
  if (run.status === 'READY') return { kind: 'working', label: 'Getting ready…', detail: 'Waiting for authorized task to start.' }
  if (run.status === 'WAITING_INPUT') return { kind: 'notice', label: 'A bit more info needed', detail: 'Answer below to continue.' }
  if (run.status === 'WAITING_APPROVAL') return { kind: 'notice', label: 'Waiting for you to confirm', detail: snapshot.plan?.status === 'PROPOSED' ? 'Check the plan below and confirm.' : 'Check fee and scope below and confirm.' }
  if (run.status === 'STOPPING') return { kind: 'notice', label: 'Stopping later steps', detail: 'Accepted task still verifying.' }
  if (run.status === 'PAUSING' || run.status === 'RECONCILING') return { kind: 'notice', label: 'Verifying task result', detail: 'Result and fee of accepted action pending.' }
  if (run.status === 'PAUSED') return { kind: 'notice', label: 'Chat paused', detail: 'Add requirements or continue.' }
  if (run.status === 'FAILED') return { kind: 'error', label: 'This round didn\'t finish', detail: snapshot.steps.find((item) => item.status === 'FAILED' && item.safeMessage)?.safeMessage || 'See the reason in the log, or adjust and resend.' }
  if (run.status === 'STOPPED' || run.status === 'CANCELLED') return { kind: 'notice', label: 'Later steps stopped', detail: 'Accepted tasks and fees follow actual results.' }
  return null
}
