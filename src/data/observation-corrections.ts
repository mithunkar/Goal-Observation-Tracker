import { and, eq, isNull } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { z } from "zod";

import { AuthorizationError, canManageClassroom, type AuthorizationActor } from "@/auth/authorization";
import { observations, sessions } from "@/db/schema";
import { observationEntrySchema } from "@/domain/scoring";

export const correctionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("observation"), observationId: z.uuid(), entry: observationEntrySchema }),
  z.object({ kind: z.literal("date"), occurredAt: z.iso.datetime({ offset: true }) }),
  z.object({ kind: z.literal("delete-observation"), observationId: z.uuid() }),
  z.object({ kind: z.literal("delete-visit") }),
]);
export type Correction = z.infer<typeof correctionSchema>;
export const staleRecordMessage = "This visit has changed. Reload the page before making another correction.";

/** Lock the parent visit for every correction so edits and deletions serialize. */
export async function correctSavedObservation(
  database: NodePgDatabase,
  actor: AuthorizationActor,
  studentId: string,
  sessionId: string,
  expectedUpdatedAt: string,
  input: unknown,
) {
  if (!canManageClassroom(actor)) throw new AuthorizationError();
  z.uuid().parse(studentId);
  z.uuid().parse(sessionId);
  z.iso.datetime({ offset: true }).parse(expectedUpdatedAt);
  const correction = correctionSchema.parse(input);

  await database.transaction(async (tx) => {
    const scope = and(eq(sessions.workspaceId, actor.workspaceId), eq(sessions.studentId, studentId), eq(sessions.id, sessionId), eq(sessions.status, "SUBMITTED"), isNull(sessions.deletedAt));
    const [visit] = await tx.select().from(sessions).where(scope).for("update");
    if (!visit) throw new AuthorizationError();
    if (visit.updatedAt.toISOString() !== expectedUpdatedAt) throw new Error(staleRecordMessage);
    // Always advance the token, including corrections submitted within one millisecond.
    const now = new Date(Math.max(Date.now(), visit.updatedAt.getTime() + 1));
    const observationScope = and(eq(observations.workspaceId, actor.workspaceId), eq(observations.studentId, studentId), eq(observations.sessionId, sessionId), isNull(observations.deletedAt));
    let deletedAt: Date | undefined;

    if (correction.kind === "date") {
      await tx.update(sessions).set({ occurredAt: new Date(correction.occurredAt), updatedAt: now }).where(scope);
      return;
    }
    if (correction.kind === "delete-visit") {
      await tx.update(observations).set({ deletedAt: now, updatedAt: now }).where(observationScope);
      deletedAt = now;
    } else {
      const singleScope = and(observationScope, eq(observations.id, correction.observationId));
      const [observation] = await tx.select().from(observations).where(singleScope);
      if (!observation) throw new AuthorizationError();
      if (correction.kind === "observation") {
        if ((observation.strategyAssignmentId !== null) !== (correction.entry.fidelityStatus !== null)) {
          throw new Error("Strategy use must match the strategy saved with this observation.");
        }
        // Goal/strategy IDs, versions, original recorder, and fidelity note stay intact.
        await tx.update(observations).set({ ...correction.entry, updatedAt: now }).where(singleScope);
      } else {
        await tx.update(observations).set({ deletedAt: now, updatedAt: now }).where(singleScope);
        const remaining = await tx.select({ id: observations.id }).from(observations).where(observationScope).limit(1);
        if (!remaining.length) deletedAt = now;
      }
    }
    await tx.update(sessions).set({ updatedAt: now, ...(deletedAt ? { deletedAt } : {}) }).where(scope);
  });
}
