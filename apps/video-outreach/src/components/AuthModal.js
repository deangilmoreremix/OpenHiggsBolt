// Host adapter: the API key is owned by the host app (OpenHiggsBolt's key popup), which hands it to this iframe.
// Remix opens its own Settings modal here; in this build we ask the host to show its popup instead.
import { showToast } from '../lib/loading.js';

export function AuthModal() {
  try {
    if (window.parent !== window && typeof window.parent.__ovOpenApiKey === 'function') return window.parent.__ovOpenApiKey();
  } catch { /* cross-origin or standalone */ }
  showToast('Add your API key in the main app to generate.', 'info');
}
