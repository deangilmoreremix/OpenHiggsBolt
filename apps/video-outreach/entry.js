// Browser entry for the Video Outreach studio (a vanilla-DOM studio, ported unchanged from remix-new-editor).
// It runs inside an iframe on /studio/video-outreach so its Tailwind 4 reset cannot touch the host app.
import './src/style.css';
import './src/components/modals/modal-styles.css';
import './src/styles/outline-buttons.css';
import './src/styles/studio-tooltip.css';
import { OutreachStudio } from './src/components/OutreachStudio.js';

// Page navigation goes to the host window (so "Open Video Studio" etc. switch the host's studio tab).
window.__ovNavigate = (page, params = {}) => {
  const qs = new URLSearchParams(params).toString();
  const url = `/studio/${String(page || '').replace(/^\/+|\/+$/g, '')}${qs ? `?${qs}` : ''}`;
  try { window.parent.location.assign(url); } catch { window.location.assign(url); }
};

const page = await OutreachStudio();
document.getElementById('root').replaceChildren(page);
