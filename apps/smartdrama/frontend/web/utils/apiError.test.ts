import { describe, expect, it } from 'vitest'
import { ApiBusinessError, apiErrorMessage } from './apiError'
import { canvasErrorMessage } from './canvas/canvasErrorMessage'

describe('user-facing request errors', () => {
  it('rewrites the legacy timestamp error and keeps the payload and code', () => {
    const payload = { code: 400, msg: 'timestamp instructions must use integer seconds' }
    const error = new ApiBusinessError(payload)

    expect(error.message).toBe('Prompt timestamps must be whole seconds')
    expect(error.msg).toBe(error.message)
    expect(error.code).toBe(400)
    expect(error.payload).toBe(payload)
  })

  it('uses the fallback for technical errors and keeps business messages', () => {
    expect(apiErrorMessage(new Error('Network Error'), '画布加载失败')).toBe('画布加载失败')
    expect(apiErrorMessage('unknown transport error', 'Error')).toBe('Request failed')
    expect(apiErrorMessage({ msg: 'Insufficient balance' })).toBe('Insufficient balance')
    expect(apiErrorMessage({ msg: 'Error', response: { data: { msg: 'SRT 字幕格式有误' } } })).toBe('SRT 字幕格式有误')
  })
  it('canvas keeps the validation reason and field, and drops raw upstream reasons', () => {
    const rejected = { msg: '参数校验失败', data: { reason: 'Unhandled upstream error', field: 'duration' } }
    expect(canvasErrorMessage(rejected)).toBe('参数校验失败; Field: duration')
    rejected.data.reason = '视频时长超出范围'
    expect(canvasErrorMessage(rejected)).toBe('参数校验失败; 视频时长超出范围; Field: duration')
  })
})
