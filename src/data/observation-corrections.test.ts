import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { persistAuthorizedSession } from "./session-submission";
import { correctSavedObservation, staleRecordMessage } from "./observation-corrections";
import type { AuthorizationActor } from "@/auth/authorization";

const workspace = "10000000-0000-4000-8000-000000000001";
const student = "20000000-0000-4000-8000-000000000001";
const visit = "30000000-0000-4000-8000-000000000001";
const first = "40000000-0000-4000-8000-000000000001";
const second = "40000000-0000-4000-8000-000000000002";
const token = "2026-12-01T18:00:00.000Z";
const actor: AuthorizationActor = { id: "50000000-0000-4000-8000-000000000001", workspaceId: workspace, role: "TEACHER", status: "ACTIVE" };
let client: PGlite;
let database: NodePgDatabase;

beforeAll(async () => {
  client = new PGlite();
  // Exercise the actual PostgreSQL statements against the production table definitions.
  const sql = await readFile("drizzle/20260926030626_minor_vindicator/migration.sql", "utf8");
  const tablesAndEnums = sql.split("--> statement-breakpoint").filter((statement) => /^\s*CREATE (TYPE|TABLE)/.test(statement)).join(";\n");
  await client.exec(tablesAndEnums);
  await client.exec(await readFile("drizzle/20261204220920_observation_corrections/migration.sql", "utf8"));
  database = drizzle({ client }) as unknown as NodePgDatabase;
}, 20000);
afterAll(async () => { await client?.close(); });
beforeEach(async () => {
  await client.exec("delete from observations; delete from sessions;");
  await client.query(`insert into sessions (id,workspace_id,student_id,session_type,occurred_at,recorded_by_user_id,status,submitted_at,updated_at) values ($1,$2,$3,'Classroom',$4,$5,'SUBMITTED',$4,$4)`, [visit, workspace, student, token, actor.id]);
  for (const id of [first, second]) await client.query(`insert into observations (id,workspace_id,student_id,session_id,goal_id,goal_version,score,strategy_assignment_id,strategy_version,fidelity_status,note,updated_at) values ($1,$2,$3,$4,$1,3,4,$1,2,'FULL','Original note',$5)`, [id, workspace, student, visit, token]);
});
const readVisit = async () => (await client.query<{ updated_at: Date; deleted_at: Date | null; occurred_at: Date; recorded_by_user_id: string }>("select * from sessions where id=$1", [visit])).rows[0];
const readObservation = async (id = first) => (await client.query<{ score: number | null; no_data_reason: string | null; deleted_at: Date | null; goal_version: number; strategy_version: number; note: string | null }>("select * from observations where id=$1", [id])).rows[0];

