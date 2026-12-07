"use server";

import { redirect } from "next/navigation";
import { requireCurrentApplicationIdentity } from "@/auth/application-session";
import { canManageClassroom } from "@/auth/authorization";
import { classroomPath, safeReturnTo } from "@/classroom/routes";
import { deleteGoal, updateGoal } from "@/db/queries/goals";
import { findAuthorizedStudent } from "@/db/queries/students";
import { updateGoalSchema, type GoalActionState } from "@/domain/goal";

export async function updateGoalAction(classroomId: string, studentId: string, goalId: string, _previousState: GoalActionState, formData: FormData): Promise<GoalActionState> {
  const identity = await requireCurrentApplicationIdentity(classroomId);
  if (!canManageClassroom(identity)) return { status: "error", message: "You do not have permission to edit goals." };
  const parsed = updateGoalSchema.safeParse({
    goalArea: formData.get("goalArea"), objectiveText: formData.get("objectiveText"), targetScore: formData.get("targetScore"), status: formData.get("status"),
  });
  if (!parsed.success) return { status: "error", message: "Check the highlighted fields.", errors: parsed.error.flatten().fieldErrors };
  const { db } = await import("@/db/client");
  const student = await findAuthorizedStudent(db, identity, studentId);
  if (!student) return { status: "error", message: "This student is not available." };
  const goal = await updateGoal(db, identity, student, goalId, parsed.data);
  if (!goal) return { status: "error", message: "This goal is not available." };
  redirect(safeReturnTo(String(formData.get("returnTo") ?? ""), classroomId, classroomPath(classroomId, `/students/${studentId}`)));
}

export async function deleteGoalAction(classroomId: string, studentId: string, goalId: string, returnTo: string): Promise<GoalActionState> {
  const identity = await requireCurrentApplicationIdentity(classroomId);
  if (!canManageClassroom(identity)) return { status: "error", message: "You do not have permission to delete goals." };
  try {
    const { db } = await import("@/db/client");
    const student = await findAuthorizedStudent(db, identity, studentId);
    if (!student) return { status: "error", message: "This student is not available." };
    const goal = await deleteGoal(db, identity, student, goalId);
    if (!goal) return { status: "error", message: "This goal is no longer available. Refresh the page." };
  } catch {
    return { status: "error", message: "The goal could not be deleted. Please try again." };
  }
  redirect(safeReturnTo(returnTo, classroomId, classroomPath(classroomId, `/students/${studentId}`)));
}
