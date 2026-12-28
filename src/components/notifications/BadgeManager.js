// src/components/notifications/BadgeManager.js
/**
 * App badge count via the Badging API.
 * setBadge(count) sets navigator.badges.set(count) or clears when count is 0.
 * Best-effort: never throws when the API is unavailable.
 */

export function setBadge(count) {
  if (typeof navigator === 'undefined') return;
  const badges = navigator.badges;
  if (!badges) return;
  const n = Number(count) || 0;
  if (n > 0) {
    void badges.set(n).catch(() => {});
  } else {
    void badges.clear().catch(() => {});
  }
}
