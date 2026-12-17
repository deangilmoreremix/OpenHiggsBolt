# Browser compatibility

**Tested: Chromium only** (Playwright, desktop 1500 px and phone 390 px emulation). Firefox and Safari were not run in this pass. The "expected" column is general platform knowledge, not a test result, and must be confirmed before it is promised to customers.

| Feature | Native API | Detected how | Fallback in the product | Tested in Chromium |
|---|---|---|---|---|
| Record camera and microphone | getUserMedia, MediaRecorder | `replyCapabilities()` / recorder capability check | Choose or take a video file (phones open the camera) | Yes (fake camera) |
| Recording container | MediaRecorder `isTypeSupported` | `pickReplyMime()` | The browser picks its default; WebM and MP4 accepted | WebM |
| Screen recording | getDisplayMedia | capability check | Hidden when absent | Existing recorder spec |
| Video reply upload progress | XMLHttpRequest upload events | always present | n/a | Yes |
| Local models | WebAssembly, WebGPU optional | capability check | CPU path, or hidden | Existing |
| Multi-tab guard | Web Locks, BroadcastChannel | `tabGuard.js` | A "changed in another tab" notice | Existing |
| Picture-in-Picture, fullscreen | PiP and Fullscreen APIs | feature check | Buttons hidden | Existing interactive spec |

Expected, untested: Safari records MP4 (and WebM only in recent versions), so a Safari visitor's reply may be an MP4; the server accepts both. Recording needs an https page everywhere except localhost.
