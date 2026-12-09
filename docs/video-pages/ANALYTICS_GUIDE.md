# Analytics

Works today from existing counts: views, plays, completes, button clicks, leads, likes, people — shown as a funnel with a clear "totals, not per visitor" label, plus plain-language observations with their evidence (no promised lift). Click heat map is the existing one.

Per-visitor funnel, watch-time drop-off, button and form detail, scroll depth, device and source reports, and A/B results are built in `enhance/analyticsModel.js` and `InsightsPanel.tsx` but show "not collected yet" until the server records interaction events. A/B reports name a winner only with enough data and separated intervals.
