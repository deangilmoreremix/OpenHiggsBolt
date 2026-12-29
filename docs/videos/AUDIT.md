# Video metadata audit

Built by `node scripts/build-video-metadata.mjs`. Full records (title, description, tags, page, tool, size) are in `video-metadata.json`.

| Video type | Videos | MB | Description needed | No poster | No audio track | Voiceover | Title inside file |
|---|---|---|---|---|---|---|---|
| Studio walkthroughs | 39 | 56.0 | 0 | 0 | 1 | 36 | 39 |
| Studio deep dives | 33 | 356.4 | 0 | 0 | 0 | 33 | 33 |
| Sales video | 1 | 40.0 | 0 | 0 | 0 | 1 | 1 |
| White Label page | 8 | 22.0 | 0 | 1 | 7 | 1 | 8 |
| Landing page | 4 | 3.0 | 0 | 4 | 4 | 0 | 4 |
| Brand | 1 | 0.2 | 0 | 0 | 1 | 0 | 1 |
| Internal demo recordings | 11 | 25.4 | 0 | 11 | 11 | 0 | 11 |
| **Total** | 97 | 503.0 | 0 | 16 | 24 | 71 | 97 |

Tracked video files: 945. In scope: 97.

## Left out

- Made in the remix-new-editor repo and copied here: `public/landing/design-clips/`, `public/landing/library-clips/`.
- Imported demos: `public/media/`, `public/academy/`, `public/zackd/`, `public/motion-studio/`, `apps/`, `vendor/`, `docs/assets/`.
- Personalization output: `public/landing/personalized*/`, `public/landing/before-after-personalize.mp4`, `public/landing/style-clips/`, `public/landing/caption-looks/`, `public/landing/design-looks/`.
- Test fixtures and evidence clips: `docs/remotion-upgrade/`, `docs/motion-*/`, `scripts/`, `src/`, `.claude/`, `video/`.

## Every video by feature

