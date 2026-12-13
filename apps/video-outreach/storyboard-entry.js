// Browser entry for the Storyboard studio (a vanilla-DOM studio, ported unchanged from remix-new-editor).
// It runs inside an iframe on /studio/storyboard so its Tailwind 4 reset cannot touch the host app.
import './src/style.css';
import './src/components/modals/modal-styles.css';
import './src/styles/outline-buttons.css';
import './src/styles/studio-tooltip.css';
import { apiKeyManager } from './src/lib/apiKeyManager.js';
import { StoryboardStudio } from './src/components/StoryboardStudio.js';

// Page navigation goes to the host window (so "Open Video Studio" etc. switch the host's studio tab).
window.__ovNavigate = (page, params = {}) => {
  const qs = new URLSearchParams(params).toString();
  const url = `/studio/${String(page || '').replace(/^\/+|\/+$/g, '')}${qs ? `?${qs}` : ''}`;
  try { window.parent.location.assign(url); } catch { window.location.assign(url); }
};

// The host (StandaloneShell) holds the Muapi key in memory; hand it to the studio without persisting it.
try {
  const hostKey = window.parent !== window ? window.parent.__MUAPI_KEY__ : null;
  if (hostKey && !apiKeyManager.hasKey()) await apiKeyManager.setKey(hostKey, false);
} catch { /* standalone, or the studio asks for a key itself */ }

const page = StoryboardStudio();
document.getElementById('root').replaceChildren(page);
