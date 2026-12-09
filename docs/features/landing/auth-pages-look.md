---
name: Sign-in, sign-up, password reset and signed-out pages look
area: landing
status: live
added: 2026-12-09
pr: deangilmoreremix/OpenHiggsBolt#TBD
route: /sign-in, /sign-up, /forgot-password, /signed-out
code:
  - components/auth/AuthShell.tsx
  - app/sign-in/[[...rest]]/page.js
  - app/sign-up/[[...rest]]/page.js
  - app/forgot-password/[[...rest]]/page.js
  - app/signed-out/page.js
---

## What it does
The account pages share one branded look: the homepage video wall of our personalized business videos (blurred and dimmed) behind the form, a slow cyan and violet glow, the animated SmartVideo GO logo and a short tagline above a glass card with a glowing border. Signing out now lands on a "You're signed out" page with "Sign back in" and "Back to home".

## Where in the app
Sign in, Create account, Forgot password, and the page shown after Sign out (studio menu or the landing header).

## Depends on
Clerk (`SignIn`, `SignUp`; the card styling is `authCardAppearance` in `AuthShell.tsx`, layered on the root `ClerkProvider` look in `app/layout.js`). Video files `public/landing/hero-bg*.mp4` and `hero-bg-poster.jpg`, logo `public/brand/logo-header.mp4`/`.png`. The wall loads after the page and the form (`components/landing/useHeroVideoReady.js`); reduced motion gets the poster and the still logo.

## How to test
`npx vitest run components/auth`; `tests/auth-pages.test.js` and `e2e/auth.spec.ts` against a running app. Open each route on desktop and phone, with and without reduced motion.
