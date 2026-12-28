import { sanitizeLoginRedirect } from '~/utils/authRequiredPath'
import { goToSignIn } from '~/utils/clerkAuth'

/** There is no local sign-in form: send the visitor to the main app's Clerk sign-in. */
export function requestSignIn(options?: { redirect?: string | null }) {
  goToSignIn(options?.redirect ? sanitizeLoginRedirect(options.redirect) : null)
}