describe("saved observation corrections in PostgreSQL", () => {
  it.each(["TEACHER", "ASSISTANT"] as const)("lets %s correct another staff member's saved record without changing historical versions", async (role) => {
    await correctSavedObservation(database, { ...actor, role, id: second }, student, visit, token, { kind: "observation", observationId: first, entry: { score: 0, noDataReason: null, fidelityStatus: "PARTIAL", note: "Corrected" } });
    expect(await readObservation()).toMatchObject({ score: 0, note: "Corrected", goal_version: 3, strategy_version: 2 });
    expect((await readVisit()).recorded_by_user_id).toBe(actor.id);
  });
  it("rejects cross-classroom, cross-student and cross-visit requests", async () => {
    const input = { kind: "delete-visit" };
    await expect(correctSavedObservation(database, { ...actor, workspaceId: second }, student, visit, token, input)).rejects.toThrow("not authorized");
    await expect(correctSavedObservation(database, actor, second, visit, token, input)).rejects.toThrow("not authorized");
    await expect(correctSavedObservation(database, actor, student, second, token, input)).rejects.toThrow("not authorized");
    await expect(correctSavedObservation(database, actor, student, visit, token, { kind: "delete-observation", observationId: visit })).rejects.toThrow("not authorized");
    expect((await readVisit()).deleted_at).toBeNull();
  });
  it("rejects inactive staff and invalid scores", async () => {
    await expect(correctSavedObservation(database, { ...actor, status: "INACTIVE" }, student, visit, token, { kind: "delete-visit" })).rejects.toThrow("not authorized");
    await expect(correctSavedObservation(database, actor, student, visit, token, { kind: "observation", observationId: first, entry: { score: 9, noDataReason: null, fidelityStatus: "FULL", note: null } })).rejects.toThrow();
    expect((await readObservation()).score).toBe(4);
  });
  it("validates strategy use against the historical assignment and rolls back on failure", async () => {
    await expect(correctSavedObservation(database, actor, student, visit, token, { kind: "observation", observationId: first, entry: { score: 3, noDataReason: null, fidelityStatus: null, note: null } })).rejects.toThrow("saved with this observation");
    expect((await readObservation()).score).toBe(4);
    expect((await readVisit()).updated_at.toISOString()).toBe(token);
  });
  it("preserves ND separately from zero and rejects stale corrections", async () => {
    await correctSavedObservation(database, actor, student, visit, token, { kind: "observation", observationId: first, entry: { score: null, noDataReason: "STUDENT_ABSENT", fidelityStatus: "NOT_APPLICABLE", note: null } });
    expect(await readObservation()).toMatchObject({ score: null, no_data_reason: "STUDENT_ABSENT" });
    await expect(correctSavedObservation(database, actor, student, visit, token, { kind: "delete-visit" })).rejects.toThrow(staleRecordMessage);
    expect((await readVisit()).deleted_at).toBeNull();
  });
  it("soft-deletes only the selected observation and removes the visit when its last observation is deleted", async () => {
    await correctSavedObservation(database, actor, student, visit, token, { kind: "delete-observation", observationId: first });
    expect((await readObservation()).deleted_at).not.toBeNull();
    expect((await readObservation(second)).deleted_at).toBeNull();
    expect((await readVisit()).deleted_at).toBeNull();
    await correctSavedObservation(database, actor, student, visit, (await readVisit()).updated_at.toISOString(), { kind: "delete-observation", observationId: second });
    expect((await readVisit()).deleted_at).not.toBeNull();
  });
  it("soft-deletes a whole visit and all observations atomically", async () => {
    await correctSavedObservation(database, actor, student, visit, token, { kind: "delete-visit" });
    expect((await readVisit()).deleted_at).not.toBeNull();
    expect((await readObservation()).deleted_at).not.toBeNull();
    expect((await readObservation(second)).deleted_at).not.toBeNull();
    await expect(correctSavedObservation(database, actor, student, visit, (await readVisit()).updated_at.toISOString(), { kind: "date", occurredAt: token })).rejects.toThrow("not authorized");
  });
  it("excludes deleted visits from duplicate detection", async () => {
    const context = { source: "DATABASE" as const, student: { id: student, displayName: "Synthetic student" }, sessionType: "Classroom", scorerLabel: "Teacher", goals: [{ id: first, version: 3, title: "Goal", domain: "Communication", objective: "Communicate", strategy: null }] };
    const input = { occurredAt: token, observations: [{ goalId: first, score: 4 as const, noDataReason: null, fidelityStatus: null, note: null }] };
    const firstSubmission = await persistAuthorizedSession(database, actor, context, input);
    expect(firstSubmission.potentialDuplicates.map((row) => row.id)).toContain(visit);
    await correctSavedObservation(database, actor, student, visit, token, { kind: "delete-visit" });
    const next = await persistAuthorizedSession(database, actor, context, input);
    expect(next.potentialDuplicates.map((row) => row.id)).not.toContain(visit);
    expect(next.potentialDuplicates.map((row) => row.id)).toContain(firstSubmission.sessionId);
  });
  it("serializes competing saves and rejects one stale writer", async () => {
    const results = await Promise.allSettled([
      correctSavedObservation(database, actor, student, visit, token, { kind: "date", occurredAt: "2026-12-02T19:00:00Z" }),
      correctSavedObservation(database, actor, student, visit, token, { kind: "delete-visit" }),
    ]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({ reason: new Error(staleRecordMessage) });
  });
  it("corrects visit dates without replacing scorer or observations", async () => {
    const date = "2026-12-03T19:30:00.000Z";
    await correctSavedObservation(database, actor, student, visit, token, { kind: "date", occurredAt: date });
    expect((await readVisit()).occurred_at.toISOString()).toBe(date);
    expect((await readVisit()).recorded_by_user_id).toBe(actor.id);
    expect((await readObservation()).score).toBe(4);
  });
});
