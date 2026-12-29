import { beforeEach, describe, expect, it, vi } from 'vitest'

const goToSignIn = vi.hoisted(() => vi.fn())
vi.mock('~/utils/clerkAuth', () => ({ goToSignIn }))

import { requestSignIn } from './signIn'

describe('requestSignIn', () => {
  beforeEach(() => goToSignIn.mockClear())

  it('goes to Clerk, never a local form', () => {
    requestSignIn()
    expect(goToSignIn).toHaveBeenLastCalledWith(null)
    requestSignIn({ redirect: '/works' })
    expect(goToSignIn).toHaveBeenLastCalledWith('/works')
  })

  it('does not pass through an off-site return address', () => {
    requestSignIn({ redirect: '//evil.example' })
    expect(goToSignIn).toHaveBeenLastCalledWith('/')
  })
})
