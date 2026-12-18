// src/lib/notifications/pushManager.js
/**
 * Client-side push subscription management for SmartVideo GO notifications.
 *
 * The VAPID public key is read from a client-exposed source only: a
 * `<meta name="vapid-public-key">` element in document head. The private key
 * never enters the browser. Returns null when no key is exposed.
 */

import { supabase } from '@/lib/supabase';

const META_NAME = 'vapid-public-key';

/** Convert a base64-encoded VAPID public key to a Uint8Array. */
export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

/** Read the VAPID public key exposed to the browser (meta tag). Never a secret. */
export function getVapidPublicKey() {
  if (typeof document === 'undefined') return null;
  const meta = document.querySelector(`meta[name="${META_NAME}"]`);
  return meta ? meta.getAttribute('content') : null;
}

export function isSupported() {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

export async function requestPermission() {
  if (typeof Notification === 'undefined') return 'denied';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.requestPermission();
}

export async function subscribe() {
  if (!isSupported()) throw new Error('Push API not supported');
  const key = getVapidPublicKey();
  if (!key) throw new Error('VAPID public key not exposed');
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(key),
  });
  const raw = subscription.toJSON();
  const keys = raw.keys || {};
  const { error } = await supabase.from('owner_push_subscriptions').insert({
    endpoint: raw.endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
  });
  if (error) throw error;
  return subscription;
}

export async function unsubscribe() {
  if (!isSupported()) return;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;
  const { endpoint } = subscription.toJSON();
  await subscription.unsubscribe();
  if (endpoint) {
    await supabase
      .from('owner_push_subscriptions')
      .delete()
      .eq('endpoint', endpoint);
  }
}

export async function getSubscription() {
  if (!isSupported()) return null;
  const registration = await navigator.serviceWorker.ready;
  return registration.pushManager.getSubscription();
}
