import Link from "next/link";
import { dateInTimeZone } from "@/domain/goal";
import { notFound } from "next/navigation";

import { ScoringSession } from "@/app/demo/session/scoring-session";
import { requireCurrentApplicationIdentity } from "@/auth/application-session";
import { classroomPath, safeReturnTo } from "@/classroom/routes";
import { findWorkspaceTimezone } from "@/db/queries/users";
import { loadAuthorizedScoringContext } from "@/data/scoring-context";
import {
  DEFAULT_RUBRIC,
  NO_DATA_REASONS,
  STRATEGY_FIDELITY_STATUSES,
} from "@/domain/scoring";

import { submitAuthorizedScoringSession } from "./actions";

export const dynamic = "force-dynamic";

export default async function NewStudentSessionPage({
  params, searchParams,
}: {
  params: Promise<{ classroomId: string; studentId: string }>;
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const { classroomId, studentId } = await params;
  const identity = await requireCurrentApplicationIdentity(classroomId);
  const { db } = await import("@/db/client");
  const [context, timezone] = await Promise.all([loadAuthorizedScoringContext(identity, studentId), findWorkspaceTimezone(db, identity.workspaceId)]);
  if (!context || context.source !== "DATABASE") {
    notFound();
  }

  const search = await searchParams;
  const studentPath = classroomPath(classroomId, `/students/${studentId}`);
  const back = safeReturnTo(search.returnTo, classroomId, studentPath);
  const progressPath = `${studentPath}/progress`;
  const backUrl = new URL(back, "https://tracker.invalid");
  const studentHref = backUrl.pathname === studentPath ? back : safeReturnTo(backUrl.searchParams.get("returnTo"), classroomId, studentPath);
  const submitSession = submitAuthorizedScoringSession.bind(null, classroomId, studentId);

  return (
    <main className="demo-shell">
      <header className="demo-header">
        <Link className="demo-brand" href={classroomPath(classroomId)} aria-label="Student roster">
          <span className="brand-mark" aria-hidden="true">
            GOT
          </span>
          <span>Goal Observation Tracker</span>
        </Link>
        <div className="demo-header-actions">
          <Link className="demo-history-link" href={back}>
            ← Back
          </Link>
          <span className="demo-user">{identity.displayName}</span>
        </div>
      </header>

      <ScoringSession
        session={context}
        rubric={DEFAULT_RUBRIC}
        noDataReasons={NO_DATA_REASONS}
        fidelityStatuses={STRATEGY_FIDELITY_STATUSES}
        persistSubmission={submitSession}
        returnHref={back}
        studentHref={studentHref}
        timeZone={timezone}
        initialObservationDate={dateInTimeZone(new Date(), timezone)}
        progressHref={back.startsWith(`${progressPath}?`) ? back : progressPath}
      />

      <footer className="demo-footer">
        <Link href={back}>Cancel and go back</Link>
      </footer>
    </main>
  );
}
