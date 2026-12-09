/**
 * Production Clerk sign-in helper for Playwright E2E tests.
 *
 * @clerk/testing/playwright's `clerkSetup()` and `setupClerkTestingToken()`
 * throw when the secret key belongs to a production instance — testing tokens
 * are dev-only. Production authentication uses the standard Backend API
 * `signInTokens.createSignInToken()` (not a testing endpoint), which works on
 * both dev and production instances.
 *
 * Flow:
 *  1. Look up the user by email via the Clerk Backend API (`users.getUserList`)
 *  2. Create a sign-in ticket (`signInTokens.createSignInToken`)
 *  3. Inject it into the page via `window.Clerk.client.signIn.create({ strategy: 'ticket', ticket })`
 *  4. Wait for `window.Clerk.user` to be non-null
 *
 * The `CLERK_SECRET_KEY` must be injected at runtime (CI/secrets), never committed.
 */
import { createClerkClient } from "@clerk/backend";
import { type Page } from "@playwright/test";

export async function signInProduction(page: Page, emailAddress: string): Promise<void> {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) {
    throw new Error("CLERK_SECRET_KEY is required for production Clerk sign-in");
  }

  const clerk = createClerkClient({ secretKey });

  const users = await clerk.users.getUserList({ emailAddress: [emailAddress] });
  if (!users.data.length) {
    throw new Error(`No Clerk user found for email: ${emailAddress}`);
  }

  const signInToken = await clerk.signInTokens.createSignInToken({
    userId: users.data[0].id,
    expiresInSeconds: 300,
  });

  await page.evaluate((token: string) => {
    return (window as any).Clerk.client.signIn.create({
      strategy: "ticket",
      ticket: token,
    });
  }, signInToken.token);

  await page.waitForFunction(() => (window as any).Clerk?.user !== null, {
    timeout: 30_000,
  });
}
