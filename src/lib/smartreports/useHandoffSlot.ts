import { useEffect } from 'react';
import { clearHandoffSlot, peekHandoffSlot, type HandoffAction, type HandoffPayload } from './handoff';

/**
 * Keeps the one-use hand-over slot until the studio has actually put it in front of the person. While `shown` is false (the designer tab is not open yet) the slot is left alone,
 * so a remount or an error before that point does not lose the business; the first time `shown` is true the slot is read again if this studio was already mounted when the
 * hand-over arrived, handed to `adopt`, and then cleared.
 */
export function useConsumeHandoffSlot(action: HandoffAction, shown: boolean, current: HandoffPayload | null, adopt: (p: HandoffPayload) => void): void {
  useEffect(() => {
    if (!shown) return;
    const seen = current ?? peekHandoffSlot(action);
    if (seen && !current) adopt(seen);
    if (seen) clearHandoffSlot(action);
  }, [shown, current, action, adopt]);
}
