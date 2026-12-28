import type { AssistantCapabilities, AssistantModule } from '~/types/assistant-api'

const unavailable = 'The assistant is unavailable, please try again later.'
const executionUnavailable = 'The creative service is unavailable.'
const safeReasons = new Map([
  ['MODULE_AGENT_UNAVAILABLE', 'This assistant isn\'t bound or available.'],
  ['MODULE_EXECUTOR_UNAVAILABLE', 'This assistant\'s execution isn\'t available.'],
  ['SPATIAL_ENGINE_UNAVAILABLE', 'Spatial previz engine not connected yet.']
])

/** Module readiness comes from the server; never infer it from another module's summary. */
export function assistantCapabilitiesForModule(value: AssistantCapabilities, moduleCode: AssistantModule): AssistantCapabilities {
  // MAIN has a separate deployment lifecycle. Keep its existing contract until it
  // advertises the new list; Canvas must always provide explicit module readiness.
  if (value.transport === 'MAIN' && value.moduleCapabilities === undefined) return value
  const candidates = Array.isArray(value.moduleCapabilities)
    ? value.moduleCapabilities.filter(item => item?.moduleCode === moduleCode) : []
  const selected = candidates.length === 1 && value.modules.includes(moduleCode) ? candidates[0] : undefined
  const operationPolicyReady = moduleCode !== 'SPATIAL_PREVIS'
    || selected?.operationMode === 'GUIDANCE_ONLY' && selected.engineAvailable === false
  const planningAvailable = operationPolicyReady && selected?.planningAvailable === true
  const executionAvailable = planningAvailable && selected?.executionAvailable === true
  return {
    ...value,
    planningAvailable,
    executionAvailable,
    planningUnavailableReason: planningAvailable ? undefined : safeReasons.get(selected?.planningUnavailableReasonCode || '') || unavailable,
    executionUnavailableReason: executionAvailable ? undefined : safeReasons.get(selected?.executionUnavailableReasonCode || '')
      || (!planningAvailable ? safeReasons.get(selected?.planningUnavailableReasonCode || '') : undefined) || executionUnavailable
  }
}
