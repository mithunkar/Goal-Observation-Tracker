"use server";

import { revalidatePath } from "next/cache";
import { AuthorizationError } from "@/auth/authorization";
import { requireCurrentApplicationIdentity } from "@/auth/application-session";
import { classroomPath } from "@/classroom/routes";
import { correctSavedObservation, staleRecordMessage } from "@/data/observation-corrections";
import { ZodError } from "zod";

export async function correctObservationAction(classroomId: string, studentId: string, sessionId: string, token: string, input: unknown): Promise<{ error?: string }> {
  const actor = await requireCurrentApplicationIdentity(classroomId);
  try {
    const { db } = await import("@/db/client");
    await correctSavedObservation(db, actor, studentId, sessionId, token, input);
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: "This record is no longer available in this classroom. Reload the page." };
    if (error instanceof ZodError) return { error: "Check the score, no-data reason, date, and note before saving." };
    if (error instanceof Error && [staleRecordMessage, "Strategy use must match the strategy saved with this observation."].includes(error.message)) return { error: error.message };
    console.error("Observation correction failed", error);
    return { error: "The correction could not be saved. Your changes are still on this screen." };
  }
  revalidatePath(classroomPath(classroomId, `/students/${studentId}`), "layout");
  revalidatePath(classroomPath(classroomId, "/dashboard/analytics"));
  return {};
}
