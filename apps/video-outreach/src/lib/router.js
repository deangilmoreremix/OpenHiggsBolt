// Host adapter: the real router mounts the whole remix app. Here pages are Next routes, so navigation is delegated
// to the host (window.__ovNavigate, set by the Video Outreach tab) or falls back to a normal page load.
export async function navigate(page, params = {}) {
  if (typeof window === 'undefined') return;
  if (typeof window.__ovNavigate === 'function') return window.__ovNavigate(page, params);
  const qs = new URLSearchParams(params).toString();
  window.location.assign(`/studio/${page}${qs ? `?${qs}` : ''}`);
}
