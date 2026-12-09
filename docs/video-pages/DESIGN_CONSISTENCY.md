# Video Pages: design consistency audit

Goal: every Video Pages enhancement looks and feels like the app that was already there. The baseline is the app before the enhancements (`origin/main`): the picker and My pages modals, the editor chrome (Design, Personal links, Leads, Analytics) and the public page templates.

## Baseline (what "native" means here)

| Part | Baseline rule |
|---|---|
| Studio class strings | `src/apps/video-pages/ui.ts`: `panel`, `card`, `label`, `input`, `primary`, `ghost`, `danger`, `chip`, `error`, `ok`, `tab`, `pill` |
| Panel heading | `text-sm font-extrabold uppercase tracking-wide text-white` (the Leads and Heat maps headings, the "Where leads go" summary) |
| Sub heading | `ui.label` (11px, bold, uppercase, wide tracking, 40% white) |
| Helper text | `text-xs text-white/40`, 11px for notes under a field |
| Notes | `ui.ok` (green), `ui.error` (red); amber text for cautions |
| Colour | the app's primary (cyan) through `text-primary` / `bg-primary`; no other palette |
| Public page tokens | `--pk-accent`, `--pk-bg`, `--pk-text`, `--pk-muted`, `--pk-card`, `--pk-line`, `--pk-radius`, `--pk-hfont`, `--pk-on-accent`; 44px controls, 16px inputs, `.pk-btn`, `.pk-h2`, `.pk-lede` |

## Audit and fixes

| Surface | Deviation found | Fix |
|---|---|---|
| Design tab, section headers | Five stacked panels with three different headers: "Rewrite with AI" in cyan, "Business profile" in plain white with a chevron, four native-marker uppercase summaries. Different spacing under each. | One `Disclosure` component and one header style (`ui.summary`: chevron, uppercase heading, muted hint). Rewrite with AI and Business profile keep their buttons (same tests and flows) but use the same header classes. Sections sit in one tight stack. |
| Design tab, recovery banner | One-off amber box classes | `ui.warn` (new, next to `ui.error` and `ui.ok`) |
| Business profile panel | "Applied" message in bold cyan text, red-300 text, inconsistent spacing | `ui.ok`, red-400 like the rest of the app, same spacing |
| Quality check, Publish settings, Version history, Saved sections | Content started flush under the header; hard-coded `#22d3ee` links | Spacing from `Disclosure`; `text-primary` |
| Publish settings | Said "Customers tab" (the app calls it Personal links) | "Personal links tab" |
| Leads, "Form and scoring" and "Where leads go" | `text-white/30` helper text (too faint), native summary marker | 50% white, same `Disclosure` header |
| Insights, funnel chart | Bars drawn as empty cyan outlines, labels cut off at 480 wide, text tiny on phones | Filled bars in the primary colour, wider canvas, scrolls sideways instead of shrinking below readable size |
| Insights, retention chart, Campaign progress bars | Hard-coded `#22d3ee` | `text-primary` / `bg-primary` |
| Campaign, Business profile, Form and scoring | `text-red-300` for errors (baseline uses red-400) | red-400 |
| Picker, "Page type" filter | Stretched across the whole toolbar line, unlike the pill filters | Sits inline with search and the pills |
| Create from website | Review column hugged the left edge of the modal | Centred in the modal |
| Public, packages | Hard-coded grey border and 16px radius; price in body colour; title ignored the design's heading font | `--pk-line`, `--pk-radius`, `--pk-hfont`, price in `--pk-accent`, terms in `--pk-muted` |
| Public, calculator and proposal | Small native-looking inputs (30px, 14px text, grey border); fixed green "done" box; fixed `#b91c1c` errors (poor contrast on dark designs) | Inputs match `.pk-field` (44px, 16px text, `--pk-line`, `--pk-bg`, `--pk-text`); done box from the accent; errors mixed from the design's text colour so they pass on light and dark designs |
| Public, chapters, speed, hotspots, questions | 26 to 36px touch targets | 44px, same as `.pk-btn` |

Left as it was on purpose: the Personal links tab keeps both the campaign table and the contacts list (they answer different questions and the specs use both); checkboxes and radios are the browser defaults, as in the baseline Rewrite with AI panel.

## Screenshots

`docs/marketing/video-pages/screenshots/design/<surface>-before|after-<width>.png`, widths 1500, 768 and 390. Surfaces: `my-pages-list`, `picker`, `create-from-website`, `editor-design`, `editor-panels-open`, `tab-personal-links`, `tab-leads`, `tab-analytics`, and `public-Dsn<design>` (packages, calculator, proposal and cues on `puck-starter`, `puck-neon`, `puck-pa-bistro`, `puck-poster`). Captured with `scripts/e2e-video-pages/design-shots.cjs` and `design-public.cjs` against the stand-in backend; "before" is the branch head before this change.
