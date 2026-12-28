# Sign-in through your apps' Clerk

With this on, the studio has no login page of its own. A visitor who is already signed in to one of your
apps arrives signed in; anyone else is sent to that app's sign-in page with a `redirect_url` back.
The admin console login (`/login` on the admin port) is separate and unchanged.

## Domain requirement

A Clerk production session is shared only across the instance's own domain and its subdomains. The studio's
**web address** must therefore be one of them. A `*.app.beam.cloud` (or any other foreign) address will never
receive the session.

| App | Clerk issuer | Serve the studio on, for example |
| --- | --- | --- |
| SmartVideo (smartvid.app) | `https://clerk.smartvid.app` | `https://studio.smartvid.app` |
| OpenHiggsBolt (go.smartvid.app) | `https://clerk.go.smartvid.app` | `https://studio.go.smartvid.app` |

Confirm each issuer in the Clerk dashboard. Point the domain at your hosting, or put a reverse proxy on that
domain in front of it. To serve both apps, point both addresses at the same studio; it chooses the Clerk
instance from the address. An address listed in no instance cannot sign in. The studio needs HTTPS.

Development instances (`*.clerk.accounts.dev`) do not share sessions with another domain the same way, so test
the menu link on production domains.

## Settings

Set these on the server (Docker: `deploy/docker/.env`, then restart).

| Variable | Meaning |
| --- | --- |
| `AID_CLERK_ENABLED` | `true` to turn this on. Default `false`. |
| `AID_CLERK_INSTANCES` | JSON array, one object per Clerk instance (below). |
| `AID_CLERK_SESSION_MAX_MINUTES` | Longest studio session before Clerk and paid access are checked again. Default 60, minimum 5. |

```
AID_CLERK_INSTANCES='[{"issuer":"https://clerk.smartvid.app","publishableKey":"pk_live_...","secretKey":"sk_live_...","signInUrl":"https://smartvid.app/signin","upgradeUrl":"https://smartvid.app/","origins":["https://studio.smartvid.app"]},{"issuer":"https://clerk.go.smartvid.app","publishableKey":"pk_live_...","signInUrl":"https://go.smartvid.app/sign-in","origins":["https://studio.go.smartvid.app"],"paidRule":"any-signed-in"}]'
```

| Field | Required | Meaning |
| --- | --- | --- |
| `issuer` | yes | Clerk Frontend API URL. Keys are read from `<issuer>/.well-known/jwks.json`. |
| `publishableKey` | yes | The instance's publishable key. |
| `signInUrl` | yes | Where signed-out visitors go. |
| `origins` | yes | Studio web address(es) for this instance, no path. Also the only accepted `azp` values. |
| `paidRule` | no | `feature` (default) or `any-signed-in`. |
| `paidFeature` | no | Default `smartvideo_full_access`. |
| `secretKey` | no | Needed to honour `legacy_access` buyers. Kept on the server. |
| `upgradeUrl` | no | Link shown to users without access. |

If the JSON is invalid, nobody can sign in (the server log says why) and the old login endpoints stay closed.

### Paid access

- `feature` is SmartVideo's rule: the Clerk Billing feature in the session token, or
  `publicMetadata.legacy_access === true`. Without `secretKey`, legacy buyers are refused. A failed lookup refuses.
- `any-signed-in` is OpenHiggsBolt's base access, which every signed-in user has. OpenHiggsBolt's separately sold
  products are recorded in its own database and are **not** checked here.

### Return after sign-in

The studio adds `?redirect_url=<studio page>` to `signInUrl`. Clerk's `<SignIn>` component follows it
(OpenHiggsBolt's `/sign-in` uses it). SmartVideo's custom `/signin` page currently always goes to `/image`, so its
users are not brought back until that page honours `redirect_url`, or `signInUrl` points at a page that does.

## Menu link

Add a normal link in each app to its studio address, for example `https://studio.smartvid.app/`.

## Behaviour

- Accounts are created on first sign-in, keyed by issuer and Clerk user id. Nothing is matched by email or phone:
  accounts that existed before are not linked, and the same person in two Clerk instances has two studio accounts.
  Sign-up bonus credits and invite codes are not applied.
- Closed while enabled: `/auth/login`, `/auth/sendCode`, `/auth/resetPassword`, `/auth/bind`, `/auth/unbind`,
  `/auth/cancel`, `/auth/wechat/**`, `/register`, and the password set/change and rebind endpoints.
- Signing out in the studio also signs out of Clerk, and so of the apps on that instance. Signing out in an app
  signs the studio out while it is open; a session already issued ends within the maximum session time.
- The admin console's `/login` still accepts any account that has a password, including creator accounts made
  before this was turned on. Disable those accounts if that matters. Clerk-created accounts have no usable password.
