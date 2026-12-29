# December sale upgrade pages (approved)

**Why:** sell each upgrade during the December to Remember sale, in the look of https://smartvideo-go-december.netlify.app/.

**What:** six static pages on that Netlify site: GO-Viral, Video Outreach, SmartWarmupAI, SmartAgentSDR, AI Apps, White Label, at `/upgrades/<id>/`.

**Each page:** the sale page's header, styles and footer; headline; the upgrade's deep-dive video; features; how it works; price; FAQ; buy button.

**Rules:** copy and prices come from the app (`src/data/upgradePricing.ts`, `upgradeContent.ts`, `whiteLabel.ts`). No invented testimonials, results or deadlines.
White Label buys through its Stripe link; the other five link to go.smartvid.app until checkout links are given.
The existing sale page and every file it serves must stay as they are.

**Approaches:** (a) pages on the sale site, chosen: same design, no app rebuild. (b) routes inside the app: real checkout, but the design has to be rebuilt in React.
