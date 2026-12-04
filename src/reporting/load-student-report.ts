import type { AuthorizationActor } from "@/auth/authorization";
import { reportingPeriodFromSearch } from "@/data/reporting-period";
import { listAnalyticsObservations } from "@/db/queries/analytics";
import { listStudentGoals } from "@/db/queries/goals";
import { findAuthorizedStudent } from "@/db/queries/students";
import { findWorkspaceTimezone } from "@/db/queries/users";
import { buildStudentReport } from "./student-report";

export async function loadStudentReport(actor: AuthorizationActor, studentId: string, search: { start?: string; end?: string }) {
  const { db } = await import("@/db/client");
  const [timezone, student] = await Promise.all([findWorkspaceTimezone(db, actor.workspaceId), findAuthorizedStudent(db, actor, studentId)]);
  if (!student) return null;
  const period = reportingPeriodFromSearch(search, timezone);
  const [rows, goals] = await Promise.all([
    listAnalyticsObservations(db, actor, { start: period.startAt, end: period.endAt, studentId }),
    listStudentGoals(db, actor, student),
  ]);
  return { student, timezone, period, rows, report: buildStudentReport(student.displayName, period.start, period.end, timezone, rows, goals) };
}
