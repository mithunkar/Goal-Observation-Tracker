import Link from "next/link";
import { notFound } from "next/navigation";
import { ReportGrid } from "@/app/report-grid";
import { ReportCard, ScoreDistribution, SummaryMetrics } from "@/app/reporting-components";
import { requireCurrentApplicationIdentity } from "@/auth/application-session";
import { classroomPath, safeReturnTo } from "@/classroom/routes";
import { summarizeGoals } from "@/data/analytics";
import { loadStudentReport } from "@/reporting/load-student-report";
import { adjacentMonth } from "@/reporting/student-report";
import { correctObservationAction } from "./actions";
import { VisitHistory, type HistoryVisit } from "./visit-history";

export const dynamic = "force-dynamic";
export default async function StudentProgressPage({ params, searchParams }: {
  params: Promise<{ classroomId: string; studentId: string }>;
  searchParams: Promise<{ start?: string; end?: string; returnTo?: string; visit?: string }>;
}) {
  const [{ classroomId, studentId }, search] = await Promise.all([params, searchParams]);
  const identity = await requireCurrentApplicationIdentity(classroomId);
  const data = await loadStudentReport(identity, studentId, search);
  if (!data) notFound();
  const { student, period, timezone, rows, report } = data;
  const studentPath = classroomPath(classroomId, `/students/${studentId}`);
  const base = `${studentPath}/progress`;
  const origin = safeReturnTo(search.returnTo, classroomId, studentPath);
  const backUrl = new URL(origin, "https://tracker.invalid");
  if (backUrl.pathname === studentPath) { backUrl.searchParams.set("start", period.start); backUrl.searchParams.set("end", period.end); }
  const back = `${backUrl.pathname}${backUrl.search}`;
  const query = new URLSearchParams({ start: period.start, end: period.end, returnTo: back });
  const currentPath = `${base}?${query}`;
  const monthHref = (direction: number) => `${base}?${new URLSearchParams({ ...adjacentMonth(period.start, direction), returnTo: back })}`;
  const visits = new Map<string, HistoryVisit>();
  for (const row of [...rows].reverse()) {
    if (!visits.has(row.sessionId)) visits.set(row.sessionId, { id: row.sessionId, occurredAt: row.occurredAt.toISOString(), updatedAt: row.sessionUpdatedAt.toISOString(), scorerName: row.scorerName, observations: [] });
    visits.get(row.sessionId)!.observations.push({ id: row.observationId, objective: row.goalObjective, score: row.score, noDataReason: row.noDataReason, strategyName: row.strategyName, fidelityStatus: row.fidelityStatus, note: row.note });
  }
  return <main className="dashboard-shell report-shell">
    <header className="dashboard-header"><Link className="back-link" href={back}>← Back to student</Link><Link className="primary-action" href={`${studentPath}/sessions/new?${new URLSearchParams({ returnTo: currentPath })}`}>Record observations</Link></header>
    <section className="student-plan-heading"><div><p className="session-kicker">Progress</p><h1>{student.displayName}</h1><p>Review saved observations and share a report with parents.</p></div><a className="secondary-action" href={`${studentPath}/reports/pdf?start=${period.start}&end=${period.end}`}>Download parent report</a></section>
    <nav className="month-navigation" aria-label="Reporting month"><Link href={monthHref(-1)}>← Previous month</Link><strong>{period.start} to {period.end}</strong><Link href={monthHref(1)}>Next month →</Link></nav>
    <form className="report-filters" method="get"><input type="hidden" name="returnTo" value={back} /><label>Start<input type="date" name="start" defaultValue={period.start} required /></label><label>End<input type="date" name="end" defaultValue={period.end} required /></label><button className="secondary-action" type="submit">Apply dates</button></form>
    <ReportGrid report={report} />
    <VisitHistory visits={[...visits.values()]} studentName={student.displayName} timeZone={timezone} selectedVisit={search.visit} correct={correctObservationAction.bind(null, classroomId, studentId)} />
    {rows.length ? <details className="report-card"><summary>Detailed statistics</summary>{summarizeGoals(rows).map(({ goal, summary }) => <ReportCard key={`${goal.goalId}:${goal.goalVersion}`} title={`${goal.domain} · Version ${goal.goalVersion}`}><p>{goal.goalObjective}</p><div className="report-grid"><SummaryMetrics summary={summary} /><ScoreDistribution summary={summary} /></div></ReportCard>)}</details> : null}
  </main>;
}
