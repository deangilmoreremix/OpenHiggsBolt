import { describe, expect, it, vi } from 'vitest';
import { withStallTimeout } from '../stallWatchdog.js';

describe('stall watchdog (Piper synthesis and voice download)', () => {
  it('rejects with the message when no sign of life arrives, and aborts the underlying work', async () => {
    vi.useFakeTimers();
    const onStall = vi.fn();
    const caught = withStallTimeout(() => new Promise(() => {}), { ms: 1000, message: 'stalled for a minute', onStall }).catch((e) => e.message);
    await vi.advanceTimersByTimeAsync(1001);
    expect(await caught).toBe('stalled for a minute');
    expect(onStall).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('is never cut off while progress keeps arriving, and resolves with the result', async () => {
    vi.useFakeTimers();
    const p = withStallTimeout(async (touch) => {
      for (let i = 0; i < 5; i += 1) { await new Promise((r) => setTimeout(r, 800)); touch(); }
      return 'done';
    }, { ms: 1000, message: 'stalled' });
    await vi.advanceTimersByTimeAsync(4100);
    await expect(p).resolves.toBe('done');
    vi.useRealTimers();
  });

  it('passes the real error through, and a late stall never fires after the work finished', async () => {
    vi.useFakeTimers();
    const onStall = vi.fn();
    await expect(withStallTimeout(async () => { throw new Error('HTTP 503'); }, { ms: 1000, message: 'stalled', onStall })).rejects.toThrow('HTTP 503');
    await vi.advanceTimersByTimeAsync(5000);
    expect(onStall).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
