// Host adapter: the real uiIntegration.js drags in the GTM prompt modal and the rest of the remix app. The storyboard
// studio only calls openGTMPromptModal (the "GTM Boost" buttons), which is not part of this build.
import { showToast } from './loading.js';

export function openGTMPromptModal() {
  showToast('GTM Boost is not available in this studio yet.', 'info');
}
