import { describe, expect, it } from 'vitest'
import { frontendApiHost, selectInstance, signInHref } from './clerkAuth'

const instance = { publishableKey: 'pk_test_x', signInUrl: 'https://one.example/sign-in', upgradeUrl: '', origins: ['https://studio.one.example'] }

describe('clerk sign-in', () => {
  it('picks the instance by the address the app is served from', () => {
    expect(selectInstance([instance], 'https://studio.one.example')).toBe(instance)
    expect(selectInstance([instance], 'https://elsewhere.example')).toBeUndefined()
  })

  it('sends the return address to the sign-in page', () => {
    expect(signInHref('https://one.example/sign-in', 'https://studio.one.example/create?a=1'))
      .toBe('https://one.example/sign-in?redirect_url=https%3A%2F%2Fstudio.one.example%2Fcreate%3Fa%3D1')
  })

  it('reads the Clerk host from a publishable key', () => {
    expect(frontendApiHost(`pk_live_${btoa('clerk.one.example$')}`)).toBe('clerk.one.example')
  })
})
