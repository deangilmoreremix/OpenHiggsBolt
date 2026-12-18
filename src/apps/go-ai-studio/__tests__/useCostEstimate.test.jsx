// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

vi.mock('../svStudio/costEstimator', () => ({
  estimateCost: vi.fn(async () => ({ estimatedCost: 0.4, modelName: 'Demo' })),
}));

import { useCostEstimate } from '../svStudio/useCostEstimate';

describe('useCostEstimate', () => {
  it('returns no price on the render where the inputs changed, not the price of the old inputs', async () => {
    const renders = [];
    const first = { prompt: 'a' };
    const { rerender } = renderHook(({ values }) => {
      const r = useCostEstimate('demo', values, 0);
      renders.push(r);
      return r;
    }, { initialProps: { values: first } });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(renders[renders.length - 1]).toEqual({ cost: 0.4, modelName: 'Demo' });
    const before = renders.length;
    rerender({ values: { prompt: 'b' } });
    // The first render with the new inputs must not carry the quote for the old ones.
    expect(renders[before]).toBeNull();
  });
});
