import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventBus, defaultBus } from './eventBus';

describe('EventBus', () => {
  let bus;

  beforeEach(() => {
    vi.useFakeTimers();
    bus = new EventBus({ dedupeWindowMs: 100 });
  });

  it('delivers emits to subscribers of the event type', () => {
    const fn = vi.fn();
    bus.subscribe('notification:received', fn);
    bus.emit('notification:received', { title: 'hi' });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][0]).toMatchObject({ type: 'notification:received', title: 'hi' });
  });

  it('does not deliver to unrelated event types', () => {
    const fn = vi.fn();
    bus.subscribe('a', fn);
    bus.emit('b', {});
    expect(fn).not.toHaveBeenCalled();
  });

  it('delivers to wildcard subscribers', () => {
    const fn = vi.fn();
    bus.subscribe('*', fn);
    bus.emit('anything', { x: 1 });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][0].type).toBe('anything');
  });

  it('unsubscribe stops delivery', () => {
    const fn = vi.fn();
    const off = bus.subscribe('a', fn);
    bus.emit('a', {});
    off();
    bus.emit('a', {});
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('re-subscribing the same listener is a no-op', () => {
    const fn = vi.fn();
    bus.subscribe('a', fn);
    bus.subscribe('a', fn);
    bus.emit('a', {});
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('dedupes by (type + dedupeKey) within the window', () => {
    const fn = vi.fn();
    bus.subscribe('a', fn);
    expect(bus.emit('a', { dedupeKey: 'k' })).toBe(true);
    expect(bus.emit('a', { dedupeKey: 'k' })).toBe(false); // within window
    expect(fn).toHaveBeenCalledTimes(1);
    // Different key/type is not deduped.
    expect(bus.emit('a', { dedupeKey: 'k2' })).toBe(true);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('expires dedupe after the window', () => {
    const fn = vi.fn();
    bus.subscribe('a', fn);
    bus.emit('a', { dedupeKey: 'k' });
    vi.advanceTimersByTime(150);
    expect(bus.emit('a', { dedupeKey: 'k' })).toBe(true);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('subscribeIfAbsent only subscribes once per event name', () => {
    const fn1 = vi.fn();
    const fn2 = vi.fn();
    bus.subscribeIfAbsent('a', fn1);
    bus.subscribeIfAbsent('a', fn2);
    bus.emit('a', {});
    expect(fn1).toHaveBeenCalledTimes(1);
    expect(fn2).not.toHaveBeenCalled();
  });

  it('defaultBus is a shared singleton', () => {
    expect(defaultBus).toBeInstanceOf(EventBus);
  });
});
