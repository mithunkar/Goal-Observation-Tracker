import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { requireCurrentApplicationIdentity } from "@/auth/application-session";
import { canManageClassroom } from "@/auth/authorization";
import { classroomPath, safeReturnTo } from "@/classroom/routes";
import { listStudentGoals } from "@/db/queries/goals";
import { findAuthorizedStudent } from "@/db/queries/students";

import { DeleteGoalButton } from "./delete-goal-button";
import { deleteGoalAction } from "./goals/[goalId]/edit/actions";

import { archiveStudentAction } from "./actions";
import { ArchiveStudentButton } from "./archive-student-button";

export const dynamic = "force-dynamic";

export default async function StudentPage({
  params, searchParams,
}: {
  params: Promise<{ classroomId: string; studentId: string }>;
  searchParams: Promise<{ returnTo?: string; start?: string; end?: string }>;
}) {
  const { classroomId, studentId } = await params;
  const identity = await requireCurrentApplicationIdentity(classroomId);
  if (!canManageClassroom(identity)) {
    redirect(classroomPath(classroomId));
  }

  const { db } = await import("@/db/client");
  const student = await findAuthorizedStudent(db, identity, studentId);
  if (!student || student.status !== "ACTIVE") {
    notFound();
  }
  const search = await searchParams;
  const back = safeReturnTo(search.returnTo, classroomId, `${classroomPath(classroomId)}?group=${encodeURIComponent(student.group)}`);
  const studentQuery = new URLSearchParams({ returnTo: back });
  if (search.start) studentQuery.set("start", search.start);
  if (search.end) studentQuery.set("end", search.end);
  const currentPath = `${classroomPath(classroomId, `/students/${studentId}`)}?${studentQuery}`;
  const progressQuery = new URLSearchParams({ returnTo: currentPath });
  if (search.start) progressQuery.set("start", search.start);
  if (search.end) progressQuery.set("end", search.end);
  const goals = await listStudentGoals(db, identity, student);
  const activeGoalCount = goals.filter((goal) => goal.status === "ACTIVE").length;

  return (
    <main className="dashboard-shell">
      <header className="dashboard-header">
        <Link className="back-link" href={back}>
          ← Students
        </Link>
      </header>

      <section className="student-plan-heading" aria-labelledby="student-title">
        <div>
          <p className="session-kicker">Student goals</p>
          <h1 id="student-title">{student.displayName}</h1>
        </div>
        <div className="plan-actions">
          <Link className="secondary-action" href={`${classroomPath(classroomId, `/students/${studentId}/progress`)}?${progressQuery}`}>
            Progress
          </Link>
          <Link
            className="secondary-action"
            href={`${classroomPath(classroomId, `/students/${studentId}/goals/new`)}?${new URLSearchParams({ returnTo: currentPath })}`}
          >
            Add goal
          </Link>
          {activeGoalCount > 0 ? (
            <Link
              className="primary-action"
              href={`${classroomPath(classroomId, `/students/${studentId}/sessions/new`)}?${new URLSearchParams({ returnTo: currentPath })}`}
            >
              Record observations
            </Link>
          ) : null}
          <details className="student-actions-menu"><summary>Student actions</summary>
          <Link href={`${classroomPath(classroomId, `/students/${studentId}/edit`)}?${new URLSearchParams({ returnTo: currentPath })}`}>Edit student</Link>
          <ArchiveStudentButton
            action={archiveStudentAction.bind(null, classroomId, student.id, back)}
            studentName={student.displayName}
          />
          </details>
        </div>
      </section>

      <h2>Goals</h2>
      {goals.length === 0 ? (
        <section className="plan-empty" aria-labelledby="plan-empty-title">
          <h2 id="plan-empty-title">No goals yet</h2>
          <Link href={`${classroomPath(classroomId, `/students/${studentId}/goals/new`)}?${new URLSearchParams({ returnTo: currentPath })}`}>
            Add the first goal
          </Link>
        </section>
      ) : (
        <ul className="goal-list" aria-label={`${student.displayName}'s goals`}>
          {goals.map((goal) => (
            <li className="goal-list-item" key={goal.id}>
              <div>
                <span>Goal area</span>
                <h2>{goal.domain}</h2>
                <p>{goal.objectiveText}</p>
                {goal.strategyName ? (
                  <div className="goal-strategy">
                    <strong>{goal.strategyName}</strong>
                    <span>{goal.strategyInstructions}</span>
                  </div>
                ) : null}
              </div>
              <div className="goal-item-actions">
                <span className="student-status">{goal.status}</span>
                <Link
                  href={`${classroomPath(classroomId, `/students/${studentId}/goals/${goal.id}/edit`)}?${new URLSearchParams({ returnTo: currentPath })}`}
                >
                  Edit goal
                </Link>
                <Link
                  href={`${classroomPath(classroomId, `/students/${studentId}/goals/${goal.id}/strategy/new`)}?${new URLSearchParams({ returnTo: currentPath })}`}
                >
                  {goal.strategyName ? "Change strategy" : "Add strategy"}
                </Link>
                <DeleteGoalButton action={deleteGoalAction.bind(null, classroomId, studentId, goal.id, currentPath)} goalName={goal.domain} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
