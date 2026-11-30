---
name: Bring Your Own API Keys
area: platform
status: live
added: 2026-06-08
pr: TBD
route: First-login key popup; Settings
code:
  - components/ApiKeyModal.js
  - src/lib/keys.js
  - src/lib/muapiKeyCrypto.ts
  - src/lib/openaiKeyServer.ts
  - app/api/auth
---

## What it does
Users supply their own MuAPI key (and optionally an OpenAI key) for generation. The studio shell shows a first-login popup when no key is on the device or saved to the account, and keys can be saved to and removed from the account. TBD: confirm how saved keys are encrypted.

## Where in the app
First-login popup and Settings in the studio shell.

## Depends on
`/api/auth/muapi-key`, `/api/auth/openai-key`, `/api/auth/whoami`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
