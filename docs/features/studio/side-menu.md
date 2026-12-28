---
name: Studio side menu and full-screen studio mode
area: studio
status: live
added: 2026-12-28
pr: deangilmoreremix/openhiggsbolt#503
route: /studio (left side menu)
code:
  - components/StudioSidebar.jsx
  - components/studioFocus.js
  - components/StandaloneShell.js
---

## What it does
The studios are listed in a collapsible menu down the left side. Inside a studio the menu and top bar are hidden
until you click "Menu" in the top-left corner or press Shift+F; the choice is remembered. In the narrow menu, long names wrap between words and "Start here" is shortened.

## Where in the app
Any /studio page. AI Apps, Library, GO-Viral and GO AI Studio always show the menu. On a phone, open it with the menu button.

## Depends on
Nothing. Choices are kept in the browser (`sv:sidebar`, `sv:studioFocus`).

## How to test
`e2e/studio-side-menu.spec.ts`, `components/__tests__/StudioSidebar.test.jsx`, `components/__tests__/studioFocus.test.jsx`.
