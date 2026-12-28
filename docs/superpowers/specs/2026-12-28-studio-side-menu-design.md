# Studio side menu and full-screen studio mode (design, approved)

**Why:** go.smartvid.app should work like smartvid.app: every studio easy to find down the left side.

**Goals:** collapsible side menu (68px / 232px, groups fold, choices remembered); phone slide-in; full-screen
studio mode, hidden menu and top bar by default, "Menu" corner button and Shift+F.
**Non-goals:** no change to the landing page menu, the Academy page, or which studios exist.
**Anti-goals:** losing notifications or Personalize in full screen.

**Approaches:** (A) React menu in this app copying smartvid.app's behaviour (chosen: fits the codebase);
(B) port smartvid.app's DOM code (heavy adapting); (C) one shared menu (much more work, risks smartvid.app).

**Decided:** keep this app's groups and badges; Academy and Library sit at the bottom of the menu; no "Your
studios"; AI Apps, Library and GO-Viral keep the menu; the embedded landing demo never goes full screen.
