# Studio side menu Implementation Plan

**Goal:** side menu plus full-screen studio mode in the signed-in shell.
**Spec:** ../specs/2026-12-28-studio-side-menu-design.md

## Review Focus
Blocked storage; typing Shift+F in a prompt; a modal open during Shift+F; phone with a saved narrow menu; landing demo embed.

- [ ] Task 1: `components/studioFocus.js` — `useStudioFocus(tab, enabled) -> {focusRoute, hidden, toggle}`; storage `sv:studioFocus` = `off` shows the menu. Test first.
- [ ] Task 2: `components/StudioSidebar.jsx` — props `activeTab, onSelect, showLibrary, academyActive, mobileOpen, onCloseMobile`; storage `sv:sidebar` = `{wide, collapsed}`; items keep `data-tab`. Test first.
- [ ] Task 3: wire both into `components/StandaloneShell.js`; remove the header tab row.
- [ ] Task 4: update `e2e/`, `tests/studio-menu-groups.vitest.test.ts`, add `docs/features/studio/side-menu.md`; build, screenshots.
