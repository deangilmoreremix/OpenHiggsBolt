// src/lib/notifications/serviceWorker.js
/**
 * Registers the SmartVideo GO push notification service worker at /sw.js.
 * Safe to call from client components; resolves to null outside the browser.
 */

export async function registerServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  return navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

export function isServiceWorkerSupported() {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}
