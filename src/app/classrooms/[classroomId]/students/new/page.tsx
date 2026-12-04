import Link from "next/link";
import { redirect } from "next/navigation";

import { canManageClassroom } from "@/auth/authorization";
import { requireCurrentApplicationIdentity } from "@/auth/application-session";
import { classroomPath, safeReturnTo } from "@/classroom/routes";
import { listClassroomGroups } from "@/db/queries/classroom-groups";

import { createStudentAction } from "./actions";
import { StudentForm } from "./student-form";

export const dynamic = "force-dynamic";

export default async function NewStudentPage({ params, searchParams }: { params: Promise<{ classroomId: string }>; searchParams: Promise<{ returnTo?: string }> }) {
  const { classroomId } = await params;
  const back = safeReturnTo((await searchParams).returnTo, classroomId, classroomPath(classroomId));
  const identity = await requireCurrentApplicationIdentity(classroomId);
  if (!canManageClassroom(identity)) {
    redirect(classroomPath(classroomId));
  }
  const { db } = await import("@/db/client");
  const groups = await listClassroomGroups(db, identity);

  return (
    <main className="auth-shell onboarding-shell">
      <Link className="back-link" href={back}>
        ← Students
      </Link>
      <section className="auth-surface" aria-labelledby="new-student-title">
        <div className="auth-heading">
          <h1 id="new-student-title">Add a student</h1>
        </div>
        <StudentForm returnTo={back} action={createStudentAction.bind(null, classroomId)} groups={groups} />
      </section>
    </main>
  );
}
