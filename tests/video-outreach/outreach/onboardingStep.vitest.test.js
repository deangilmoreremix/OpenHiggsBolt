// POST /rest/v1/user_onboarding?on_conflict=clerk_user_id returned 400 for new accounts: the welcome has 6 steps but the table has
// CHECK (step between 1 and 5), so the upsert for step 6 was rejected. The stored step is capped; completed_at carries "finished".
import { describe, it, expect, vi } from 'vitest';
import { toRow, fromRow, saveOnboarding, DB_MAX_STEP } from '../../../apps/video-outreach/src/lib/outreach/onboarding.js';

describe('user_onboarding row', () => {
  it('never sends a step above what the table accepts', () => {
    expect(DB_MAX_STEP).toBe(5);
    expect(toRow({ step: 6, goal: 'dynamic', completedAt: '2026-11-16T10:00:00.000Z' })).toMatchObject({ step: 5, completed_at: '2026-11-16T10:00:00.000Z' });
    expect(toRow({ step: 9 }).step).toBe(5);
    expect(toRow({ step: 3 }).step).toBe(3);
    expect(toRow({}).step).toBe(1);
  });
  it('a finished welcome still reads back as finished', () => {
    expect(fromRow(toRow({ step: 6, completedAt: '2026-11-16T10:00:00.000Z' })).completedAt).toBe('2026-11-16T10:00:00.000Z');
  });
  it('upserts only columns that exist, on the primary key', async () => {
    const upsert = vi.fn(async () => ({ error: null }));
    const client = { from: vi.fn(() => ({ upsert })) };
    expect(await saveOnboarding(client, { step: 6, goal: 'personal' }, 'user_a')).toBe(true);
    const [row, opts] = upsert.mock.calls[0];
    expect(opts).toEqual({ onConflict: 'clerk_user_id' });
    expect(Object.keys(row).sort()).toEqual(['clerk_user_id', 'company', 'completed_at', 'first_video', 'goal', 'heard_from', 'heard_other', 'job_title', 'step', 'team_size', 'videos_per_month', 'website']);
    expect(row.step).toBeLessThanOrEqual(5);
  });
});
