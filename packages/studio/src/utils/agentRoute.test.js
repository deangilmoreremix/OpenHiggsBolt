import { describe, it, expect } from "vitest";
import { resolveAgentRoute, agentSegmentsFromParams } from "./agentRoute";

describe("agent route params", () => {
  it("reads the segments from params.slug (the app's /studio/[[...slug]] route)", () => {
    expect(resolveAgentRoute({ slug: ["agents", "caption-crafter", "conv-1"] })).toEqual({
      agentSlug: "caption-crafter",
      conversationId: "conv-1",
    });
    expect(resolveAgentRoute({ slug: ["agents", "caption-crafter"] })).toEqual({ agentSlug: "caption-crafter", conversationId: null });
  });

  it("still reads params.tab (upstream white-label routes)", () => {
    expect(resolveAgentRoute({ tab: ["agents", "ad-writer"] })).toEqual({ agentSlug: "ad-writer", conversationId: null });
  });

  it("prefers slug when both are present", () => {
    expect(agentSegmentsFromParams({ slug: ["agents", "a"], tab: ["agents", "b"] })).toEqual(["agents", "a"]);
  });

  it("is a plain list view when the URL has no agent", () => {
    expect(resolveAgentRoute({ slug: ["agents"] })).toEqual({ agentSlug: null, conversationId: null });
    expect(resolveAgentRoute({ slug: ["image"] })).toEqual({ agentSlug: null, conversationId: null });
    expect(resolveAgentRoute({})).toEqual({ agentSlug: null, conversationId: null });
    expect(resolveAgentRoute(undefined)).toEqual({ agentSlug: null, conversationId: null });
  });
});