| Feature | Title | Voiceover | video-shotcraft | Playwright |
|---|---|---|---|---|
| Agents | Agents – Deep dive | yes |  | yes |
| Agents | Agents – Walkthrough | yes | yes | yes |
| AI Clipping | AI Clipping – Deep dive | yes |  | yes |
| AI Clipping | AI Clipping – Walkthrough | yes | yes | yes |
| AI Influencer Studio | AI Influencer Studio – Deep dive | yes |  | yes |
| AI Influencer Studio | AI Influencer Studio – Walkthrough | yes | yes | yes |
| AI Micro Drama | AI Micro Drama – Walkthrough | yes | yes | yes |
| Audio Studio | Audio Studio – Deep dive | yes |  | yes |
| Audio Studio | Audio Studio – Walkthrough | yes |  | yes |
| Body Swap | Body Swap – Deep dive | yes |  | yes |
| Body Swap | Body Swap – Walkthrough | yes | yes | yes |
| Brand | Brand – Animated header logo |  |  |  |
| Brand Studio | Brand Studio – Deep dive | yes |  | yes |
| Brand Studio | Brand Studio – Walkthrough | yes | yes | yes |
| Caption Studio | Caption Studio – Deep dive | yes |  | yes |
| Caption Studio | Caption Studio – Walkthrough | yes | yes | yes |
| Cinema Studio | Cinema Studio – Deep dive | yes |  | yes |
| Cinema Studio | Cinema Studio – Walkthrough | yes |  | yes |
| Design Agent | Design Agent – Deep dive | yes |  | yes |
| Design Agent | Design Agent – Walkthrough | yes | yes | yes |
| Edit Studio | Edit Studio – Deep dive | yes |  | yes |
| Edit Studio | Edit Studio – Walkthrough | yes | yes | yes |
| GO AI Studio | GO AI Studio – Clip: Image to video |  |  |  |
| GO AI Studio | GO AI Studio – Clip: Image to video: character |  |  |  |
| GO AI Studio | GO AI Studio – Clip: Image to video: concept |  |  |  |
| GO AI Studio | GO AI Studio – Clip: Image to video: portrait |  |  |  |
| GO AI Studio | GO AI Studio – Clip: Text to video |  |  |  |
| GO AI Studio | GO AI Studio – Clip: Text to video: cinematic |  |  |  |
| GO AI Studio | GO AI Studio – Clip: Text to video: product macro |  |  |  |
| GO AI Studio | GO AI Studio – Deep dive | yes |  | yes |
| GO AI Studio | GO AI Studio – Walkthrough | yes | yes | yes |
| GO-Viral | GO-Viral – Deep dive | yes |  | yes |
| GO-Viral | GO-Viral – Walkthrough | yes | yes | yes |
| Image Studio | Image Studio – Deep dive | yes |  | yes |
| Image Studio | Image Studio – Walkthrough | yes |  | yes |
| Landing page | Landing page – Hero background (abstract) |  |  |  |
| Landing page | Landing page – Hero background (desktop) |  |  |  |
| Landing page | Landing page – Hero background (mobile) |  |  |  |
| Landing page | Landing page – Hero converge animation |  |  |  |
| Layers Studio | Layers Studio – Deep dive | yes |  | yes |
| Layers Studio | Layers Studio – Walkthrough | yes | yes | yes |
| Lip Sync | Lip Sync – Deep dive | yes |  | yes |
| Lip Sync | Lip Sync – Walkthrough | yes | yes | yes |
| Marketing Studio | Marketing Studio – Deep dive | yes |  | yes |
| Marketing Studio | Marketing Studio – Walkthrough | yes | yes | yes |
| Motion Control | Motion Control – Deep dive | yes |  | yes |
| Motion Control | Motion Control – Walkthrough | yes | yes | yes |
| Motion Director | Motion Director – Deep dive | yes |  | yes |
| Motion Director | Motion Director – Walkthrough | yes | yes | yes |
| Personalization | Personalization – Walkthrough | yes | yes | yes |
| Photo Studio | Photo Studio – Deep dive | yes |  | yes |
| Sales video | Sales video – SmartVideo GO | yes |  | yes |
| Skills | Skills – Deep dive | yes |  | yes |
| Skills | Skills – Walkthrough | yes | yes | yes |
| SmartAgentSDR | SmartAgentSDR – Deep dive | yes |  | yes |
| SmartAgentSDR | SmartAgentSDR – Product video |  | yes |  |
| SmartAgentSDR | SmartAgentSDR – Walkthrough | yes | yes | yes |
| SmartChat | SmartChat – Walkthrough | yes | yes | yes |
| SmartDownloader | SmartDownloader – Deep dive | yes |  | yes |
| SmartDownloader | SmartDownloader – Walkthrough | yes |  | yes |
| SmartReports | SmartReports – Walkthrough | yes | yes | yes |
| SmartSales AI | SmartSales AI – Walkthrough |  |  | yes |
| SmartSales AI | SmartSales AI – Walkthrough: demo recording |  |  | yes |
| SmartVideo GO AI Apps | SmartVideo GO AI Apps – Deep dive | yes |  | yes |
| SmartVideo GO AI Apps | SmartVideo GO AI Apps – Walkthrough | yes | yes | yes |
| SmartWarmupAI | SmartWarmupAI – Deep dive | yes |  | yes |
| SmartWarmupAI | SmartWarmupAI – Walkthrough | yes | yes | yes |
| Social Publishing | Social Publishing – Deep dive | yes |  | yes |
| Social Publishing | Social Publishing – Walkthrough | yes | yes | yes |
| Storyboard | Storyboard – Deep dive | yes |  | yes |
| Storyboard | Storyboard – Walkthrough | yes | yes | yes |
| Studio tour | SmartVideo GO – Studio tour | yes |  |  |
| Thumbnail Studio | Thumbnail Studio – Deep dive | yes |  | yes |
| Thumbnail Studio | Thumbnail Studio – Walkthrough | yes | yes | yes |
| VFX Studio | VFX Studio – Deep dive | yes |  | yes |
| VFX Studio | VFX Studio – Walkthrough | yes | yes | yes |
| Video Outreach | Video Outreach – Deep dive | yes |  | yes |
| Video Outreach | Video Outreach – Walkthrough |  |  |  |
| Video Outreach | Video Outreach – Walkthrough: Bulk campaign: cancel and continue |  |  | yes |
| Video Outreach | Video Outreach – Walkthrough: demo recording (stand-in data) |  |  | yes |
| Video Outreach | Video Outreach – Walkthrough: host recording (desktop) |  |  | yes |
| Video Outreach | Video Outreach – Walkthrough: host recording (phone) |  |  | yes |
| Video Outreach | Video Outreach – Walkthrough: Outreach prospect to personal page |  |  | yes |
| Video Pages | Video Pages – Deep dive | yes |  | yes |
| Video Pages | Video Pages – Walkthrough | yes | yes | yes |
| Video Pages | Video Pages – Walkthrough: Create from website: review before anything is added |  |  | yes |
| Video Pages | Video Pages – Walkthrough: demo recording (stand-in data) |  |  | yes |
| Video Pages | Video Pages – Walkthrough: Interactive video: cues and seeking |  |  | yes |
| Video Pages | Video Pages – Walkthrough: Lead form to the Leads tab |  |  | yes |
| Video Pages | Video Pages – Walkthrough: Personalized pages for 3 businesses: isolation |  |  | yes |
| Video Studio | Video Studio – Deep dive | yes |  | yes |
| Video Studio | Video Studio – Walkthrough | yes |  | yes |
| White Label | White Label – Sales film | yes |  |  |
| Workflows | Workflows – Deep dive | yes |  | yes |
| Workflows | Workflows – Walkthrough | yes | yes | yes |
| Zack D Studio | Zack D Studio – Deep dive | yes |  | yes |
| Zack D Studio | Zack D Studio – Walkthrough | yes | yes | yes |

## Has sound but no voiceover

- `public/demos/agentsdr-promo.mp4`
- `public/demos/video-outreach.mp4`

## No written description

None.

## No poster image

- `public/white-label/smartvideo-go-white-label.mp4`
- `public/landing/hero-bg-abstract.mp4`
- `public/landing/hero-bg-sm.mp4`
- `public/landing/hero-bg.mp4`
- `public/landing/hero-converge.mp4`
