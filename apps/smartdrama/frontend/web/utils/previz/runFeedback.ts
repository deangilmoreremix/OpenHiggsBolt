import type { AssistantSessionSnapshot } from "@/types/assistant-api";
import { assistantConversationPreparingAutomatically, assistantConversationReconciliationLabel, assistantConversationTerminal } from "@/utils/assistant/assistantConversationPresentation";

/** Never invent progress percentages or infer completion from a successful intermediate build. */
export function previzRunFeedback(snapshot?: AssistantSessionSnapshot | null, guidanceOnly = false): { busy: boolean; label?: string } {
  const run = snapshot?.activeRun;
  if (!run) return { busy: false };
  const settled: Record<string, string> = { SUCCEEDED: "Processing done", COMPLETED: "Processing done", FAILED: "Not finished; see the reason in chat", STOPPED: "Stopped", CANCELLED: "Canceled", CANCELED: "Canceled" };
  if (settled[run.status]) return { busy: false, label: settled[run.status] };
  if (run.stopRequested) return { busy: true, label: "Verifying stop…" };
  const reconciling = snapshot?.steps.findLast(item => !assistantConversationTerminal(item.status)
    && (item.status === "RECONCILING" || item.providerAcceptanceState === "UNKNOWN"));
  if (run.status === "RECONCILING" || reconciling) return { busy: true, label: assistantConversationReconciliationLabel(reconciling ?? snapshot?.steps.at(-1)) };
  if (run.status === "PAUSING") return { busy: true, label: "Pausing…" };
  if (run.status === "STOPPING") return { busy: true, label: "Verifying stop…" };
  if (assistantConversationPreparingAutomatically(run)) return { busy: true, label: guidanceOnly ? "Preparing spatial plan…" : "Preparing scene build…" };
  if (guidanceOnly && run.status === "WAITING_APPROVAL" && !run.automaticTextExecution) {
    return { busy: false, label: "Send more requirements to continue" };
  }
  if (["WAITING_APPROVAL", "WAITING_USER", "WAITING_INPUT", "PAUSED"].includes(run.status)) return { busy: false, label: run.status === "PAUSED" ? "Paused" : "Waiting for your confirmation" };
  const step = snapshot?.steps.findLast(item => ["RUNNING", "EXECUTING", "SUBMITTING", "QUEUED", "WAITING_PROVIDER"].includes(item.status));
  if (step?.status === "QUEUED") return { busy: true, label: "Scene task queued…" };
  const label = step?.toolCode === "aid.previz.build" ? "Building 3D scene…"
    : step?.toolCode?.includes("preview") ? "Generating scene preview…"
    : step?.toolCode?.startsWith("aid.previz.source") ? "Arranging scene and models…"
    : guidanceOnly ? "Organizing spatial plan…" : "Processing scene request…";
  return { busy: true, label };
}
