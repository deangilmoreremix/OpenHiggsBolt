# Sign-in through your apps' Clerk

The studio has no login page of its own: Clerk is the only way a user signs in, and every user account is tied
to a Clerk login. A visitor who is already signed in to one of your apps arrives signed in; anyone else is
sent to that app's sign-in page with a `redirect_url` back. Until `AID_CLERK_INSTANCES` is set, the studio
shows "Sign-in is not set up" and nobody can sign in. There is no password fallback.
The admin console login (`/login` on the admin port) is separate.

## Inside the SmartVideo apps (current set-up)

Both apps show the studio in their AI Micro Drama page: the web app is exported under `/smartdrama-app`
(`scripts/build-smartdrama-app.mjs`), framed from the app's own address, and calls the Beam Pod directly. The `origins`
in `AID_CLERK_INSTANCES` are therefore the apps' own, `https://smartvid.app` and `https://go.smartvid.app`; no
studio subdomain or Clerk subdomain allowlist is needed. Keep a previous subdomain origin listed too while the
standalone address should still work. Signing out and account deletion are hidden when framed.

## Domain requirement (standalone address only)

A Clerk production session is shared only across the instance's own domain and its subdomains. The studio's
**web address** must therefore be one of them. A `*.app.beam.cloud` (or any other foreign) address will never
receive the session.

| App | Clerk issuer | Serve the studio on, for example |
| --- | --- | --- |
| SmartVideo (smartvid.app) | `https://clerk.smartvid.app` | `https://smartdrama.smartvid.app` |
| OpenHiggsBolt (go.smartvid.app) | `https://clerk.go.smartvid.app` | `https://microdrama.go.smartvid.app` |

Confirm each issuer in the Clerk dashboard. Point the domain at your hosting, or put a reverse proxy on that
domain in front of it. To serve both apps, point both addresses at the same studio; it chooses the Clerk
instance from the address. An address listed in no instance cannot sign in. The studio needs HTTPS.

Development instances (`*.clerk.accounts.dev`) do not share sessions with another domain the same way, so test
the menu link on production domains.

## Colors

The studio wears each app's colors and button shapes, picked by its address before first paint:
`smartdrama.smartvid.app` is SmartVideo, every other address is OpenHiggsBolt. Add more SmartVideo hostnames with
`NEXT_PUBLIC_SMARTVID_HOSTS` (comma separated, read when the web app is built). The values are in
`frontend/web/config/brand.ts` and `frontend/web/assets/css/brand.css`.

## Settings

Set these on the server (Docker: `deploy/docker/.env`, then restart).

| Variable | Meaning |
| --- | --- |
| `AID_CLERK_ENABLED` | Default `true`. `false` closes user sign-in altogether; it does not bring back passwords. |
| `AID_CLERK_INSTANCES` | JSON array, one object per Clerk instance (below). |
| `AID_CLERK_SESSION_MAX_MINUTES` | Longest studio session before Clerk and paid access are checked again. Default 60, minimum 5. |

```
AID_CLERK_INSTANCES='[{"issuer":"https://clerk.smartvid.app","publishableKey":"pk_live_...","secretKey":"sk_live_...","signInUrl":"https://smartvid.app/signin","upgradeUrl":"https://smartvid.app/","origins":["https://smartdrama.smartvid.app"]},{"issuer":"https://clerk.go.smartvid.app","publishableKey":"pk_live_...","signInUrl":"https://go.smartvid.app/sign-in","origins":["https://microdrama.go.smartvid.app"],"paidRule":"any-signed-in"}]'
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
| `muapiKeyUrl` | no | Where this site returns the signed-in user's own MuAPI key. Built in for the two issuers above. |

### MuAPI key from the site

At sign-in, on each load and when the window regains focus, the server reads the user's key from `muapiKeyUrl`
with their Clerk session token. That key replaces any key typed here, and is removed when the site no longer has
it. A failed lookup keeps the stored copy. The key screen here is only for users whose site has no key.

If the JSON is missing or invalid, nobody can sign in (the server log says why) and the old login endpoints stay closed.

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

Add a normal link in each app to its studio address, for example `https://smartdrama.smartvid.app/`.

## Behaviour

- Accounts are created on first sign-in, keyed by issuer and Clerk user id. Nothing is matched by email or phone:
  accounts that existed before are not linked, and the same person in two Clerk instances has two studio accounts.
  Sign-up bonus credits and invite codes are not applied.
- Always closed: `/auth/login`, `/auth/sendCode`, `/auth/resetPassword`, `/auth/bind`, `/auth/unbind`,
  `/auth/cancel`, `/auth/wechat/**`, `/register`, and the password set/change and rebind endpoints.
- `/login`, `/register` and `/forgot-password` in the web app only redirect. Password, phone/email, WeChat and
  delete-account settings are gone; those belong to Clerk. Invite links no longer apply an invite code.
- A user's MuAPI key can only be saved on an account that signed in through Clerk.
- Signing out in the studio also signs out of Clerk, and so of the apps on that instance. Signing out in an app
  signs the studio out while it is open; a session already issued ends within the maximum session time.
- The admin console's `/login` accepts only administrators: the super admin or an account with a role other
  than the default creator role. Creator accounts are refused even with a valid password.
