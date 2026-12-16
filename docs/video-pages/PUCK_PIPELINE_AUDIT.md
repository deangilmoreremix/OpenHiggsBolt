# Video Pages: Puck pipeline audit

Rule being checked: Video Pages stay the EXISTING Puck editor, and the pipeline

Business website -> discovery -> shared business profile -> approved info -> template recommendation -> existing Puck
components -> editable page -> preview -> save -> publish

writes discovered, APPROVED facts into real, editable Puck component props. Raw scraped HTML, scripts and CSS are never imported.

Verification level of everything below: unit and jsdom tests (vitest, `renderToString` of Puck's `Render`). Nothing here was
run in a browser, against production, the Beam worker or Supabase.

## 1. What is installed

| Item | Finding |
| --- | --- |
| Puck | `@puckeditor/core` 0.24.0 (`package.json` pins `^0.24.0`; `@page-editor/core` is an npm alias of the same version). Not upgraded. No editor framework added. No dependency added. |
| Editor | `src/apps/video-pages/LandingPagePickerModal.tsx` and `PageEditor.tsx` mount `<Puck config={puckConfig}>`. |
| Published page | `app/p/[slug]/page.tsx` -> `PublicPage.tsx` renders `<Render config={puckConfig} data={data} />` with the SAME `puckConfig` object from `src/lib/landingPages/puck/config.jsx`. So any prop the editor shows renders on the published page through the same component; the only differences are runtime ones (PageContext handlers/tracking, section visibility filtered server-side, A/B arm and per-contact variant applied to the data first). |
| Components | `puck/config.jsx` (registration, fields, defaults), `puck/components.jsx` (renderers), `puck/salesBlocks.jsx`, `puck/extensions/*.jsx` (per-design extras), `puck/slotFields.js` (video-slot fields), `puck/viewerScope.jsx` (hands viewer options to the player), `puck/visibility.jsx` (`showWhen` on every component). |
| Designs | 77 templates in `puck/designs/*.js`, ids unchanged. 75 have NavBar, 71 Hero, 69 Strip, 68 Grid, 69 QuoteCard, 58 TextBlock, 58 CtaBar, 40 Footer, 65 ContactBand, 23 FeaturesCard, 21 FaqCard, 2 PageImage. |
| Mapping code | `enhance/profilePatch.js` (`buildProposals`, `applyProposals`), `enhance/approvedView.js`, `enhance/applySiteProfile.js` (what "Create from website" runs; it used to be a private function in `LandingPagePickerModal.tsx`), `enhance/brand.js`, `enhance/createFrom.js` (only narrows a profile to one source, then the same review and mapping apply), `enhance/workerProfile.js` (`adaptWorkerProfile`), `enhance/businessProfile.js` (`normalizeDiscovery`, `approveProfile`, `publishable`). |
| Save / publish sanitizers | `templates.js` `sanitizePuck` (bounds shape and size; now also allow-lists the two new sections), `sanitizeConfig`; server `loadPublicPage` and `app/p/[slug]/page.tsx` run `sanitizeConfig` again. |

## 2. How approved data reaches a page (and what stops everything else)

1. `normalizeDiscovery(adaptWorkerProfile(...))` produces items that are all `approved: false`, with per-fact provenance.
2. The owner ticks items in `BusinessProfileReview`. `approveProfile` sets `approved`; testimonials also need `permission: 'granted'`; pictures need `rights` owned or licensed (`publishable`).
3. `approvedView(profile)` (now `enhance/approvedView.js`) nulls every unticked business field and drops every unticked item. Nothing after this step can see unapproved data.
4. `buildProposals(view, puckData, { insert })` lists field-by-field changes (old value, new value, source, warnings, blocked state). `applyProposals` writes only chosen, non-blocked, non-stale, non-manual proposals and returns `previous` for one-step undo. `defaultSelection` ticks only proposals with no warning that are not suggestions.
5. `applySiteProfile` = steps 3-4 with the default selection, then the brand kit on `root` props. The review panel (`BusinessProfilePanel`) runs the same functions for an existing page.
6. Safety of what is written: text goes through `plainText` (tags, `<script>`/`<style>` elements with their content, `{{token}}` and `[[accent]]` markers and control characters removed); links and pictures must be `https://` with no quote, bracket, space or backslash (`httpsLink`); contact links may also be `mailto:`/`tel:`; colours must be `#rrggbb`. At render time React escapes all text, and `SafeLink` / `safeImageUrl` / `cssImage` re-check every link and picture, so the data is checked twice. No `dangerouslySetInnerHTML` is used by any Puck component.

## 3. Per target kind

Legend. Mapped = approved data is written to real props before this work. Newly mapped = added by this work. "Same on published page" = the prop renders through the same component via `Render` (tested: preview and published render of the new sections are identical; designs go through the same `Render`).

| Kind | Puck component and props that receive it | Approved data written? (code) | Same on published page? | Status |
| --- | --- | --- | --- | --- |
| Hero | `Hero`: `headline`, `subhead`, `bullets`; also `NavBar.brand` | `profilePatch.js` headline from approved tagline, else an approved site headline (new), else a labelled suggestion (opt-in); subhead from approved description, else headline subtext (new); `bullets` from approved selling points (new; opt-in when it would replace existing bullets). Hero `background`, `photo`, `eyebrow`, `chip` are not touched. | Yes, `C.Hero` | Mapped; selling points and site headlines newly mapped |
| Video player | `Hero.slotVideo`, `slotImage`, `viewer*` (video slot fields) and the page's own `video_url` | NOT written, on purpose. The video is the sender's video chosen before the design; `slotVideo` would override it. Approved discovered videos are held in `profile.videos` (owned/licensed only) for the owner to pick from the library. | Yes, same `VideoPlayer` | Not mapped by design (a discovered video must never replace the sender's) |
| Headline | `Hero.headline` (see Hero), `TextBlock.title` | Hero as above. `TextBlock.title` = "About {name}" (new, labelled suggestion, opt-in). | Yes | Mapped / text-block heading newly mapped (opt-in) |
| Text block | `TextBlock`: `title`, `text` | Approved description (up to 400 characters) into the first `TextBlock.text` (new). Opt-in: it replaces the design's own wording and carries a warning, so it is not in the default selection. | Yes, `C.TextBlock` | Newly mapped (opt-in) |
| Logo | `NavBar.logo` (+ `NavBar.brand`) | Approved/primary logo asset, https only, blocked when rejected or broken; warning when rights are unreviewed. | Yes, `C.NavBar` | Mapped |
| Product cards | `FeaturesCard.items[{icon,title,text}]` when the design has a spare one; otherwise new `ProfileCards` (`role: 'products'`) `items[{image,imageAlt,title,text,meta,url,linkLabel}]` | FeaturesCard: title, description + price (existing). ProfileCards (new): price in `meta`, https `buyUrl` as the link, picture only when the product's picture is an approved owned/licensed asset (matched by `assetKey`), alt from the asset. | Yes, `FeaturesCard` / `ProfileCards` via `Render` | Mapped (cards) / newly mapped (pictures, prices, links, designs without cards) |
| Service cards | same as products, `role: 'services'` | same as products | Yes | Mapped / newly mapped for designs without cards |
| Image gallery | `PageImage.src`, `alt` (one picture each); new `ImageGallery.images[{src,alt,caption}]` for the rest | `PageImage`: approved, ranked pictures; unreviewed rights give a blocked proposal. `ImageGallery` (new): up to 8 spare owned/licensed pictures, alt = asset alt, else context, else the business name. Not mapped: `Showcase.image` and `Hero.background` (not touched, to keep the design's art direction). | Yes | Mapped (single pictures) / newly mapped (gallery) |
| Testimonials | `QuoteCard.quotes[{text,name,role}]` | Only `permission === 'granted'` quotes (`publishable`); otherwise a blocked proposal. Quote text and author only. | Yes | Mapped |
| FAQ | `FaqCard.items[{q,a}]` | Only questions read from the site (`source === 'site'`), never suggested ones. | Yes | Mapped |
| Offers | `CtaBar.text`; `Countdown.endsAt` | `CtaBar.text` from the first non-expired approved offer (expired = blocked). `Countdown.endsAt` from a dated offer when the design has a countdown (new). `CtaBar.url`/`label` (the sender's conversion button) are never written. | Yes | Mapped; countdown deadline newly mapped |
| Contact information | `Footer.text`; `Footer.links`; `ContactBand.text` | Footer line: name, phone (`cleanPhone`), site (existing). Footer links: approved social profiles and approved booking/contact links, https only, existing links kept, max 8 (new). `ContactBand.text`: address, phone, email, hours (new; opt-in because it replaces the sentence under the heading). | Yes | Mapped; footer links and contact text newly mapped |
| CTA buttons | `CtaBar`, `Hero.buttons`, `ButtonCard.buttons`, `NavBar.ctaLabel`, video button | NOT written, by design: these are the sender's conversion actions. Approved site booking/contact links appear only as Footer links. | Yes | Not mapped by design (links offered in the footer) |
| Lead form | `Hero.formFields` etc., `ContactBand.fields`, `ListBuilderForm`, `LeadGeneratorForm`, root `afterSubmit*` | NOT written: forms collect from visitors; no discovered fact belongs in them. Submission handling is unchanged. | Yes (same handlers) | Not applicable |
| Footer | `Footer.text`, `Footer.links` | See Contact information. | Yes | Mapped / links newly mapped |
| Ratings (new kind) | new `ProfileCards` `role: 'ratings'`, `items[{title,text}]` | Approved published aggregate ratings only (value and counts; label such as "4.6 out of 5 (120 reviews)", item name and source). Reviewer names and review text never leave the profile (they are not even stored: `normalizeDiscovery` drops them). | Yes | Newly mapped |
| Events (new kind) | new `ProfileCards` `role: 'events'` | Approved, not cancelled, not past events: name, date, location/description, https event link. | Yes | Newly mapped |
| Team (new kind) | new `ProfileCards` `role: 'team'` | Approved names and roles only (no photos, emails or links are kept by the profile). | Yes | Newly mapped |
| Headlines (new kind) | `Hero.headline` / `Hero.subhead` | See Hero. | Yes | Newly mapped |
| Selling points (new kind) | `Hero.bullets` | See Hero. | Yes | Newly mapped |
| Social profiles (new kind) | `Footer.links` | See Contact information. | Yes | Newly mapped |
| Brand colours and fonts | `root.accent`, `root.headingFont`, `root.bodyFont` | Hex colours only, contrast-checked (`applyBrandKitToRoot`); fonts only from the allow-list in `fontChoices.js`. | Yes | Mapped |
| Industry hints | template recommendation only (`templateMatch.js`) | Not written to the page. | n/a | Not applicable |

### New components (only where nothing equivalent existed)

No existing component holds a titled list of cards with a per-card picture, short fact and link (`FeaturesCard` has an icon and two
lines; `PackagesCard` is priced plans; `Showcase` is one picture), and none holds several pictures (`PageImage` is one). Hence:

* `ProfileCards` and `ImageGallery` (`puck/profileBlocks.jsx`, registered in `puck/config.jsx` under "Sections", every string, picture
  and link is a Puck field and gets the library picker where a picture is asked for).
* They render on the published page because `PublicPage` uses the same `puckConfig`.
* `enhance/profileBlocks.js` is their allow-list: `sanitizeProfileBlockProps` keeps only known props, clips text, strips markup and
  markers, accepts https links/pictures only, caps 12 cards or pictures; `sanitizePuck` calls it for these types (also when nested in
  a slot). Unknown or unsafe props (`style`, `dangerouslySetInnerHTML`, `onclick`, `javascript:` links) are dropped.
* Existing component ids and the 77 template ids are unchanged. New section ids are `pc-<role>` and `ig-gallery`.
* Sections are only added when `insert` is on (`applySiteProfile` and the review panel). `buildProposals` without it still reports
  those items as `unplaced`, as before. Re-running the mapping fills the section it already added instead of adding another.

## 4. Backward compatibility

* `puckBackCompat.test.jsx` loads all 77 templates through `defaultConfig`, `sanitizeConfig`/`sanitizePuck` (no-op), Puck's
  `resolveAllData` and `Render`, and asserts the component ids and types are unchanged and every type is registered. It also
  covers: a bare Hero, missing `root.props`, legacy `root.title`, null arrays, an empty Grid slot, a hostile root colour, unknown extra
  props, a page without `puck`, an unknown template id, a retired component type, Puck's own `migrate()`.
* No versioned migration is needed: nothing stored changed shape. The two new component types are additive, no prop of an existing
  component was renamed, and `sanitizePuck` only touches the new types.

## 5. Tests for the mapping

`profilePipeline.test.jsx`: `beamWorkerComplete.json` (+ Phase 26 facts and hostile text) -> `adaptWorkerProfile`/`normalizeDiscovery` ->
partial approval -> `applySiteProfile` -> asserts the props, that unapproved facts (including an unconfirmed quote, an unchecked
picture, a past event) are absent from the data and from the rendered HTML, that `<script>`, `<img onerror>`, a `<style>` element,
`{{custom3}}`, `[[x]]` and `javascript:` links are neutralised, that the data passes `sanitizeConfig` unchanged (twice), that a
second pass proposes nothing by default, and that the new sections render identically in editor preview and published mode.

## 6. Known limits (honest)

* Everything is verified with unit/jsdom tests only. Not run: a real browser, the Puck editor UI with a mapped page, the production
  page `/p/[slug]`, the live worker. The fixtures are the worker's own extractor output on a local sample plus hand-written facts.
* Pictures from a product are shown only when the same picture is an approved, rights-cleared asset; otherwise the card has no picture.
* `FeaturesCard` has no picture or link prop, so products placed there lose them (the new `ProfileCards` keeps them).
* Opt-in proposals (about text, contact text, hero bullets that replace existing ones, headline suggestions) are listed in the review
  panel but are not applied by "Create from website" by default.
* Individual reviews (reviewer name or text) are not mapped at all, by design.
