/** Formats a USD amount the way the account balance and prices are shown: $0.0412, $1.50, $12.34. */
export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return '$0.00';
  if (value > 0 && value < 1e-4) return '$' + value.toFixed(6).replace(/0+$/, '');
  let s = value.toFixed(4).replace(/0+$/, '');
  if ((s.split('.')[1]?.length ?? 0) < 2) s = value.toFixed(2);
  return '$' + s;
}

/** What the Enhance toggle adds to a prompt. The same text is previewed in the form and sent with the generation. */
export function enhancePromptText(prompt: string): string {
  return `${prompt}, highly detailed, professional quality, 8k resolution, masterpiece`;
}
