import { useEffect, useRef, useState } from 'react';
import { estimateCost } from './costEstimator';

export interface CostEstimate { cost: number; modelName: string }

/**
 * The price of one exact submission. Pass null for `values` when there is nothing to price. Each run takes a ticket,
 * so an estimate that was already in flight cannot overwrite a newer one, and the old price is cleared as soon as the
 * model, values or key change.
 */
export function useCostEstimate(modelId: string | null, values: Record<string, unknown> | null, delayMs = 500, scope = ''): CostEstimate | null {
  const [estimate, setEstimate] = useState<CostEstimate | null>(null);
  const ticket = useRef(0);

  useEffect(() => {
    const mine = ++ticket.current;
    setEstimate(null);
    if (!modelId || !values) return;
    const timer = setTimeout(async () => {
      try {
        const r = await estimateCost(modelId, values);
        if (ticket.current === mine) setEstimate({ cost: r.estimatedCost, modelName: r.modelName });
      } catch {
        // a missing estimate is not an error worth showing
      }
    }, delayMs);
    return () => clearTimeout(timer);
  }, [modelId, values, delayMs, scope]);

  return estimate;
}
