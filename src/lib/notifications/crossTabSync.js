// src/lib/notifications/crossTabSync.js
/**
 * Cross-tab notification state sync.
 *
 * Posts read/archive/delete actions on a 'smartvideo-notifications'
 * BroadcastChannel so other open tabs refresh their lists, and exposes a
 * visibility re-sync hook for when a tab becomes visible again.
 */

const CHANNEL_NAME = 'smartvideo-notifications';
let channel = null;

function getChannel() {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!channel) channel = new BroadcastChannel(CHANNEL_NAME);
  return channel;
}

export function broadcast(action, payload = {}) {
  const ch = getChannel();
  if (!ch) return;
  ch.postMessage({ action, payload, ts: Date.now() });
}

export function onCrossTabChange(handler) {
  if (typeof BroadcastChannel === 'undefined' || typeof handler !== 'function') {
    return () => {};
  }
  const ch = new BroadcastChannel(CHANNEL_NAME);
  ch.onmessage = (event) => {
    const { action, payload } = event.data || {};
    if (action) handler({ action, payload });
  };
  return () => {
    try {
      ch.close();
    } catch {
      // ignore
    }
  };
}

export function resyncOnVisibility(handler) {
  if (typeof document === 'undefined' || typeof handler !== 'function') {
    return () => {};
  }
  const onVisible = () => {
    if (!document.hidden) handler({ action: 'visibility', payload: {} });
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
  };
}
