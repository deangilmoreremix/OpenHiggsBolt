// Host adapter: the Personalize modal is owned by the host app (OpenHiggsBolt's own Personalize button), not this iframe.
import { showToast } from '../../lib/loading.js';

export function openPersonalization() {
  showToast('Personalize is available from the main studio toolbar.', 'info');
}
