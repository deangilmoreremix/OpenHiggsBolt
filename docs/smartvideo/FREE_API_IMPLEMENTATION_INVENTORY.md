# Free API implementation inventory

Where each free API is actually used. "Existing" means present before this pass.

| API | Used for | Source | State |
|---|---|---|---|
| getUserMedia, MediaRecorder | Outreach recorder; visitor video replies | `apps/video-outreach/src/lib/outreach/browserCapture.js`; `src/lib/landingPages/puck/videoReply.jsx` | Existing; replies new |
| getDisplayMedia | Screen recording | recorder | Existing |
| Web Audio | Sound check, mixing | `audioQuality.js` | Existing |
| WebCodecs, mediabunny | Local export | outreach editor | Existing |
| Canvas, gifenc | Thumbnails and GIFs | `components/social-publishing/thumbnail/designer/personalized/` | Existing |
| Web Workers, IndexedDB | Bulk runs, recovery | `bulkDriver.js`, `bulkCampaign.js` | Existing |
| Web Locks, BroadcastChannel | Multi-tab guard | `tabGuard.js` | Existing |
| Beacon, IntersectionObserver | Page analytics | `src/lib/landingPages/tracker.js` | Existing |
| XMLHttpRequest upload events | Reply upload progress | `src/lib/landingPages/api.js` (`submitVideoReply`) | New |
| Openverse API | Free stock images and audio | `netlify/functions/openverse.js` | New |
| Wikimedia Commons API | Free stock images | `netlify/functions/wikimedia.js` | New |
