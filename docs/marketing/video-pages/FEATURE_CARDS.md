# Feature cards

> STATUS: DRAFT, not published. Source of truth: `FEATURE_MANIFEST.json`. A card is written as available only when its features have `advertisable: true` (53 at the last generation; the manifest predates the server work and is being regenerated). Cards under "Coming" must not be shown as available. No card contains a measured result, because none has been measured.

## Available (existing and verified in a real browser)

| Card | Text | Feature IDs |
|---|---|---|
| Designs | Start from one of 77 designs and change any text by clicking it. | existing |
| Personal links | Give each contact their own link that greets them by name. | existing, VP-045, VP-049, VP-055 |
| Lead form | Collect leads and send them to your webhook or email list. | existing |
| Heat map | See where visitors click. | existing |
| Publish and embed | Copy the link or embed the page. | existing |
| Template match | Get a design suggested from the business details you approve. | VP-014 |
| Headlines and descriptions | Start from a suggested headline and short description written from details you approved. You review every change before it is applied, and you can undo it. | VP-015, VP-016 |
| Contact section | Fill in the contact block from approved details. | VP-022 |
| Brand look | Bring in a logo, colours and fonts, with colour contrast checked, and see recommended themes. | VP-023, VP-025, VP-026, VP-030 |
| Brand messaging | Keep your tone and key messages in one place and refresh them when the business changes. | VP-028, VP-032 |
| Preview on any screen | Check the page on desktop, tablet and phone while you edit. Undo and redo, and duplicate a section. | VP-033, VP-034, VP-037 |
| Show to the right people | Show or hide a section by device, personal link, company, city, field or date. | VP-040, VP-054 |
| Picture positioning | Choose which part of a picture stays in view, how it fits and its shape. | VP-041 |
| Check before you publish | See layout and accessibility problems and what to fix first. | VP-042, VP-043 |
| Personal video | Show each contact their own video. | VP-049 |
| Preview as a contact | See exactly what one contact will see before you send the link. | VP-055 |
| Timed buttons | Show a button at the right second of the video, and as many as you need. | VP-057 |
| Clickable hotspots | Let viewers click or tab to products and services shown in the video. | VP-058, VP-059 |
| Form in the video | Ask for details at the moment of interest. | VP-060, VP-075 |
| Chapters and end screen | Let viewers jump to a section, and end with a clear next step. | VP-061, VP-063 |
| Playlists and controls | Put several clips on one page, with speed control and picture-in-picture where the browser supports it. | VP-066, VP-067, VP-068 |
| Smarter forms | Show fields only when they matter, split long forms into steps, and ask qualifying questions. | VP-069, VP-070, VP-072 |
| Lead scoring | Score leads with rules you write and see the reason for each score. | VP-073 |
| Thank-you pages | Send each lead to a thank-you step that fits what they asked for. | VP-076 |
| Pricing and offers | Show packages, a countdown tied to a real date, an external checkout button and a savings calculator. | VP-084, VP-085, VP-086, VP-087, VP-088 |
| Proposal acceptance | Let a prospect type their name and tick a box to acknowledge a proposal. You get who, when and the exact wording. It is an acknowledgment, not a legal signature. | VP-089 |
| Conversion funnel | See how visitors move from view to play to lead. | VP-102 |
| Campaign preparation | Prepare personal links for many contacts, see what is ready, follow progress, retry failures and export a clean spreadsheet. | VP-119, VP-120, VP-121, VP-123, VP-124 |
| Faster pages | Images are sized and loaded as needed, layouts adapt to the screen, and the editor measures page speed. | VP-125, VP-126, VP-129, VP-130 |
| Draft recovery | Come back to your unsaved work after a closed tab or a crash. | VP-131 |

## Coming (do not present as available)

Shown here only so nobody writes them into copy early. Each is blocked until it is marked advertisable.

- Create a page from a business website with live discovery (needs the shared discovery service; verified only with sample data).
- Custom link names, search and social previews, scheduled publishing and expiry, public/private pages, embed controls, QR code (built on the server, not yet verified in production).
- Drafts and version history that follow you to another device.
- A different approved page for each contact (headline, pictures, offer, button).
- Per-visitor and per-video reports: watch time, drop-off, button performance, scroll depth, devices and sources.
- Lead de-duplication and lead source reporting.
- A/B tests set up and run from the editor.
- Branded sharing images.
