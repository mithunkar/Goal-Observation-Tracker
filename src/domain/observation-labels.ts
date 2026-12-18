import type { NoDataReason } from "./scoring";

const noDataReasonLabels: Record<NoDataReason, string> = {
  NO_OPPORTUNITY: "no opportunity",
  STUDENT_ABSENT: "absent",
  GOAL_NOT_OBSERVED: "not observed",
  SESSION_INTERRUPTED: "session interrupted",
  OTHER: "other",
};

export function observationScoreLabel(score: number | null, reason?: string | null) {
  if (score !== null) return String(score);
  if (!reason) return "ND";
  const label = Object.hasOwn(noDataReasonLabels, reason)
    ? noDataReasonLabels[reason as NoDataReason]
    : reason.replaceAll("_", " ").toLowerCase();
  return `ND (${label})`;
}
