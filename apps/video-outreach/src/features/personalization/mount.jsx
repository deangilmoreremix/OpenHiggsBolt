// Host adapter: the Personalize modal is the host app's own shared Personalization modal (StoryboardFrame opens it through
// window.parent.__ovOpenPersonalize), so this iframe does not bundle its own copy of it.
import { showToast } from '../../lib/loading.js';

export function openPersonalization(context = {}) {
  try {
    if (window.parent !== window && typeof window.parent.__ovOpenPersonalize === 'function') return window.parent.__ovOpenPersonalize(context);
  } catch { /* cross-origin or standalone */ }
  showToast('Personalize is not available here.', 'info');
}
