import type { AnalyticsObservation } from "@/data/analytics";
import { observationScoreLabel } from "@/domain/observation-labels";
import { DEFAULT_RUBRIC } from "@/domain/scoring";

export type ReportGoal = { id: string; version: number; objectiveText: string; domain: string; status: string };
export type StudentReport = {
  studentName: string;
  start: string;
  end: string;
  dates: string[];
  goals: Array<{ key: string; objective: string; domain: string; version: number; cells: Record<string, string[]> }>;
};
export const reportKey = [...DEFAULT_RUBRIC.map((level) => `${level.value} = ${level.description}`), "ND = No data; reason shown in parentheses, e.g. ND (absent).    - = No recorded observation."];

export function calendarDate(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function buildStudentReport(studentName: string, start: string, end: string, timeZone: string, rows: readonly AnalyticsObservation[], activeGoals: readonly ReportGoal[]): StudentReport {
  const sorted = [...rows].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime() || a.sessionId.localeCompare(b.sessionId));
  const goals = new Map<string, StudentReport["goals"][number]>();
  for (const goal of activeGoals.filter((goal) => goal.status === "ACTIVE")) {
    goals.set(`${goal.id}:${goal.version}`, { key: `${goal.id}:${goal.version}`, objective: goal.objectiveText, domain: goal.domain, version: goal.version, cells: {} });
  }
  const dates = new Set<string>();
  for (const row of sorted) {
    const date = calendarDate(row.occurredAt, timeZone);
    if (date < start || date > end) continue;
    dates.add(date);
    const key = `${row.goalId}:${row.goalVersion}`;
    if (!goals.has(key)) goals.set(key, { key, objective: row.goalObjective, domain: row.domain, version: row.goalVersion, cells: {} });
    const goal = goals.get(key)!;
    (goal.cells[date] ??= []).push(observationScoreLabel(row.score, row.noDataReason));
  }
  return { studentName, start, end, dates: [...dates].sort(), goals: [...goals.values()] };
}

export function adjacentMonth(start: string, direction: number) {
  const date = new Date(`${start}T12:00:00Z`);
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + direction, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
  return { start: first.toISOString().slice(0, 10), end: last.toISOString().slice(0, 10) };
}
