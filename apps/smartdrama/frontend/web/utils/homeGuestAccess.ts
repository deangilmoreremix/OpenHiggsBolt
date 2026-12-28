export const HOME_GUEST_LOGIN_REDIRECT = '/'
export const HOME_GUEST_LOGIN_MESSAGE_KEY = 'home-guest-login-required'

export function formatHomeGuestLoginMessage(actionName?: string): string {
  const action = String(actionName || '').trim()
  return action ? `Sign in first to ${action}` : 'Sign in to use this feature'
}
