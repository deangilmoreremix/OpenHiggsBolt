// Which agent (and conversation) the URL points at, for the inline Agents views.
//
// The catch-all studio route is app/studio/[[...slug]], so the segments arrive as `params.slug`
// (for /studio/agents/<slug>/<conversation>). Upstream's white-label routes provide them as
// `params.tab` instead. Accept both, the same way WorkflowStudio does.
export function agentSegmentsFromParams(params) {
  if (Array.isArray(params?.slug)) return params.slug;
  if (Array.isArray(params?.tab)) return params.tab;
  return [];
}

export function resolveAgentRoute(params) {
  const segments = agentSegmentsFromParams(params);
  const idx = segments.indexOf("agents");
  return {
    agentSlug: idx === -1 ? null : segments[idx + 1] || null,
    conversationId: idx === -1 ? null : segments[idx + 2] || null,
  };
}
