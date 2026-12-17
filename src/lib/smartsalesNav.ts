// Opens SmartSales AI from another studio. A new tab on purpose: the personalization modal and Lead Finder hold unsaved work, and the
// briefing travels through localStorage (src/lib/smartsales/briefing.ts), which tabs of this origin share. Navigation only: it never
// calls an API and never contacts the business.
export function openSmartSalesHref(href: string): boolean {
  if (typeof window === 'undefined' || typeof href !== 'string' || !href.startsWith('/studio/smartsales')) return false;
  const w = window.open(href, '_blank', 'noopener');
  if (w) return true;
  window.location.assign(href); // popup blocked: fall back to this tab (the briefing is already saved)
  return true;
}
