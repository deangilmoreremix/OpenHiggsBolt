/** Where this app keeps the pure audio DSP the analysis library uses. (remix-new-editor has its own copy pointing at its editor's audio code.) */
export { integratedLoudnessFromSamples } from '../audioDsp/loudness'
export { detectSilentSpans, rmsEnvelope } from '../audioDsp/silence'
export type { SilenceParams, SilenceSpan } from '../audioDsp/silence'
