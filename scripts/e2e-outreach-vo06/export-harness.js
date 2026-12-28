// VO-06 export harness entry (test tooling only, never shipped). Exposes the REAL export code paths of the studio to a Playwright script.
import { exportModel, renderStill } from '../../apps/video-outreach/src/lib/editor/remotion/exportClient.js';
import { timelineToComposition, frameForAspect } from '../../apps/video-outreach/src/lib/editor/remotion/timelineToComposition.js';
import { editProject, normalizeEdit, newOverlay, newBroll, blankEdit } from '../../apps/video-outreach/src/lib/outreach/editTools.js';
import { finishVideo } from '../../apps/video-outreach/src/lib/outreach/mediaTools.js';
import { buildViewerModel } from '../../apps/video-outreach/src/lib/editor/publish/interactivePlayer.js';
import { buildCampaignProject, defaultDraft, contactProfile } from '../../apps/video-outreach/src/lib/outreach/draft.js';
import * as client from '../../apps/video-outreach/src/lib/editor/remotion/exportClient.js';
import * as plan from '../../apps/video-outreach/src/lib/outreach/exportPlan.js';
window.H = { client, buildViewerModel, buildCampaignProject, defaultDraft, contactProfile, plan,  exportModel, renderStill, timelineToComposition, frameForAspect, editProject, normalizeEdit, newOverlay, newBroll, blankEdit, finishVideo };
window.__ready = true;
