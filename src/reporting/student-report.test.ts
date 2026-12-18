import { describe, expect, it } from "vitest";
import type { AnalyticsObservation } from "@/data/analytics";
import { adjacentMonth, buildStudentReport } from "./student-report";

const row = (input: Partial<AnalyticsObservation> = {}) => ({
  sessionId: "s1", goalId: "g1", goalVersion: 1, goalObjective: "Follow directions", domain: "Classroom routines",
  occurredAt: new Date("2026-12-01T18:00:00Z"), score: 0,
  ...input,
} as AnalyticsObservation);
const goal = { id: "g1", version: 2, objectiveText: "Follow two directions", domain: "Classroom routines", status: "ACTIVE" };

describe("parent report model", () => {
  it("retains every same-day score in chronological order, including zero and ND", () => {
    const report = buildStudentReport("Renée", "2026-12-01", "2026-12-31", "America/Los_Angeles", [
      row({ sessionId: "s2", occurredAt: new Date("2026-12-02T02:00:00Z"), score: null, noDataReason: "STUDENT_ABSENT" }), row(),
    ], [goal]);
    expect(report.dates).toEqual(["2026-12-01"]);
    expect(report.goals.find((goal) => goal.version === 1)?.cells["2026-12-01"]).toEqual(["0", "ND (absent)"]);
    expect(report.goals.find((goal) => goal.version === 2)?.cells).toEqual({});
  });
  it("includes each saved ND reason in the report cells without changing numeric scores", () => {
    const reasons = ["NO_OPPORTUNITY", "STUDENT_ABSENT", "GOAL_NOT_OBSERVED", "SESSION_INTERRUPTED", "OTHER"] as const;
    const rows = reasons.map((noDataReason, index) => row({ sessionId: `s${index}`, score: null, noDataReason }));
    const report = buildStudentReport("Eli", "2026-12-01", "2026-12-31", "UTC", [...rows, row({ sessionId: "s5", score: 0 }), row({ sessionId: "s6", score: null, noDataReason: null })], []);
    expect(report.goals[0].cells["2026-12-01"]).toEqual([
      "ND (no opportunity)", "ND (absent)", "ND (not observed)", "ND (session interrupted)", "ND (other)", "0", "ND",
    ]);
  });
  it("keeps revisions separate and includes active goals with no data", () => {
    const report = buildStudentReport("Eli", "2026-12-01", "2026-12-31", "UTC", [row(), row({ goalVersion: 2, goalObjective: goal.objectiveText, score: 4 })], [goal, { ...goal, id: "g2", objectiveText: "Communicate" }]);
    expect(report.goals).toHaveLength(3);
    expect(report.goals.find((goal) => goal.version === 1)?.objective).toBe("Follow directions");
    expect(report.goals.find((goal) => goal.key === "g2:2")?.cells).toEqual({});
  });
  it("supports eight visits and ignores rows outside the selected local dates", () => {
    const rows = Array.from({ length: 8 }, (_, i) => row({ sessionId: `s${i}`, occurredAt: new Date(`2026-12-${String(i + 1).padStart(2, "0")}T18:00:00Z`) }));
    expect(buildStudentReport("Eli", "2026-12-01", "2026-12-31", "UTC", rows, []).dates).toHaveLength(8);
    expect(buildStudentReport("Eli", "2026-12-02", "2026-12-03", "UTC", rows, []).dates).toHaveLength(2);
  });
  it("handles empty periods and year boundaries", () => {
    expect(buildStudentReport("Eli", "2026-12-01", "2026-12-31", "UTC", [], [goal]).goals).toHaveLength(1);
    expect(adjacentMonth("2026-12-15", 1)).toEqual({ start: "2027-01-01", end: "2027-01-31" });
    expect(adjacentMonth("2024-03-01", -1)).toEqual({ start: "2024-02-01", end: "2024-02-29" });
  });
});
