import { describe, it, expect } from 'vitest'
import { isBeamTransportError, type BeamJobStatus } from '../src/server/discoveryBeamClient'

// The worker serializes `error: null` on every healthy status response.
const healthy = { job_id: 'j1', status: 'running', pages_discovered: 4, pages_completed: 2, error: null } as unknown as BeamJobStatus

describe('isBeamTransportError', () => {
  it('does not treat a healthy status carrying error:null as a failure', () => {
    expect(isBeamTransportError(healthy)).toBe(false)
  })
  it('does not treat a failed job (has job_id and an error message) as a transport failure', () => {
    expect(isBeamTransportError({ ...healthy, status: 'error', error: 'boom' } as unknown as BeamJobStatus)).toBe(false)
  })
  it('treats the client-side failure shapes as transport errors', () => {
    expect(isBeamTransportError({ error: 'BEAM_502' })).toBe(true)
    expect(isBeamTransportError({ error: 'BEAM_UNREACHABLE: x' })).toBe(true)
  })
})
