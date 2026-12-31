# AI Apps feature audit

Tested on production (go.smartvid.app, `/studio/apps`) with a QA test account, 31 December 2026, against the claims on the sale site's `/upgrades/ai-apps` page. Nothing bought or deployed.

## Page claims the app does not back up

1. **Price.** The sale page offers Apps + Training at $199. The app, the Deployment Center and the locked training page show $597 (and a $197 DIY package the sale page does not mention). The two use different checkout links.
2. **"Complete source code for each app".** Many linked repositories are attribution-only placeholders: GitHub reports zero size for about 23 of them, and the two opened (`magicself-ai`, `mail-wise`) hold only a README and a NOTICE. The app's own destination map marks 24 apps as not deployable. The paid source download could not be checked (below).
3. **Deploy on Vercel** is active on 13 of the 38 apps. The page's FAQ does say some are greyed out.
4. **One live demo is down:** `oldphoto` answered HTTP 402. The other 36 hosted demo addresses answered 200.

## Confirmed, with a video (`videos/aiapps-<slug>.mp4`)

| Slug | Feature | Evidence |
|---|---|---|
| search | Search and category buttons | "photo" showed 14 of 39; Video showed 5 (the 39th card links to SmartAgentSDR) |
| live-demo | Try Live Demo | Opened hosted apps in new tabs; nothing generated in them |
| deploy-guide | Deployment Guide | Jumped to the app's section of the Deployment Center |
| vercel-deploy | Deploy on Vercel | Reached Vercel's sign-up page on the way to import; no deploy run |
| deployment-center | Deployment Center | Supabase and Vercel steps read |

## No video (needs a purchase, or not supported)

| Feature | Result |
|---|---|
| Source download | Refused: the test account has no AI Apps package |
| Reseller Setup Walkthrough, launch workshops, training lessons | Locked behind Apps + Training. The lock page also says upgrade checkout is not live yet |
| Source Code / GitHub links | No video, because of claim 2 |
| Rebrand and set your own pricing | A property of the code; not testable here |
