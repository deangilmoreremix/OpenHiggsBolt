// src/lib/notifications/eventBus.js
/**
 * Tiny in-memory event bus for the unified notification layer.
 *
 * - subscribe(eventName, listener) -> unsubscribe fn. Identical listeners are
 *   deduped by the underlying Set; re-subscribing the same listener is a no-op.
 * - subscribeIfAbsent(eventName, listener) only subscribes when no listener is
 *   registered for that event name yet (prevents duplicate subscriptions).
 * - emit(type, payload) delivers to listeners for `type` and to `*` wildcards.
 *   A bad listener never breaks the bus or its siblings.
 * - Deduplication by (type + dedupeKey) within a time window: an emit whose
 *   (type, dedupeKey) was already seen within `dedupeWindowMs` is dropped and
 *   emit() returns false.
 */

export class EventBus {
  constructor({ dedupeWindowMs = 30000 } = {}) {
    this.dedupeWindowMs = dedupeWindowMs;
    this.subscribers = new Map(); // eventName -> Set<listener>
    this.recent = new Map(); // `${type}|${dedupeKey}` -> timestamp
  }

  subscribe(eventName, listener) {
    if (typeof listener !== 'function') return () => {};
    let set = this.subscribers.get(eventName);
    if (!set) {
      set = new Set();
      this.subscribers.set(eventName, set);
    }
    set.add(listener); // Set dedupes: same listener + same event name is a no-op
    return () => this.unsubscribe(eventName, listener);
  }

  /** Subscribe only when no listener is registered for this event name yet. */
  subscribeIfAbsent(eventName, listener) {
    if (this.hasSubscriber(eventName)) return () => {};
    return this.subscribe(eventName, listener);
  }

  unsubscribe(eventName, listener) {
    const set = this.subscribers.get(eventName);
    if (!set) return;
    set.delete(listener);
    if (set.size === 0) this.subscribers.delete(eventName);
  }

  hasSubscriber(eventName) {
    const set = this.subscribers.get(eventName);
    return Boolean(set && set.size > 0);
  }

  subscribeOnce(eventName, listener) {
    const unsubscribe = this.subscribe(eventName, (payload) => {
      unsubscribe();
      listener(payload);
    });
    return unsubscribe;
  }

  emit(type, payload = {}) {
    const { dedupeKey } = payload;
    if (dedupeKey != null) {
      const key = `${type}|${String(dedupeKey)}`;
      const now = Date.now();
      const last = this.recent.get(key);
      if (last != null && now - last < this.dedupeWindowMs) {
        return false; // duplicate within the window
      }
      this.recent.set(key, now);
      this.pruneDedupe();
    }

    const listeners = [...(this.subscribers.get(type) || [])];
    const wildcards = [...(this.subscribers.get('*') || [])];
    for (const listener of [...listeners, ...wildcards]) {
      try {
        listener({ type, ...payload });
      } catch {
        // A listener must never break the bus or its siblings.
      }
    }
    return true;
  }

  pruneDedupe() {
    const now = Date.now();
    for (const [key, ts] of this.recent.entries()) {
      if (now - ts >= this.dedupeWindowMs) this.recent.delete(key);
    }
  }

  clearDedupe() {
    this.recent.clear();
  }

  destroy() {
    this.subscribers.clear();
    this.recent.clear();
  }
}

export const defaultBus = new EventBus();
