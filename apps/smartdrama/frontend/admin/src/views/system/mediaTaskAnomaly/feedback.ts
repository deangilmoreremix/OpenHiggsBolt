export interface MutationFeedback {
  type: 'success' | 'info' | 'warning';
  message: string;
  completed: boolean;
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}

/** HTTP success alone does not confirm the requested media terminal state. */
export function failureConfirmationFeedback(response: unknown): MutationFeedback {
  const data = record(record(response).data);
  const result = record(data.result);
  if (result.terminal === true && result.taskStatus === 'FAILED') {
    const pending = record(data.anomaly).compensationPending;
    return pending === true || pending === 1
      ? { type: 'warning', message: 'The task is confirmed failed; accounting compensation is still in progress, see details', completed: true }
      : { type: 'success', message: 'Task confirmed failed', completed: true };
  }
  if (result.terminal === true && result.taskStatus === 'SUCCEEDED')
    return { type: 'info', message: 'The task succeeded; not changed to failed', completed: false };
  if (result.terminal === true && result.taskStatus === 'CANCELLED')
    return { type: 'info', message: 'The task was cancelled; see the current result', completed: false };
  const detail = typeof result.message === 'string' ? result.message.trim() : '';
  return {
    type: 'warning',
    message: detail ? `Failure not confirmed: ${detail}` : 'No confirmed-failure result obtained; see task details',
    completed: false
  };
}
