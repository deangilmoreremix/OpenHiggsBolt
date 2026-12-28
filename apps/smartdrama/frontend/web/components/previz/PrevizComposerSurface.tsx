"use client";

import type { ReactNode } from "react";
import { StudioCanvasAssistantComposerSurface } from "@/components/studio/shell/StudioCanvasAssistantComposerSurface";
import "@/components/studio/shell/studio-canvas-conversation.css";
import "@/components/studio/shell/studio-canvas-assistant.css";
import { PrevizModelingMark } from "./PrevizAgentVisuals";

export function PrevizComposerSurface({ children }: {
  children: ReactNode;
}) {
  return <StudioCanvasAssistantComposerSurface awakening={false} animateResize={false}>
    {children}
  </StudioCanvasAssistantComposerSurface>;
}

export function PrevizModelingHint({ onInsert }: { onInsert: () => void }) {
  return <div className="pv-modeling-hint">
      <PrevizModelingMark animate />
      <span className="pv-modeling-hint__copy">
        <strong>Start modeling from one sentence</strong>
        <small>Try building a round table and two chairs</small>
      </span>
      <button type="button" onClick={onInsert}>Fill in example</button>
    </div>;
}
